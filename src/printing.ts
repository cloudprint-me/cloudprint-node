import { basename } from "node:path";
import type { z } from "zod";
import type { Token, Tokens } from "./auth.js";
import { ApiError } from "./errors.js";
import { base64, encodeFile, format, multipart, type Upload } from "./files.js";
import {
  type ClientOptions,
  Http,
  jsonBody,
  type Operation,
  type Request,
  type RequestOptions,
} from "./http.js";
import { check, filename, key, query, secureUrl, uuid } from "./input.js";
import * as models from "./models.js";
import { paginated } from "./pagination.js";

export interface PrintRequest {
  printerId: string;
  /** Persist before sending. Reuse only with the same payload. */
  idempotencyKey?: string;
  options?: models.PrintOptions;
}
export interface DocumentPrint extends PrintRequest {
  documentId: string;
}
interface InlinePrint extends PrintRequest {
  filename?: string;
  /** Omit for PDF. */
  language?: models.RawLanguage;
}
export interface FilePrint extends InlinePrint {
  file: string;
}
export interface Base64Print extends InlinePrint {
  base64: string;
}
export interface UrlPrint extends InlinePrint {
  url: string;
}

const jobs = "/api/v1/print-jobs";

function settings({ options, printerId, idempotencyKey }: PrintRequest) {
  const result = models.printOptions.safeParse(options === undefined ? {} : options);
  check(result.success, "Invalid print settings.");
  const { mediaWidthMm, mediaHeightMm } = result.data;
  check((mediaWidthMm == null) === (mediaHeightMm == null), "Specify both media width and height.");
  return {
    headers: idempotencyKey === undefined ? {} : { idempotencyKey: key(idempotencyKey, 128) },
    fields: { ...result.data, printerId: uuid(printerId) },
  };
}

function submittedJob(printerId: string, documentId?: string) {
  return models.job.refine(
    (job) =>
      job.printerId.toLowerCase() === printerId &&
      (documentId === undefined || job.documentId.toLowerCase() === documentId),
  );
}

function inline(input: InlinePrint) {
  const { headers, fields } = settings(input);
  const documentFilename = input.filename === undefined ? undefined : filename(input.filename);
  return { headers, fields: { ...fields, ...format(input.language), documentFilename } };
}

export interface BearerOptions extends ClientOptions {
  accessToken: string;
}

export function bearer(options: BearerOptions) {
  const { accessToken } = options;
  check(models.accessToken.safeParse(accessToken).success, "Expected a bearer access token.");
  return resources(new Http(options), accessToken);
}

export type BearerClient = ReturnType<typeof bearer>;

export function printing<T extends Token>(
  http: Http,
  tokens: Tokens<T>,
): BearerClient & { accessToken(opts?: RequestOptions): Promise<T> } {
  return {
    ...resources(http, tokens),
    /** The token is shared and immutable. expiresIn reports the remaining lifetime in seconds. */
    accessToken(opts?: RequestOptions): Promise<T> {
      return http.run(opts, (op) => tokens.get(op));
    },
  };
}

function resources<T extends Token>(http: Http, tokens: Tokens<T> | string) {
  async function send<R>(
    op: Operation,
    req: Request,
    schema: z.ZodType<R>,
    matches?: (value: R, token: T) => boolean,
  ): Promise<R> {
    if (typeof tokens === "string") return http.send(op, req, schema, tokens);
    for (let attempt = 0; ; attempt++) {
      const token = await tokens.get(op);
      try {
        const decoder = matches ? schema.refine((value) => matches(value, token)) : schema;
        return await http.send(op, req, decoder, token.accessToken);
      } catch (error) {
        if (!(error instanceof ApiError && error.status === 401)) throw error;
        tokens.reject(token);
        if (attempt || op.signal.aborted || req.body?.replayable === false) throw error;
      }
    }
  }
  function get<R>(path: string, schema: z.ZodType<R>, opts?: RequestOptions): Promise<R> {
    return http.run(opts, (op) => send(op, { path }, schema));
  }

  return {
    me(opts?: RequestOptions): Promise<models.ClientContext> {
      return http.run(opts, (op) =>
        send(
          op,
          { path: "/api/v1/me" },
          models.context,
          typeof tokens === "string" ? undefined : tokens.matchesContext,
        ),
      );
    },
    agents: paginated<models.Agent>(async (params = {}, opts) => {
      return get(`/api/v1/agents${query(params)}`, models.page("agents", models.agent), opts);
    }),
    printers: paginated<models.Printer>(async (params = {}, opts) => {
      return get(`/api/v1/printers${query(params)}`, models.page("printers", models.printer), opts);
    }),
    documents: {
      upload(input: Upload, opts?: RequestOptions): Promise<models.UploadedDocument> {
        return http.run(opts, async (op) => {
          const body = await multipart(input, op);
          return send(op, { method: "POST", path: "/api/v1/documents", body }, models.document);
        });
      },
    },
    printJobs: {
      ...paginated<models.PrintJob>(async (params = {}, opts) => {
        return get(jobs + query(params), models.page("printJobs", models.job), opts);
      }),
      async get(id: string, opts?: RequestOptions): Promise<models.PrintJob> {
        const jobId = uuid(id);
        return get(
          `${jobs}/${jobId}`,
          models.job.refine((job) => job.printJobId.toLowerCase() === jobId),
          opts,
        );
      },
      create(input: DocumentPrint, opts?: RequestOptions): Promise<models.PrintJob> {
        return http.run(opts, (op) => {
          const { fields, headers } = settings(input);
          const documentId = uuid(input.documentId);
          const body = jsonBody({ ...fields, documentId });
          return send(
            op,
            { method: "POST", path: jobs, body, ...headers },
            submittedJob(fields.printerId, documentId),
          );
        });
      },
      fromBase64(input: Base64Print, opts?: RequestOptions): Promise<models.PrintJob> {
        return http.run(opts, (op) => {
          const { fields, headers } = inline(input);
          const body = jsonBody({
            ...fields,
            documentBase64: base64(input.base64, input.language),
          });
          return send(
            op,
            { method: "POST", path: `${jobs}/from-base64`, body, ...headers },
            submittedJob(fields.printerId),
          );
        });
      },
      fromFile(input: FilePrint, opts?: RequestOptions): Promise<models.PrintJob> {
        return http.run(opts, async (op) => {
          const { fields, headers } = inline({
            ...input,
            filename: input.filename ?? basename(input.file),
          });
          const body = jsonBody({
            ...fields,
            documentBase64: await encodeFile(input.file, input.language, op),
          });
          return send(
            op,
            { method: "POST", path: `${jobs}/from-base64`, body, ...headers },
            submittedJob(fields.printerId),
          );
        });
      },
      fromUrl(input: UrlPrint, opts?: RequestOptions): Promise<models.PrintJob> {
        return http.run(opts, (op) => {
          const { fields, headers } = inline(input);
          check(!secureUrl(input.url).port, "Document URLs must use the standard HTTPS port.");
          const body = jsonBody({ ...fields, documentUrl: input.url });
          return send(
            op,
            { method: "POST", path: `${jobs}/from-url`, body, ...headers },
            submittedJob(fields.printerId),
          );
        });
      },
    },
  };
}

export type PrintClient<T extends Token = Token> = ReturnType<typeof printing<T>>;
