import { addAbortListener } from "node:events";
import { request as httpRequest } from "node:http";
import { request as httpsRequest } from "node:https";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import { TransportError } from "./errors.js";
import type { Body } from "./http.js";
import { InputError } from "./input.js";

/** A trusted fetch implementation that honors manual redirects and the supplied signal. */
export type Fetch = (url: string, init: RequestInit) => Promise<Response>;

interface ResponseStream {
  status: number;
  header(name: string): string | undefined;
  stream: Readable;
}

// Bound third-party work even when its implementation ignores cancellation.
export function abortable<T>(signal: AbortSignal, work: Promise<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    const listener = addAbortListener(signal, () => reject(signal.reason));
    work.then(resolve, reject).finally(() => listener[Symbol.dispose]());
  });
}

export async function transmit(
  transport: Fetch | undefined,
  url: string,
  method: string,
  headers: Record<string, string>,
  signal: AbortSignal,
  uploadSignal: AbortSignal,
  body?: Body,
): Promise<ResponseStream> {
  const source = body?.open(uploadSignal);
  if (!transport) {
    // Core HTTP does not follow redirects or transparently replay a POST.
    const request = url.startsWith("https:") ? httpsRequest : httpRequest;
    return new Promise((resolve, reject) => {
      const outgoing = request(url, { method, headers, signal }, (stream) => {
        resolve({
          status: stream.statusCode ?? 0,
          header: (name) => {
            const value = stream.headers[name];
            return typeof value === "string" ? value : undefined;
          },
          stream,
        });
      });
      outgoing.on("error", reject);
      if (typeof source === "string" || !source) outgoing.end(source);
      else pipeline(source, outgoing, { signal: uploadSignal }).catch(reject);
    });
  }

  try {
    const init: RequestInit & { duplex?: "half" } = { method, headers, signal, redirect: "manual" };
    if (method !== "GET") {
      // Fetch may silently repeat a request after HTTP 421, including an empty
      // POST or DELETE. Only the SDK may reopen the body after an actual 401.
      init.duplex = "half";
      if (typeof source === "string" || !source) {
        init.body = new Blob([source ?? ""]).stream();
      } else {
        const upload = Readable.from(source, { objectMode: false, signal: uploadSignal });
        init.body = Readable.toWeb(upload, {
          strategy: { highWaterMark: 65536, size: (chunk: Uint8Array) => chunk.byteLength },
        });
      }
    }
    const pending = Promise.resolve(transport(url, init)).then((response) => {
      if (signal.aborted || response.redirected || (response.url && response.url !== url)) {
        void response.body?.cancel().catch(() => {});
        throw new Error();
      }
      return response;
    });
    const response = await abortable(signal, pending);
    return {
      status: response.status,
      header: (name) => response.headers.get(name) ?? undefined,
      stream: response.body ? Readable.fromWeb(response.body) : Readable.from([]),
    };
  } catch (error) {
    if (error instanceof InputError) throw error;
    if (error instanceof TypeError && error.cause instanceof InputError) throw error.cause;
    throw new TransportError("network");
  }
}
