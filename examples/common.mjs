import { ApiError, InvalidResponseError, TransportError } from "@cloudprint/sdk";

/** @param {string} name */
export function required(name) {
  const value = process.env[name];
  if (!value) throw new Error(`Set ${name} before running this example.`);
  return value;
}

export function requireWritePermission() {
  if (process.env.CLOUDPRINT_ALLOW_WRITES !== "yes") {
    throw new Error(
      "Write blocked. Review the inputs and explicitly set CLOUDPRINT_ALLOW_WRITES=yes.",
    );
  }
}

/** @param {unknown} error */
export function report(error) {
  process.exitCode = 1;
  if (error instanceof ApiError) {
    console.error("API error", error.status, error.code, error.requestId, error.retryAfter);
  } else if (error instanceof InvalidResponseError) {
    console.error("Unexpected response", error.status, error.requestId);
  } else if (error instanceof TransportError) {
    console.error("I/O failure", error.code, error.requestId);
  } else {
    console.error("Check the inputs and credentials.");
  }
}
