import { id, permission, type Permission } from "./models.js";

// Only errors raised by SDK validation are safe to propagate through the stream pipeline.
export class InputError extends TypeError {}

export function check(value: unknown, message: string): asserts value {
  if (!value) throw new InputError(message);
}

export function validText(value: string, limit = Infinity): boolean {
  return (
    typeof value === "string" &&
    value.trim() !== "" &&
    !/\p{Cc}/u.test(value) &&
    value.isWellFormed() &&
    (limit === Infinity || Array.from(value).length <= limit)
  );
}

export function uuid(value: string): string {
  check(id.safeParse(value).success, "Expected a UUID.");
  return value.toLowerCase();
}

export function permissions(values: readonly Permission[]): Permission[] {
  check(
    Array.isArray(values) &&
      values.length > 0 &&
      Array.from(values).every((p) => permission.safeParse(p).success) &&
      new Set(values).size === values.length,
    "Specify a non-empty list of distinct CloudPrint permissions.",
  );
  return [...values];
}

// Omitting the field requests every grant. Catch mixed authorization options in plain JS.
export function requestedPermissions(
  options: { scopes?: readonly Permission[]; permissions?: readonly Permission[] },
  field: "scopes" | "permissions",
): Permission[] | undefined {
  const other = field === "scopes" ? "permissions" : "scopes";
  check(
    options &&
      typeof options === "object" &&
      !Array.isArray(options) &&
      !(other in options) &&
      !("scope" in options) &&
      !("permission" in options),
    `Use the ${field} option to request a subset of access rights.`,
  );
  const values = options[field];
  return values === undefined ? undefined : permissions(values);
}

export function key(value: string, limit: 128 | 200): string {
  check(
    typeof value === "string" && value.length <= limit && /^[!-~]+$/.test(value),
    `Idempotency key must contain 1–${limit} visible ASCII characters.`,
  );
  return value;
}

export function filename(value: string): string {
  check(
    validText(value, 255) && !/[\\/"]/.test(value) && value !== "." && value !== "..",
    "Expected a filename without directory components or quotes.",
  );
  return value;
}

export function secureUrl(raw: string, loopback = false): URL {
  const local = loopback && /^http:\/\/(localhost|127\.0\.0\.1|\[::1\])(:\d+)?([/?]|$)/i.test(raw);
  check(
    validText(raw) &&
      !/[\\#\s]/.test(raw) &&
      (/^https:\/\/[^/]/i.test(raw) || local) &&
      URL.canParse(raw),
    "Expected an absolute HTTPS URL without a fragment.",
  );
  const url = new URL(raw);
  check(!/^https?:\/\/[^/?]*@/i.test(raw) && !url.hostname.includes("*"), "Invalid URL authority.");
  return url;
}

export function origin(value: string, allowHttpLoopback = false): string {
  const url = secureUrl(value, allowHttpLoopback);
  check(/^https?:\/\/[^/?#]+\/?$/i.test(value), "Expected an origin without a path or query.");
  return url.origin;
}

export interface ListParams {
  limit?: number;
  cursor?: string | null;
}

export function query({ limit, cursor }: ListParams, externalCustomerId?: string): string {
  const params = new URLSearchParams();
  if (limit !== undefined) {
    check(
      Number.isInteger(limit) && limit >= 1 && limit <= 100,
      "Limit must be an integer from 1 to 100.",
    );
    params.set("limit", String(limit));
  }
  if (cursor != null) {
    check(validText(cursor), "Invalid cursor.");
    params.set("cursor", cursor);
  }
  if (externalCustomerId !== undefined) {
    check(
      cursor == null && validText(externalCustomerId, 160),
      "Exact customer lookup requires an ID and no cursor.",
    );
    params.set("external_customer_id", externalCustomerId);
  }
  return params.size ? `?${params}` : "";
}
