import { createPrivateKey, KeyObject, randomUUID, sign } from "node:crypto";
import { addAbortListener } from "node:events";
import { CloudPrintError } from "./errors.js";
import {
  type ClientOptions,
  defaultApiOrigin,
  type Http,
  jsonBody,
  type Operation,
  stringBody,
} from "./http.js";
import { check, origin, requestedPermissions, uuid, validText } from "./input.js";
import {
  type ClientContext,
  installationToken,
  type InstallationToken,
  oauthToken,
  type OAuthToken,
  type Permission,
} from "./models.js";
import { abortable } from "./transport.js";

export interface AccountOptions extends ClientOptions {
  clientId: string;
  clientSecret: string;
  scopes?: readonly Permission[];
}
/** Sign the exact bytes with RSASSA-PKCS1-v1_5 and SHA-256. Return raw signature bytes. */
export type RS256Signer = (
  input: Uint8Array,
  signal: AbortSignal,
) => Uint8Array | Promise<Uint8Array>;
export type ApplicationOptions = ClientOptions & {
  clientId: string;
  keyId: string;
  accountUrl?: string;
  /** Trusted HTTPS origin for an independent environment's JWT audience. The SDK appends the path. */
  audienceOrigin?: string;
} & (
    | { privateKey: string | Buffer | KeyObject; signer?: never }
    | { signer: RS256Signer; privateKey?: never }
  );
export interface InstallationOptions {
  permissions?: readonly Permission[];
  /** Bind the token to the account in your tenant mapping before it can be used. */
  expectedAccountId?: string;
}

export type Token = OAuthToken | InstallationToken;
type Issue<T> = (op: Operation) => Promise<T>;

interface Pending<T> {
  controller: AbortController;
  promise: Promise<T>;
  waiters: number;
}

/** One source per immutable authorization context. No global credential cache. */
export class Tokens<T extends Token> {
  #issue: Issue<T>;
  #pending: Pending<T> | undefined;
  #cached: { token: T; renewAt: number } | undefined;

  constructor(
    issue: Issue<T>,
    readonly matchesContext: (context: ClientContext, token: T) => boolean,
  ) {
    this.#issue = issue;
  }

  reject(token: T) {
    // A slow 401 for a previous generation must not invalidate its replacement.
    if (this.#cached?.token === token) this.#cached = undefined;
  }

  async get({ signal, requestId }: Operation): Promise<T> {
    signal.throwIfAborted();
    if (this.#cached && performance.now() < this.#cached.renewAt) return this.#cached.token;
    if (!this.#pending) {
      const controller = new AbortController();
      const start = performance.now();
      const promise = this.#issue({ signal: controller.signal, requestId })
        .then((token) => {
          controller.signal.throwIfAborted();
          const ttl = token.expiresIn * 1000;
          const expiresAt = start + ttl;
          if (expiresAt <= performance.now())
            throw new CloudPrintError("Received an expired token.");
          const renewAt = expiresAt - Math.min(30_000, ttl / 10);
          Object.defineProperties(token, {
            accessToken: { enumerable: false },
            expiresIn: {
              get: () => Math.max(0, Math.ceil((expiresAt - performance.now()) / 1000)),
            },
          });
          this.#cached = { token: Object.freeze(token), renewAt };
          return token;
        })
        .finally(() => {
          if (this.#pending?.controller === controller) this.#pending = undefined;
        });
      this.#pending = { controller, promise, waiters: 0 };
    }

    const pending = this.#pending;
    pending.waiters++;
    return new Promise<T>((resolve, reject) => {
      const listener = addAbortListener(signal, () => {
        if (--pending.waiters === 0 && this.#pending === pending) {
          this.#pending = undefined;
          // Let HTTP finish aborting so an error already received retains its headers.
          pending.controller.abort();
        } else {
          reject(signal.reason);
        }
      });
      pending.promise.then(resolve, reject).finally(() => listener[Symbol.dispose]());
    });
  }
}

function samePermissions(
  expected: readonly string[] | undefined,
  actual: readonly string[],
): boolean {
  return (
    new Set(actual).size === actual.length &&
    (!expected || (expected.length === actual.length && expected.every((p) => actual.includes(p))))
  );
}

export function accountTokens(http: Http, options: AccountOptions): Tokens<OAuthToken> {
  const { clientId, clientSecret } = options;
  check(
    validText(clientId) && validText(clientSecret),
    "Account client ID and secret are required.",
  );
  const requested = requestedPermissions(options, "scopes");
  const form = new URLSearchParams({
    grant_type: "client_credentials",
    client_id: clientId,
    client_secret: clientSecret,
  });
  if (requested) form.set("scope", requested.join(" "));
  const body = stringBody(form.toString(), "application/x-www-form-urlencoded");
  const schema = oauthToken.refine((t) => samePermissions(requested, t.scope.split(" ")));
  return new Tokens(
    (op) => http.send(op, { method: "POST", path: "/oauth/token", body }, schema),
    (ctx, token) =>
      ctx.authorizationMode === "client_credentials" &&
      ctx.clientAppId === clientId.toLowerCase() &&
      samePermissions(token.scope.split(" "), ctx.scopes),
  );
}

function encode(value: object): string {
  return Buffer.from(JSON.stringify(value)).toString("base64url");
}

function localSigner(privateKey: string | Buffer | KeyObject): RS256Signer {
  let key: KeyObject;
  try {
    key = privateKey instanceof KeyObject ? privateKey : createPrivateKey(privateKey);
  } catch {
    throw new TypeError("Could not load the application private key.");
  }
  check(
    key.type === "private" &&
      key.asymmetricKeyType === "rsa" &&
      (key.asymmetricKeyDetails?.modulusLength ?? 0) >= 2048,
    "Expected an RSA private key of at least 2048 bits.",
  );
  return (input) => sign("RSA-SHA256", input, key);
}

export function signer({
  clientId,
  keyId,
  privateKey,
  signer,
  audienceOrigin = defaultApiOrigin,
}: ApplicationOptions) {
  check(validText(clientId), "Application client ID is required.");
  const audience = origin(audienceOrigin);
  const header = encode({ alg: "RS256", kid: uuid(keyId) });
  check(
    (privateKey !== undefined && signer === undefined) ||
      (privateKey === undefined && typeof signer === "function"),
    "Supply exactly one private key or RS256 signer.",
  );
  const signBytes = privateKey === undefined ? signer : localSigner(privateKey);
  return async (path: string, { signal }: Operation): Promise<string> => {
    signal.throwIfAborted();
    const iat = Math.floor(Date.now() / 1000);
    const exp = iat + 120;
    const claims = encode({
      iss: clientId,
      sub: clientId,
      aud: audience + path,
      iat,
      exp,
      jti: randomUUID(),
    });
    const message = `${header}.${claims}`;
    try {
      const result = signBytes(Buffer.from(message), signal);
      const signature = result instanceof Uint8Array ? result : await abortable(signal, result);
      if (
        !(signature instanceof Uint8Array) ||
        signature.byteLength < 256 ||
        Date.now() >= exp * 1000
      )
        throw new Error();
      return `${message}.${Buffer.from(signature).toString("base64url")}`;
    } catch {
      throw new CloudPrintError("Could not sign the application assertion.");
    }
  };
}

export function installationTokens(
  http: Http,
  signAssertion: ReturnType<typeof signer>,
  id: string,
  options: InstallationOptions,
): Tokens<InstallationToken> {
  const installationId = uuid(id);
  const requested = requestedPermissions(options, "permissions");
  const { expectedAccountId } = options;
  const accountId = expectedAccountId === undefined ? undefined : uuid(expectedAccountId);
  const path = `/developer-api/v1/app-installations/${installationId}/access-tokens`;
  const body = jsonBody({ permissions: requested });
  const schema = installationToken.refine(
    (t) =>
      t.installationId === installationId &&
      (!accountId || t.accountId === accountId) &&
      samePermissions(requested, t.permissions),
  );
  return new Tokens(
    async (op) =>
      http.send(op, { method: "POST", path, body }, schema, await signAssertion(path, op)),
    (ctx, token) =>
      ctx.authorizationMode === "app_installation" &&
      ctx.accountId === token.accountId &&
      ctx.installationId === token.installationId &&
      samePermissions(token.permissions, ctx.permissions),
  );
}
