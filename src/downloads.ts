import { createHash } from "node:crypto";
import type { Writable } from "node:stream";
import { pipeline } from "node:stream/promises";
import { InvalidResponseError } from "./errors.js";
import { type ClientOptions, Http, type RequestOptions } from "./http.js";
import { check, filename } from "./input.js";
import { catalog, type Installer, type ReleaseCatalog } from "./models.js";

const root = "/agent-download-api/v1";

export function downloads(options: ClientOptions = {}) {
  const http = new Http(options);
  return {
    releases(opts?: RequestOptions): Promise<ReleaseCatalog> {
      return http.run(opts, (op) => http.send(op, { path: `${root}/releases` }, catalog));
    },
    /** Stream to a temporary destination. Only use the file after the promise resolves. */
    download(
      installer: Installer,
      openDestination: () => Writable,
      opts?: RequestOptions,
    ): Promise<void> {
      return http.run(opts, (op) => {
        check(
          typeof openDestination === "function",
          "Expected a function returning a writable stream.",
        );
        const { sizeBytes, sha256 } = installer;
        check(
          Number.isSafeInteger(sizeBytes) && sizeBytes > 0 && /^[a-f0-9]{64}$/.test(sha256),
          "Invalid installer metadata.",
        );
        const path = `${root}/installers/${encodeURIComponent(filename(installer.filename))}`;
        return http.exchange(
          op,
          { path, accept: "application/octet-stream" },
          undefined,
          async (response, status, id) => {
            const invalid = new InvalidResponseError(status, id);
            if (status !== 200) throw invalid;
            let total = 0;
            const hash = createHash("sha256");
            await pipeline(
              response,
              async function* (stream) {
                for await (const chunk of stream) {
                  total += chunk.length;
                  if (total > sizeBytes) throw invalid;
                  hash.update(chunk);
                  yield chunk;
                }
                if (total !== sizeBytes || hash.digest("hex") !== sha256) throw invalid;
              },
              openDestination(),
              { signal: op.signal },
            );
          },
        );
      });
    },
  };
}
export type DownloadClient = ReturnType<typeof downloads>;
