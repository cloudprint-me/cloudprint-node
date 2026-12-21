import assert from "node:assert/strict";
import { generateKeyPairSync, randomUUID } from "node:crypto";
import { once } from "node:events";
import { readFileSync } from "node:fs";
import { createServer } from "node:http";

export const contract = JSON.parse(
  readFileSync(process.env.CLOUDPRINT_OPENAPI || new URL("fixtures/openapi.json", import.meta.url)),
);
export const { privateKey, publicKey } = generateKeyPairSync("rsa", { modulusLength: 2048 });
export const keyId = randomUUID();
export const accountId = randomUUID();
export const installationId = randomUUID();
export const printerId = randomUUID();
export const documentId = randomUUID();
export const relationshipId = randomUUID();
export const appId = "cp_app_test";
export const secret = "local+secret&=?";
export const scopes = [
  "agents:read",
  "printers:read",
  "documents:write",
  "print_jobs:write",
  "print_jobs:read",
];
export const oauth = {
  token_type: "Bearer",
  expires_in: 3600,
  scope: scopes.join(" "),
  access_token: "private-token",
};
export const installation = {
  token_type: "Bearer",
  expires_in: 3600,
  permissions: scopes,
  access_token: "installation-token",
  installation_id: installationId,
  account_id: accountId,
};
export const me = {
  authorization_mode: "client_credentials",
  account_id: accountId,
  account_name: "Store",
  client_app_id: randomUUID(),
  client_app_name: "App",
  scopes,
  installation_id: null,
};
export const context = {
  authorization_mode: "app_installation",
  account_id: accountId,
  account_name: "Store",
  application_id: randomUUID(),
  application_name: "App",
  permissions: scopes,
  installation_id: installationId,
};
export const onboardingUrl = "https://connect.cloudprint.me/setup#token=private-link";
export const agentOnboarding = {
  returnUri: "https://shop.example/cb?from=desk",
  state: "single-use",
};

export function resolve(schema) {
  return schema.$ref ? contract.components.schemas[schema.$ref.split("/").at(-1)] : schema;
}

// Fill complete nested responses from the snapshot, including nullable enum values.
function sample(schema) {
  const shape = resolve(schema);
  if (shape.allOf) return Object.assign({}, ...shape.allOf.map(sample));
  if (Array.isArray(shape.type) && shape.type.includes("null")) return null;
  if (shape.type === "object")
    return Object.fromEntries(Object.entries(shape.properties).map(([k, v]) => [k, sample(v)]));
  if (shape.type === "array") return [sample(shape.items)];
  if (shape.format === "uuid") return randomUUID();
  if (shape.format === "date-time") return new Date().toISOString();
  return (
    shape.example ??
    shape.enum?.[0] ??
    (shape.type === "string" ? "example" : shape.type === "boolean" ? true : 1)
  );
}
export function fixture(type, fields = {}) {
  return { ...sample(contract.components.schemas[type]), ...fields };
}
export const job = fixture("PrintJob", { printer_id: printerId, document_id: documentId });
export const document = fixture("UploadedDocument", { document_id: documentId });

export function reply(res, data, status = 200, headers = {}) {
  res.writeHead(status, { "content-type": "application/json", ...headers });
  res.end(JSON.stringify(data));
}

export async function server(t, handler) {
  const { CloudPrint } = await import("../dist/index.js");
  const calls = [];
  const failures = [];
  const host = createServer(async (req, res) => {
    try {
      const chunks = [];
      for await (const chunk of req) chunks.push(chunk);
      const body = Buffer.concat(chunks);
      const call = {
        url: req.url,
        method: req.method,
        headers: req.headers,
        body,
        json: () => JSON.parse(body),
      };
      calls.push(call);
      await handler(call, res);
    } catch (error) {
      failures.push(error);
      res.destroy();
    }
  });
  host.listen(0, "127.0.0.1");
  await once(host, "listening");
  t.after(async () => {
    host.closeAllConnections();
    await new Promise((resolve) => host.close(resolve));
    if (failures.length) throw failures[0];
  });
  const apiUrl = `http://127.0.0.1:${host.address().port}`;
  return {
    calls,
    apiUrl,
    app: CloudPrint.application({ apiUrl, clientId: appId, keyId, privateKey }),
    client: CloudPrint.account({
      apiUrl,
      clientId: me.client_app_id,
      clientSecret: secret,
      scopes,
    }),
    downloads: CloudPrint.downloads({ apiUrl }),
  };
}

export function code(expected) {
  return (error) => {
    assert.equal(error.code, expected);
    return true;
  };
}
