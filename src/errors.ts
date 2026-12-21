export class CloudPrintError extends Error {
  override readonly name: string = this.constructor.name;
}

/** HTTP failure. Deliberately excludes response text, request headers and URLs. */
export class ApiError extends CloudPrintError {
  constructor(
    readonly status: number,
    readonly code: string | undefined,
    readonly requestId: string | undefined,
    /** Retry-After as sent (seconds or an HTTP date). */
    readonly retryAfter: string | undefined,
  ) {
    super(`CloudPrint returned HTTP ${status}.`);
  }
}

export class InvalidResponseError extends CloudPrintError {
  constructor(
    readonly status: number,
    readonly requestId: string | undefined,
  ) {
    super("Unexpected CloudPrint response.");
  }
}

export class TransportError extends CloudPrintError {
  constructor(
    readonly code: "timeout" | "aborted" | "network" | "file",
    readonly requestId?: string,
  ) {
    super(`CloudPrint I/O failed (${code}).`);
  }
}
