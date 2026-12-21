import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { Writable } from "node:stream";
import test from "node:test";
import { CloudPrint, ApiError, InvalidResponseError, TransportError } from "../dist/index.js";
import {
  appId,
  privateKey,
  keyId,
  relationshipId,
  installationId,
  document,
  job,
  me,
  oauth,
  printerId,
  documentId,
  secret,
  reply,
  server,
  code,
} from "./support.mjs";

const credentials = { clientId: me.client_app_id, clientSecret: secret };
const jobInput = { printerId, documentId, idempotencyKey: "stable" };

test("native fetch sends streamed multipart and reuses bytes across a single 401", async (t) => {
  let tokens = 0;
  const { apiUrl, calls } = await server(t, (req, res) => {
    if (req.url === "/oauth/token")
      return reply(res, { ...oauth, access_token: `token${++tokens}` });
    if (tokens === 1) return reply(res, {}, 401);
    if (req.url === "/api/v1/documents") return reply(res, document, 201);
    reply(res, job, 201);
  });
  const client = CloudPrint.account({ ...credentials, apiUrl, fetch });
  const file = Buffer.alloc(100000, 120);
  const uploaded = await client.documents.upload({ file, filename: "invoice.pdf" });
  assert.equal(uploaded.documentId, documentId);
  assert.equal(calls.length, 4);
  assert.deepEqual(calls[1].body, calls[3].body);
  assert.equal(calls[3].headers.authorization, "Bearer token2");
  assert.equal(calls[3].body.length, Number(calls[3].headers["content-length"]));
  assert.ok(calls[3].body.includes(file));
  await client.printJobs.create(jobInput);
  assert.equal(calls[4].headers["idempotency-key"], "stable");
  assert.deepEqual(calls[4].json(), { printer_id: printerId, document_id: documentId });
});

test("injected fetch sends a one-shot body only once; later calls obtain fresh credentials", async () => {
  let exchanges = 0;
  let uploads = 0;
  const client = CloudPrint.account({
    ...credentials,
    fetch: async (url, init) => {
      if (url.endsWith("/token")) {
        exchanges++;
        return Response.json(oauth);
      }
      uploads++;
      await new Response(init.body).arrayBuffer();
      return Response.json({ error_code: "access_denied" }, { status: 401 });
    },
  });
  await assert.rejects(
    client.documents.upload({ file: new Blob(["abc"]).stream(), filename: "a" }),
    { status: 401 },
  );
  await client.accessToken();
  assert.equal(exchanges, 2);
  assert.equal(uploads, 1);
});

test("trusted fetch still refuses HTTP redirects and unexpected final URLs", async (t) => {
  const target = await server(t, (_req, res) => reply(res, me));
  const { apiUrl, calls } = await server(t, (_req, res) =>
    reply(res, {}, 307, { Location: target.apiUrl }),
  );
  const client = CloudPrint.bearer({ apiUrl, fetch, accessToken: "one" });
  await assert.rejects(client.printJobs.create(jobInput), { status: 307 });
  assert.equal(calls.length, 1);
  assert.equal(target.calls.length, 0);
  for (const props of [{ redirected: { value: true } }, { url: { value: target.apiUrl } }]) {
    const client = CloudPrint.bearer({
      accessToken: "one",
      fetch: async () => Object.defineProperties(Response.json(me), props),
    });
    await assert.rejects(client.me(), TransportError);
  }
  assert.throws(() => CloudPrint.downloads({ fetch: {} }), TypeError);
});

test("a transport that stalls before headers or during a response cannot bypass deadlines", async () => {
  const waiting = Promise.withResolvers();
  let cancelled = 0;
  const stream = () =>
    new ReadableStream({
      cancel() {
        cancelled++;
      },
    });
  const cases = [
    () => waiting.promise,
    async () => new Response(stream()),
    async () =>
      new Response(stream(), {
        status: 429,
        headers: { "X-Request-Id": "trace", "Retry-After": "9" },
      }),
  ];
  for (const [i, fetch] of cases.entries()) {
    const client = CloudPrint.bearer({ fetch, accessToken: "one", timeoutMs: 30 });
    await assert.rejects(
      client.me(),
      i === 2 ? { status: 429, requestId: "trace", retryAfter: "9" } : code("timeout"),
    );
    if (i === 0) waiting.resolve(new Response(stream()));
  }
  assert.equal(cancelled, 3);
});

test("the fetch adapter limits actual JSON bytes and retains HTTP status on truncated errors", async () => {
  const responses = [
    new Response(new Uint8Array(16 * 1024 * 1024 + 1), { headers: { "content-length": "1" } }),
    new Response(
      new ReadableStream({
        start(c) {
          c.error(new Error("not for logs"));
        },
      }),
      { status: 503, headers: { "retry-after": "1" } },
    ),
    new Response(null, { status: 204 }),
  ];
  const client = CloudPrint.bearer({ accessToken: "one", fetch: async () => responses.shift() });
  await assert.rejects(client.me(), InvalidResponseError);
  await assert.rejects(
    client.me(),
    (e) => e instanceof ApiError && e.status === 503 && e.retryAfter === "1",
  );
  await assert.rejects(client.me(), InvalidResponseError);
});

test("fetch downloads verify size and hash while streaming to the supplied sink", async () => {
  const data = Buffer.from("installer");
  const installer = {
    filename: "setup.exe",
    sizeBytes: data.length,
    sha256: createHash("sha256").update(data).digest("hex"),
  };
  const downloads = CloudPrint.downloads({ fetch: async () => new Response(data) });
  const received = [];
  const open = () =>
    new Writable({
      write(chunk, _encoding, done) {
        received.push(chunk);
        done();
      },
    });
  await downloads.download(installer, open);
  assert.deepEqual(Buffer.concat(received), data);
  await assert.rejects(
    downloads.download({ ...installer, sizeBytes: 1 }, open),
    InvalidResponseError,
  );
  await assert.rejects(
    downloads.download({ ...installer, sha256: "0".repeat(64) }, open),
    InvalidResponseError,
  );
});

test("cancelling fetch upload releases an active reader even if transport never resolves", async () => {
  const entered = Promise.withResolvers();
  const cancelled = Promise.withResolvers();
  const file = new ReadableStream(
    {
      pull() {
        entered.resolve();
      },
      cancel() {
        cancelled.resolve();
      },
    },
    { highWaterMark: 0 },
  );
  const controller = new AbortController();
  const client = CloudPrint.bearer({
    accessToken: "one",
    fetch: async (_url, init) => {
      await new Response(init.body).arrayBuffer();
      return new Promise(() => {});
    },
  });
  const operation = client.documents.upload(
    { file, filename: "a.pdf" },
    { signal: controller.signal },
  );
  await entered.promise;
  controller.abort();
  await assert.rejects(operation, code("aborted"));
  await cancelled.promise;
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(file.locked, false);
});

test("an exception while reading a successful response never replays a write as a 401", async () => {
  let writes = 0;
  const client = CloudPrint.account({
    ...credentials,
    fetch: async (url) => {
      if (url.endsWith("/token")) return Response.json(oauth);
      writes++;
      return new Response(
        new ReadableStream({
          start(controller) {
            controller.error(new ApiError(401, "not-a-real-401"));
          },
        }),
        { status: 201 },
      );
    },
  });
  await assert.rejects(client.printJobs.create(jobInput), TransportError);
  assert.equal(writes, 1);
});

test("a successful job response must identify the requested printer and stored document", async () => {
  const jobs = [
    { ...job, printer_id: documentId },
    { ...job, document_id: printerId },
  ];
  const client = CloudPrint.bearer({
    accessToken: "one",
    fetch: async () => Response.json(jobs.shift(), { status: 201 }),
  });
  for (let i = 0; i < 2; i++)
    await assert.rejects(client.printJobs.create(jobInput), InvalidResponseError);
});

test("a stalled cancellation callback cannot delay a fetch response deadline", async () => {
  const client = CloudPrint.bearer({
    accessToken: "one",
    fetch: async () =>
      new Response(
        new ReadableStream({
          cancel() {
            return new Promise(() => {});
          },
        }),
      ),
  });
  await assert.rejects(client.me({ timeoutMs: 20 }), code("timeout"));
});

test("an empty or unrecognized scope cannot be cached when requesting all granted permissions", async () => {
  const scopes = ["", "unrecognized", oauth.scope];
  const client = CloudPrint.account({
    ...credentials,
    fetch: async () => Response.json({ ...oauth, scope: scopes.shift() }),
  });
  for (let i = 0; i < 2; i++) await assert.rejects(client.accessToken(), InvalidResponseError);
  assert.equal((await client.accessToken()).scope, oauth.scope);
});

test("native fetch must not replay writes or a signed exchange after HTTP 421", async (t) => {
  const { apiUrl, calls } = await server(t, (_req, res) => reply(res, {}, 421));
  const options = { apiUrl, fetch };
  const print = CloudPrint.bearer({ ...options, accessToken: "one" });
  const app = CloudPrint.application({ ...options, clientId: appId, privateKey, keyId });
  const accounts = app.managedAccounts;
  for (const operation of [
    () => print.printJobs.create(jobInput),
    () => CloudPrint.account({ ...options, ...credentials }).accessToken(),
    () => app.installation(installationId).accessToken(),
    () => accounts.suspend(relationshipId),
    () => accounts.agents(relationshipId).revoke(printerId),
  ])
    await assert.rejects(operation(), { status: 421 });
  assert.deepEqual(
    calls.map(({ method, url }) => [method, url]),
    [
      ["POST", "/api/v1/print-jobs"],
      ["POST", "/oauth/token"],
      ["POST", `/developer-api/v1/app-installations/${installationId}/access-tokens`],
      ["POST", `/partner-api/v1/accounts/${relationshipId}/suspend`],
      ["DELETE", `/partner-api/v1/accounts/${relationshipId}/agents/${printerId}`],
    ],
  );
  assert.equal(calls[3].body.length, 0);
  assert.equal(calls[4].body.length, 0);
});

test("native fetch retains SDK validation errors for malformed upload chunks", async (t) => {
  const { apiUrl } = await server(t, (_req, res) => reply(res, document, 201));
  const client = CloudPrint.bearer({ apiUrl, fetch, accessToken: "one" });
  const file = new ReadableStream({
    start(controller) {
      controller.enqueue(Buffer.from("first"));
      controller.enqueue("not binary");
      controller.close();
    },
  });
  await assert.rejects(client.documents.upload({ file, filename: "label.pdf" }), TypeError);
  assert.equal(file.locked, false);
});

test("an adapter error reading a 201 header cannot masquerade as an HTTP 401", async () => {
  let writes = 0,
    tokens = 0;
  const client = CloudPrint.account({
    ...credentials,
    fetch: async (url) => {
      if (url.endsWith("/token")) {
        tokens++;
        return Response.json(oauth);
      }
      writes++;
      const response = Response.json(job, { status: 201 });
      response.headers.get = () => {
        throw new ApiError(401, "not-a-real-401");
      };
      return response;
    },
  });
  await assert.rejects(client.printJobs.create(jobInput, { requestId: "req-42" }), {
    name: "TransportError",
    code: "network",
    requestId: "req-42",
  });
  await client.accessToken();
  assert.equal(writes, 1);
  assert.equal(tokens, 1);
});

test("a real 401 with a broken body still permits one identical retry through fetch", async () => {
  let tokens = 0;
  const writes = [];
  const client = CloudPrint.account({
    ...credentials,
    fetch: async (url, init) => {
      if (url.endsWith("/token"))
        return Response.json({ ...oauth, access_token: `token-${++tokens}` });
      writes.push({
        body: await new Response(init.body).text(),
        key: init.headers["Idempotency-Key"],
        auth: init.headers.Authorization,
      });
      if (writes.length === 1)
        return new Response(
          new ReadableStream({
            start(controller) {
              controller.error(new Error("broken body"));
            },
          }),
          { status: 401 },
        );
      return Response.json(job, { status: 201 });
    },
  });
  const result = await client.printJobs.create(jobInput);
  assert.equal(result.printJobId, job.print_job_id);
  assert.equal(tokens, 2);
  assert.equal(writes.length, 2);
  assert.equal(writes[0].key, jobInput.idempotencyKey);
  assert.deepEqual(JSON.parse(writes[0].body), { printer_id: printerId, document_id: documentId });
  assert.equal(writes[0].auth, "Bearer token-1");
  assert.deepEqual(writes[1], { ...writes[0], auth: "Bearer token-2" });
});
