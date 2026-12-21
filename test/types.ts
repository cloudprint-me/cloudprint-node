import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import {
  type ApplicationClient,
  type InstallationToken,
  CloudPrint,
  generateState,
  isTerminal,
  type Page,
  parseInstallationCallback,
  type Permission,
  type PrintClient,
  type Printer,
  type PrintJob,
  type PrintOptions,
} from "@cloudprint/sdk";

const state = generateState();
const installationId = randomUUID();
const callback = parseInstallationCallback(
  new URLSearchParams({
    state,
    setup_action: "installed",
    installation_id: installationId,
  }),
  state,
);
assert.ok(callback.action !== "cancelled");
assert.equal(callback.installationId, installationId);
assert.equal(isTerminal("failed"), true);
const client: PrintClient = CloudPrint.account({ clientId: "test", clientSecret: "test" });
assert.equal(typeof client.printJobs.create, "function");

// Type-check representative consumers without contacting CloudPrint.
export async function examples(app: ApplicationClient, printerId: string, file: Buffer) {
  const permissions = [
    "printers:read",
    "documents:write",
    "print_jobs:write",
  ] as const satisfies readonly Permission[];
  const installed = app.installation(installationId, { permissions });
  const token = await installed.accessToken();
  const accountId: string = token.accountId;
  const printers: Page<Printer> = await installed.printers.list({ limit: 10 });
  const options: PrintOptions = { duplexMode: "simplex", copies: 2 };
  const job: PrintJob = await installed.printJobs.fromUrl(
    { printerId, url: "https://example.org/a.pdf", options },
    { signal: AbortSignal.timeout(1000) },
  );
  const uploaded = await installed.documents.upload({
    file,
    filename: "label.cpcl",
    language: "cpcl",
  });
  return { accountId, printers, job, uploaded };
}

export function invalidInputs(app: ApplicationClient, token: InstallationToken) {
  // @ts-expect-error a shared cached token is read-only
  token.expiresIn = 1;
  // @ts-expect-error cached permissions cannot be mutated
  token.permissions.push("agents:read");
  // @ts-expect-error a caller cannot select an account during issuance
  app.installation(installationId, { accountId: "account" });
  // @ts-expect-error scope names are closed
  app.installation(installationId, { permissions: ["agents:write"] });
  // @ts-expect-error in-memory uploads require a filename
  client.documents.upload({ file: Buffer.alloc(1) });
  // @ts-expect-error a document ID is required
  client.printJobs.create({ printerId: "printer" });
  // @ts-expect-error only documented lifecycle states are supported
  isTerminal("queued");
}

export function extensions() {
  const app = CloudPrint.application({
    clientId: "app",
    keyId: randomUUID(),
    apiUrl: "https://gateway.example.test:8443",
    audienceOrigin: "https://audience.example.test",
    signer: async (bytes, signal) => {
      signal.throwIfAborted();
      return Buffer.from(bytes);
    },
    fetch: globalThis.fetch,
  });
  const external = CloudPrint.bearer({
    accessToken: "opaque",
    fetch: async (url, init) => fetch(url, init),
  });
  const printers: AsyncIterable<Printer> = external.printers.iterate({ limit: 1 });
  const accounts = app.managedAccounts.iterate({ externalCustomerId: "customer" });
  // @ts-expect-error only Developer Applications sign assertions
  CloudPrint.bearer({ accessToken: "opaque", audienceOrigin: "https://audience.example.test" });
  // @ts-expect-error a supplied bearer token has no issuance metadata
  external.accessToken();
  // @ts-expect-error local and remote signing are mutually exclusive
  CloudPrint.application({
    clientId: "app",
    keyId: randomUUID(),
    privateKey: "key",
    signer: async () => Buffer.alloc(256),
  });
  // @ts-expect-error signing returns raw bytes
  CloudPrint.application({ clientId: "app", keyId: randomUUID(), signer: async () => "base64" });
  return { printers, accounts };
}
