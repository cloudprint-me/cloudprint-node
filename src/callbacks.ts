import { randomBytes, timingSafeEqual } from "node:crypto";
import { check, permissions, secureUrl, uuid, validText } from "./input.js";
import type { Permission } from "./models.js";

export function generateState(): string {
  return randomBytes(32).toString("base64url");
}

export interface Consent {
  redirectUri: string;
  state: string;
  permissions: readonly Permission[];
}
export interface Onboarding {
  returnUri: string;
  state: string;
}

function callbackUri(uri: string, reserved: string[]) {
  const url = secureUrl(uri, true);
  check(Buffer.byteLength(uri) <= 2048 && !uri.includes("*"), "Invalid callback URI.");
  for (const name of url.searchParams.keys()) {
    // PHP's parse_str also recognizes bracketed arrays and normalizes dots and spaces.
    const normalized = name.split("[")[0]?.trimStart().replace(/[. ]/g, "_");
    check(
      !normalized || !reserved.includes(normalized),
      "Remove reserved parameters from the callback URI.",
    );
  }
  return url;
}

function validateState(state: string, limit: number) {
  check(
    validText(state) &&
      Buffer.byteLength(state) <= limit &&
      (limit === 512 || state.trim() === state),
    "Invalid callback state.",
  );
}

export function authorizationUrl(accountOrigin: string, clientId: string, input: Consent): string {
  callbackUri(input.redirectUri, ["state", "setup_action", "installation_id"]);
  validateState(input.state, 1024);
  const url = new URL("/app/installations/new", accountOrigin);
  url.search = new URLSearchParams({
    client_id: clientId,
    redirect_uri: input.redirectUri,
    state: input.state,
    permissions: permissions(input.permissions).join(" "),
  }).toString();
  return url.href;
}

export function onboarding({ returnUri, state }: Onboarding): Onboarding {
  const url = callbackUri(returnUri, ["state", "result", "agent_id"]);
  // Hosted onboarding accepts only localhost and IPv4 loopback for plain HTTP.
  check(
    url.protocol === "https:" || url.hostname !== "[::1]",
    "Unsupported onboarding callback host.",
  );
  validateState(state, 512);
  return { returnUri, state };
}

function one(params: URLSearchParams, name: string): string {
  const [value, ...rest] = params.getAll(name);
  check(value && !rest.length, "Missing or duplicate callback parameter.");
  return value;
}

function verifyState(params: URLSearchParams, expected: string, limit: number) {
  validateState(expected, limit);
  const received = one(params, "state");
  check(
    Buffer.byteLength(received) === Buffer.byteLength(expected) &&
      timingSafeEqual(Buffer.from(received), Buffer.from(expected)),
    "Callback state mismatch.",
  );
}

export type InstallationCallback =
  | { action: "cancelled" }
  | {
      action: "installed" | "permissions_updated";
      installationId: string;
    };
export function parseInstallationCallback(
  params: URLSearchParams,
  expectedState: string,
): InstallationCallback {
  verifyState(params, expectedState, 1024);
  const action = one(params, "setup_action");
  if (action === "cancelled" && !params.has("installation_id")) return { action };
  check(
    action === "installed" || action === "permissions_updated",
    "Invalid installation callback.",
  );
  return { action, installationId: uuid(one(params, "installation_id")) };
}

export type OnboardingCallback = { result: "expired" } | { result: "ready"; agentId: string };
export function parseOnboardingCallback(
  params: URLSearchParams,
  expectedState: string,
): OnboardingCallback {
  verifyState(params, expectedState, 512);
  const result = one(params, "result");
  if (result === "expired" && !params.has("agent_id")) return { result };
  check(result === "ready", "Invalid onboarding callback.");
  return { result, agentId: uuid(one(params, "agent_id")) };
}
