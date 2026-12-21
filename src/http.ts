import { addAbortListener } from "node:events";
import type { Readable } from "node:stream";
import type { z } from "zod";
import { ApiError, CloudPrintError, InvalidResponseError, TransportError } from "./errors.js";
import { check, InputError, origin } from "./input.js";
import { abortable, type Fetch, transmit } from "./transport.js";

export const defaultApiOrigin = "https://public-api.cloudprint.me";

export interface ClientOptions {
  /** Trusted replacement for the default Node HTTP transport. */
  fetch?: Fetch;
  /** Trusted routing override, independent of the JWT audience. HTTP is allowed only on loopback. */
  apiUrl?: string;
  /** Total time per operation, including token acquisition and response consumption. */
  timeoutMs?: number;
}
export interface RequestOptions {
  signal?: AbortSignal;
  timeoutMs?: number;
  requestId?: string;
}
export interface Operation {
  signal: AbortSignal;
  requestId: string | undefined;
}
export interface Body {
  type: string;
  length?: number;
  replayable: boolean;
  open(signal: AbortSignal): string | AsyncIterable<Uint8Array>;
}

export interface Request {
  path: string;
  method?: "GET" | "POST" | "DELETE";
  body?: Body;
  idempotencyKey?: string;
  accept?: "application/octet-stream";
}

export function stringBody(data: string, type: string): Body {
  return { type, length: Buffer.byteLength(data), replayable: true, open: () => data };
}

function mapKeys(value: unknown, convert: (key: string) => string | undefined): unknown {
  if (Array.isArray(value)) return value.map((v: unknown) => mapKeys(v, convert));
  if (!value || typeof value !== "object") return value;
  const result: Record<string, unknown> = Object.create(null);
  for (const [key, item] of Object.entries(value)) {
    const name = convert(key);
    if (name !== undefined) result[name] = mapKeys(item, convert);
  }
  return result;
}

function responseKey(key: string) {
  // An extra camelCase field must never supply or overwrite a wire field such as account_id.
  if (!/^[a-z][a-z0-9_]*$/.test(key)) return;
  return key.replace(/_([a-z])/g, (_, letter: string) => letter.toUpperCase());
}

export function jsonBody(data: object): Body {
  // Serialize once, before awaiting authentication. A retry sends the identical bytes.
  const wire = mapKeys(data, (k) => k.replace(/[A-Z]/g, (c) => `_${c.toLowerCase()}`));
  return stringBody(JSON.stringify(wire), "application/json");
}

const requestIdPattern = /^[A-Za-z0-9._:-]{1,128}$/;
const maxJsonBytes = 16 * 1024 * 1024;

function timeout(value: number): number {
  check(
    Number.isInteger(value) && value > 0 && value <= 2147483647,
    "Invalid timeout in milliseconds.",
  );
  return value;
}

async function readJson(response: Readable): Promise<unknown> {
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of response) {
    size += chunk.length;
    if (size > maxJsonBytes) return;
    chunks.push(chunk);
  }
  try {
    return JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(Buffer.concat(chunks)));
  } catch {
    return;
  }
}

function errorCode(value: unknown): string | undefined {
  if (value && typeof value === "object") {
    const data = value as Record<string, unknown>;
    for (const code of [data.error_code, data.error]) {
      if (typeof code === "string" && /^[a-zA-Z][\w.-]{0,127}$/.test(code)) return code;
    }
  }
  return undefined;
}

export class Http {
  readonly #origin: string;
  readonly #fetch: Fetch | undefined;
  readonly #timeoutMs: number;
  constructor(options: ClientOptions) {
    check(
      options.fetch === undefined || typeof options.fetch === "function",
      "Invalid fetch implementation.",
    );
    this.#fetch = options.fetch;
    this.#origin = origin(options.apiUrl ?? defaultApiOrigin, true);
    this.#timeoutMs = timeout(options.timeoutMs ?? 60_000);
  }

  async run<T>(options: RequestOptions = {}, execute: (op: Operation) => Promise<T>): Promise<T> {
    const { signal, requestId } = options;
    check(
      requestId === undefined ||
        (typeof requestId === "string" && requestIdPattern.test(requestId)),
      "Invalid X-Request-Id.",
    );
    const deadline = new AbortController();
    const op = {
      requestId,
      signal: signal ? AbortSignal.any([signal, deadline.signal]) : deadline.signal,
    };
    const timer = setTimeout(() => deadline.abort(), timeout(options.timeoutMs ?? this.#timeoutMs));
    try {
      op.signal.throwIfAborted();
      return await execute(op);
    } catch (error) {
      // A stalled error body must not erase a known status and retry headers.
      if (error instanceof ApiError && !signal?.aborted) throw error;
      // Neither a caller-supplied abort reason nor a system error is safe to log.
      if (op.signal.aborted)
        throw new TransportError(
          signal?.aborted ? "aborted" : "timeout",
          error instanceof TransportError ? error.requestId : requestId,
        );
      if (error instanceof CloudPrintError || error instanceof TypeError) throw error;
      throw new TransportError("network", requestId);
    } finally {
      clearTimeout(timer);
    }
  }

  async send<T>(op: Operation, req: Request, schema: z.ZodType<T>, bearer?: string): Promise<T> {
    return this.exchange(op, req, bearer, async (response, status, id) => {
      const invalid = new InvalidResponseError(status, id);
      // A response stream may fail with an arbitrary exception, even a user-created
      // ApiError. Only a real HTTP 401 may trigger credential renewal and replay.
      const data =
        status === 204
          ? undefined
          : await readJson(response).catch(() => {
              throw new TransportError("network", id);
            });
      if (status !== 204 && data === undefined) throw invalid;
      const parsed = schema.safeParse(mapKeys(data, responseKey));
      if (!parsed.success) throw invalid;
      return parsed.data;
    });
  }

  async exchange<T>(
    op: Operation,
    req: Request,
    bearer: string | undefined,
    consume: (response: Readable, status: number, id: string | undefined) => Promise<T>,
  ): Promise<T> {
    const { signal, requestId } = op;
    signal.throwIfAborted();
    const { method = "GET", path, body, idempotencyKey } = req;
    const headers: Record<string, string> = { Accept: req.accept ?? "application/json" };
    if (bearer) headers.Authorization = `Bearer ${bearer}`;
    if (requestId) headers["X-Request-Id"] = requestId;
    if (idempotencyKey) headers["Idempotency-Key"] = idempotencyKey;
    if (body) {
      headers["Content-Type"] = body.type;
      if (body.length !== undefined) headers["Content-Length"] = String(body.length);
    }
    let id = requestId;
    let responseError: ApiError | undefined;
    // The server can respond before it has consumed a streaming upload.
    const uploading = body ? new AbortController() : undefined;
    const uploadSignal = uploading ? AbortSignal.any([signal, uploading.signal]) : signal;
    try {
      const {
        stream: response,
        header,
        status,
      } = await transmit(
        this.#fetch,
        this.#origin + path,
        method,
        headers,
        signal,
        uploadSignal,
        body,
      );
      const stop = addAbortListener(signal, () => response.destroy());
      try {
        const returnedId = header("x-request-id");
        if (returnedId && requestIdPattern.test(returnedId)) id = returnedId;
        if (status < 200 || status >= 300) {
          // Even a truncated error body leaves the HTTP status and retry headers intact.
          const code = errorCode(
            await abortable(signal, readJson(response)).catch(() => undefined),
          );
          const retry = header("retry-after");
          const retryAfter =
            retry &&
            (/^\d+$/.test(retry) || /^\w{3}, \d{2} \w{3} \d{4} \d\d:\d\d:\d\d GMT$/.test(retry))
              ? retry
              : undefined;
          responseError = new ApiError(status, code, id, retryAfter);
          throw responseError;
        }
        return await abortable(signal, consume(response, status, id));
      } finally {
        stop[Symbol.dispose]();
        response.destroy();
      }
    } catch (error) {
      // Only an error created from this response may cause a credential refresh.
      // A transport, header accessor or stream can throw its own ApiError.
      if (
        (responseError !== undefined && error === responseError) ||
        error instanceof InvalidResponseError ||
        error instanceof InputError
      )
        throw error;
      throw new TransportError("network", id);
    } finally {
      uploading?.abort();
    }
  }
}
