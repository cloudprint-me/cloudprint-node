import { randomUUID } from "node:crypto";
import { addAbortListener } from "node:events";
import { openAsBlob } from "node:fs";
import { basename } from "node:path";
import { Readable } from "node:stream";
import { buffer } from "node:stream/consumers";
import { ReadableStream } from "node:stream/web";
import { TransportError } from "./errors.js";
import type { Body, Operation } from "./http.js";
import { check, filename } from "./input.js";
import { rawLanguage, type RawLanguage } from "./models.js";

export type Upload = { language?: RawLanguage } & (
  | { file: string; filename?: string }
  | { file: Uint8Array | Blob | ReadableStream<Uint8Array>; filename: string }
);

export function format(language?: RawLanguage) {
  check(language === undefined || rawLanguage.safeParse(language).success, "Invalid RAW language.");
  return language
    ? { documentFormat: "raw", documentRawLanguage: language }
    : { documentFormat: "pdf" };
}

function checkSize(size: number, language?: RawLanguage) {
  const max = language ? 8 : 32;
  check(
    size > 0 && size <= max * 1024 * 1024,
    `Expected a non-empty document of at most ${max} MiB.`,
  );
}

async function fileBlob(path: string, op: Operation): Promise<Blob> {
  try {
    return await openAsBlob(path);
  } catch {
    throw new TransportError("file", op.requestId);
  }
}

export async function encodeFile(
  path: string,
  language: RawLanguage | undefined,
  op: Operation,
): Promise<string> {
  const blob = await fileBlob(path, op);
  checkSize(blob.size, language);
  try {
    op.signal.throwIfAborted();
    const bytes = await buffer(Readable.fromWeb(blob.stream(), { signal: op.signal }));
    return bytes.toString("base64");
  } catch {
    throw new TransportError("file", op.requestId);
  }
}

export function base64(value: string, language?: RawLanguage): string {
  check(
    typeof value === "string" && value.length <= 48 * 1024 * 1024,
    "Expected Base64 data up to 48 MiB.",
  );
  const data = value.replace(/\s/g, "");
  check(
    /^[A-Za-z0-9+/]+={0,2}$/.test(data) &&
      data.length % 4 !== 1 &&
      (!data.includes("=") || data.length % 4 === 0),
    "Invalid Base64 data.",
  );
  checkSize(Buffer.byteLength(data, "base64"), language);
  return data;
}

export async function multipart(input: Upload, op: Operation): Promise<Body> {
  const { file, language } = input;
  const name = filename(input.filename ?? (typeof file === "string" ? basename(file) : ""));
  const { documentFormat } = format(language);
  const boundary = `cloudprint-${randomUUID()}`;
  const field = (key: string, value: string) =>
    `--${boundary}\r\nContent-Disposition: form-data; name="${key}"\r\n\r\n${value}\r\n`;
  const prefix = Buffer.from(
    field("document_format", documentFormat) +
      (language ? field("document_raw_language", language) : "") +
      `--${boundary}\r\nContent-Disposition: form-data; name="file"; filename="${name}"\r\n` +
      `Content-Type: ${language ? "application/octet-stream" : "application/pdf"}\r\n\r\n`,
  );
  const suffix = Buffer.from(`\r\n--${boundary}--\r\n`);

  if (file instanceof Uint8Array) checkSize(file.byteLength, language);
  const source =
    typeof file === "string"
      ? await fileBlob(file, op)
      : file instanceof Uint8Array
        ? new Blob([file])
        : file;
  check(source instanceof Blob || source instanceof ReadableStream, "Invalid upload source.");
  if (source instanceof Blob) checkSize(source.size, language);
  else check(!source.locked, "Upload stream is already locked.");
  return {
    type: `multipart/form-data; boundary=${boundary}`,
    replayable: source instanceof Blob,
    ...(source instanceof Blob && { length: prefix.length + source.size + suffix.length }),
    async *open(signal: AbortSignal) {
      yield prefix;
      let size = 0;
      const reader = (source instanceof Blob ? source.stream() : source).getReader();
      // Returning an async iterator alone cannot interrupt an outstanding read.
      const cancel = () => {
        void reader.cancel().catch(() => {});
      };
      const stop = addAbortListener(signal, cancel);
      try {
        while (true) {
          const { value, done } = await reader.read();
          if (done) break;
          check(value instanceof Uint8Array, "Upload streams must produce Uint8Array chunks.");
          if (!value.byteLength) continue;
          size += value.byteLength;
          checkSize(size, language);
          yield value;
        }
      } finally {
        stop[Symbol.dispose]();
        cancel();
        reader.releaseLock();
      }
      checkSize(size, language);
      yield suffix;
    },
  };
}
