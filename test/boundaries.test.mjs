import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { Readable } from "node:stream";
import test from "node:test";
import { setImmediate } from "node:timers/promises";
import { CloudPrint, InvalidResponseError } from "../dist/index.js";
import {
  agentOnboarding,
  context,
  document,
  fixture,
  installation,
  installationId,
  job,
  me,
  oauth,
  printerId,
  reply,
  scopes,
  server,
} from "./support.mjs";

test("me binds identity and permissions to the credential used for that request", async (t) => {
  let payload;
  const { client, app } = await server(t, (req, res) => {
    if (req.url === "/oauth/token") return reply(res, oauth);
    if (req.url.startsWith("/developer-api/")) return reply(res, installation);
    reply(res, payload, 200, { "X-Request-Id": "context-1" });
  });
  const installed = app.installation(installationId);
  for (const [source, bad] of [
    [client, { ...me, client_app_id: randomUUID() }],
    [client, context],
    [client, { ...me, scopes: scopes.slice(1) }],
    [installed, { ...context, account_id: randomUUID() }],
    [installed, { ...context, installation_id: randomUUID() }],
    [installed, { ...context, permissions: scopes.slice(1) }],
    [installed, me],
  ]) {
    payload = bad;
    await assert.rejects(source.me(), {
      name: InvalidResponseError.name,
      status: 200,
      requestId: "context-1",
    });
  }
  payload = { ...me, scopes: scopes.toReversed() };
  assert.equal((await client.me()).clientAppId, me.client_app_id);
});

test("cached credentials report their remaining lifetime", async (t) => {
  const { client, calls } = await server(t, (_req, res) => reply(res, oauth));
  let elapsed = 0;
  t.mock.method(performance, "now", () => elapsed);
  const first = await client.accessToken();
  assert.equal(first.expiresIn, oauth.expires_in);
  elapsed = 60_000;
  const next = await client.accessToken();
  assert.equal(next.expiresIn, oauth.expires_in - 60);
  assert.equal(next.accessToken, first.accessToken);
  assert.equal(calls.length, 1);
});

test("a truncated 429 retains the HTTP status, retry delay and correlation ID", async (t) => {
  const { downloads, calls } = await server(t, (_req, res) => {
    res.writeHead(429, {
      "Content-Length": "500",
      Connection: "close",
      "Retry-After": "6",
      "X-Request-Id": "trace-1",
    });
    res.end('{"error"');
  });
  await assert.rejects(downloads.releases(), {
    name: "ApiError",
    status: 429,
    retryAfter: "6",
    requestId: "trace-1",
  });
  assert.equal(calls.length, 1);
});

test("aborting a blocked multipart upload cancels the source and releases its lock", async (t) => {
  const { client } = await server(t, (_req, res) => reply(res, oauth));
  const controller = new AbortController();
  let cancelled = false;
  const file = new ReadableStream(
    {
      pull() {
        controller.abort();
        return new Promise(() => {});
      },
      cancel() {
        cancelled = true;
      },
    },
    { highWaterMark: 0 },
  );
  await assert.rejects(
    client.documents.upload({ file, filename: "invoice.pdf" }, { signal: controller.signal }),
    { code: "aborted" },
  );
  await setImmediate();
  assert.equal(cancelled, true);
  assert.equal(file.locked, false);
});

test("managed onboarding allows registered local callbacks without permitting other HTTP hosts", async (t) => {
  const { app, calls } = await server(t, (_req, res) => reply(res, {}, 409));
  const create = (returnUri) =>
    app.managedAccounts.create({
      agentOnboarding: { returnUri, state: "test" },
      name: "Shop",
      externalCustomerId: "ext",
      idempotencyKey: "key",
    });
  for (const url of ["http://localhost:3000/onboard", "http://127.0.0.1/onboard"]) {
    await assert.rejects(create(url), { status: 409 });
    assert.equal(calls.at(-1).json().agent_onboarding.return_uri, url);
  }
  for (const url of ["http://localhost.example/cb", "http://127.1/cb", "https://@example.org/cb"]) {
    await assert.rejects(create(url), TypeError);
  }
  assert.equal(calls.length, 2);
});

test("nonstandard document ports are rejected before token acquisition", async (t) => {
  const { client, calls } = await server(t, (_req, res) => reply(res, {}, 422));
  await assert.rejects(
    client.printJobs.fromUrl({ printerId, url: "https://cdn.example:8443/file.pdf" }),
    TypeError,
  );
  assert.equal(calls.length, 0);
});

test("multipart cannot silently omit non-binary chunks in a mixed stream", async (t) => {
  const { client, calls } = await server(t, (req, res) => {
    if (req.url === "/oauth/token") return reply(res, oauth);
    reply(res, document, 201);
  });
  const file = Readable.toWeb(
    Readable.from([Buffer.from("^XA"), "^FDOrder 42^FS", Buffer.from("^XZ")]),
  );
  await assert.rejects(
    client.documents.upload({ file, filename: "label.zpl", language: "zpl" }),
    TypeError,
  );
  assert.ok(!calls.some((call) => call.url === "/api/v1/documents"));
});

test("a stalled HTTP error retains rate limit headers through the response deadline", async (t) => {
  const { downloads, client } = await server(t, (_req, res) => {
    res.writeHead(429, { "Retry-After": "60", "X-Request-Id": "slow-error" });
    res.write("{");
  });
  const expected = { name: "ApiError", status: 429, retryAfter: "60", requestId: "slow-error" };
  await assert.rejects(downloads.releases({ timeoutMs: 150 }), expected);
  await assert.rejects(client.accessToken({ timeoutMs: 150 }), expected);
});

test("managed account operations cannot return a different relationship or customer", async (t) => {
  const view = fixture("PartnerManagedAccountView", { external_customer_id: "other" });
  const { app } = await server(t, (req, res) => {
    reply(res, req.url.includes("?") ? { data: [view], next_cursor: null } : view, 200, {
      "X-Request-Id": "wrong-tenant",
    });
  });
  const accounts = app.managedAccounts;
  const expected = { name: "InvalidResponseError", status: 200, requestId: "wrong-tenant" };
  await assert.rejects(accounts.get(randomUUID()), expected);
  await assert.rejects(accounts.resume(randomUUID()), expected);
  await assert.rejects(accounts.list({ externalCustomerId: "mine" }), expected);
  await assert.rejects(
    accounts.create({
      externalCustomerId: "mine",
      name: "Shop",
      agentOnboarding,
      idempotencyKey: "shop",
    }),
    expected,
  );
  assert.equal(
    (await accounts.get(view.relationship_id.toUpperCase())).relationshipId,
    view.relationship_id,
  );
  assert.equal((await accounts.list({ externalCustomerId: " other " })).items.length, 1);
});

test("polling a specific invitation rejects a claimed invitation with another ID", async (t) => {
  const enrollment = fixture("PartnerAgentEnrollment", {
    status: "claimed",
    agent_id: randomUUID(),
  });
  const { app } = await server(t, (_req, res) => reply(res, enrollment));
  const invitations = app.managedAccounts.invitations(randomUUID());
  await assert.rejects(invitations.get(randomUUID()), InvalidResponseError);
  assert.equal(
    (await invitations.get(enrollment.agent_enrollment_id)).agentId,
    enrollment.agent_id,
  );
});

test("checking job status cannot mark an unrelated job as printed", async (t) => {
  const { client } = await server(t, (req, res) => {
    if (req.url === "/oauth/token") return reply(res, oauth);
    reply(res, { ...job, status: "printed" });
  });
  await assert.rejects(client.printJobs.get(randomUUID()), InvalidResponseError);
  assert.equal((await client.printJobs.get(job.print_job_id.toUpperCase())).status, "printed");
});

test("mixing scope and permission options cannot silently request all access in JavaScript", async (t) => {
  const { app, apiUrl, calls } = await server(t, (req, res) => {
    if (req.url === "/oauth/token") return reply(res, oauth);
    if (req.url.startsWith("/developer-api/")) return reply(res, installation);
    reply(res, fixture("PartnerManagedAccount", { external_customer_id: "shop" }), 201);
  });
  const readOnly = ["printers:read"];
  const credentials = { apiUrl, clientId: me.client_app_id, clientSecret: "test" };
  const requests = [
    () => CloudPrint.account({ ...credentials, permissions: readOnly }).accessToken(),
    () => CloudPrint.account({ ...credentials, scope: "printers:read" }).accessToken(),
    () => app.installation(installationId, { scopes: readOnly }).accessToken(),
    () => app.installation(installationId, readOnly).accessToken(),
    () =>
      app.managedAccounts.create({
        agentOnboarding,
        name: "Shop",
        externalCustomerId: "shop",
        idempotencyKey: "shop",
        scopes: readOnly,
      }),
  ];
  const results = await Promise.allSettled(requests.map(async (request) => request()));
  assert.deepEqual(
    calls.map((call) => call.url),
    [],
  );
  for (const result of results)
    assert.ok(result.status === "rejected" && result.reason instanceof TypeError);
});
