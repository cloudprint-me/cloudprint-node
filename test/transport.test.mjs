import assert from "node:assert/strict";
import { createHash, randomUUID } from "node:crypto";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Writable } from "node:stream";
import test from "node:test";
import { inspect } from "node:util";
import { ApiError, InvalidResponseError, TransportError } from "../dist/index.js";
import {
  agentOnboarding,
  code,
  document,
  documentId,
  job,
  me,
  oauth,
  printerId,
  reply,
  secret,
  server,
} from "./support.mjs";

const params = { printerId, documentId, idempotencyKey: "invoice-1" };
async function localPdf(t) {
  const dir = await mkdtemp(join(tmpdir(), "cloudprint-test-"));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const file = join(dir, "invoice.pdf");
  await writeFile(file, "%PDF-test");
  return file;
}

test("401 replays identical JSON, key and correlation ID even when file and options change", async (t) => {
  const file = await localPdf(t);
  const input = { printerId, file, options: { copies: 2 }, idempotencyKey: "before" };
  let n = 0;
  const { client, calls } = await server(t, async (req, res) => {
    if (req.url === "/oauth/token") return reply(res, { ...oauth, access_token: `token-${++n}` });
    if (n === 1) {
      input.options.copies = 10;
      input.idempotencyKey = "after";
      await writeFile(file, "different content");
      return reply(res, { error: "expired" }, 401);
    }
    reply(res, job, 201);
  });
  const result = await client.printJobs.fromFile(input, { requestId: "req-42" });
  assert.equal(result.printJobId, job.print_job_id);
  assert.equal(n, 2);
  assert.equal(calls[1].url, "/api/v1/print-jobs/from-base64");
  assert.deepEqual(calls[1].body, calls[3].body);
  assert.equal(calls[3].json().document_base64, Buffer.from("%PDF-test").toString("base64"));
  assert.equal(calls[3].json().document_filename, "invoice.pdf");
  assert.equal(calls[3].json().copies, 2);
  for (const i of [1, 3]) {
    assert.equal(calls[i].headers["idempotency-key"], "before");
    assert.equal(calls[i].headers["x-request-id"], "req-42");
  }
});

test("multipart upload streams file bytes and reuses the same boundary on 401", async (t) => {
  const file = await localPdf(t);
  let n = 0;
  const { client, calls } = await server(t, (req, res) => {
    if (req.url === "/oauth/token") return reply(res, oauth);
    if (!n++) return reply(res, {}, 401);
    reply(res, document, 201);
  });
  await client.documents.upload({ file });
  assert.equal(calls.length, 4);
  assert.deepEqual(calls[1].body, calls[3].body);
  assert.equal(calls[3].headers["content-length"], String(calls[3].body.length));
  const parts = await new Response(calls[3].body, { headers: calls[3].headers }).formData();
  assert.equal(await parts.get("file").text(), "%PDF-test");
  assert.equal(parts.get("document_format"), "pdf");
  assert.equal(parts.get("document_raw_language"), null);
});

test("one-shot multipart streams are never retried, but the rejected credential is evicted", async (t) => {
  const { client, calls } = await server(t, (req, res) => {
    if (req.url === "/oauth/token") return reply(res, oauth);
    reply(res, {}, 401);
  });
  const file = new Blob(["hello"]).stream();
  await assert.rejects(
    client.documents.upload({ file, filename: "label.tspl", language: "tspl" }),
    { status: 401 },
  );
  assert.equal(calls.length, 2);
  assert.ok(calls[1].body.includes("tspl"));
  await client.accessToken();
  assert.equal(calls.length, 3);
});

test("irreversible requests are not retried on transport loss, redirect, conflict, 429 or 5xx", async (t) => {
  const sensitive = "do-not-log-this";
  const statuses = [0, 307, 409, 422, 429, 503];
  let attempts = 0;
  const { client, apiUrl, calls } = await server(t, (req, res) => {
    if (req.url === "/oauth/token") return reply(res, oauth);
    const status = statuses[attempts++];
    if (!status) return res.destroy();
    reply(
      res,
      {
        error: "bad_request",
        error_code: "partner.idempotency.conflict",
        message: sensitive,
        details: { secret },
      },
      status,
      {
        "X-Request-Id": "trace:1",
        "Retry-After": "120",
        Location: `${apiUrl}/redirect?secret=${sensitive}`,
      },
    );
  });
  for (const [i, status] of statuses.entries()) {
    await assert.rejects(client.printJobs.create(params), (error) => {
      if (!status) assert.ok(error instanceof TransportError);
      else {
        assert.ok(error instanceof ApiError);
        assert.equal(error.status, status);
        assert.equal(error.requestId, "trace:1");
        assert.equal(error.retryAfter, "120");
        assert.equal(error.code, "partner.idempotency.conflict");
      }
      for (const value of [sensitive, secret, oauth.access_token, params.idempotencyKey]) {
        assert.ok(
          ![inspect(error), error.stack, JSON.stringify(error), inspect(client)]
            .join(" ")
            .includes(value),
        );
      }
      return true;
    });
    assert.equal(attempts, i + 1);
  }
  assert.equal(calls.length, 7);
});

test("OAuth redirects never forward the form or credentials to a second host", async (t) => {
  const target = await server(t, (_req, res) => reply(res, oauth));
  const { client } = await server(t, (_req, res) =>
    reply(res, {}, 308, { location: target.apiUrl }),
  );
  await assert.rejects(client.me(), { status: 308 });
  assert.equal(target.calls.length, 0);
});

test("pending API and installer bodies observe cancellation and deadlines after headers", async (t) => {
  const ready = Promise.withResolvers();
  const { client, downloads, calls } = await server(t, (req, res) => {
    if (req.url === "/oauth/token") return reply(res, oauth);
    res.writeHead(200).write("{");
    ready.resolve();
  });
  const controller = new AbortController();
  const pending = client.me({ signal: controller.signal });
  await ready.promise;
  controller.abort(new Error("user secret"));
  await assert.rejects(pending, (error) => {
    assert.ok(!inspect(error).includes("user secret"));
    return code("aborted")(error);
  });
  await assert.rejects(client.printJobs.create(params, { timeoutMs: 100 }), code("timeout"));
  await assert.rejects(downloads.download(installer, sink, { timeoutMs: 100 }), code("timeout"));
  await assert.rejects(client.me({ signal: AbortSignal.abort() }), code("aborted"));
  assert.equal(calls.length, 4);
});

test("malformed and oversized successful responses fail closed without leaking response bytes", async (t) => {
  const responses = [
    "<html>private-data",
    JSON.stringify({ secret: "private-data" }),
    JSON.stringify({ ...me, name: "x".repeat(16 * 1024 * 1024) }),
  ];
  const { client } = await server(t, (req, res) => {
    if (req.url === "/oauth/token") return reply(res, oauth);
    res.writeHead(200, { "x-request-id": "trace-42" }).end(responses.shift());
  });
  for (let i = 0; i < 3; i++)
    await assert.rejects(client.me(), (error) => {
      assert.ok(error instanceof InvalidResponseError);
      assert.equal(error.requestId, "trace-42");
      assert.ok(!inspect(error).includes("private-data"));
      return true;
    });
});

const installer = {
  filename: "a.msi",
  sizeBytes: 4,
  sha256: createHash("sha256").update("data").digest("hex"),
};
function sink() {
  return new Writable({
    write(_chunk, _encoding, done) {
      done();
    },
  });
}
test("installer integrity covers byte count and hash, with no executable content returned on redirect", async (t) => {
  const data = ["DATA", "too many", "few"];
  const { downloads, calls } = await server(t, (_req, res) => {
    if (data.length) res.end(data.shift());
    else reply(res, {}, 302, { location: "https://cdn.invalid" });
  });
  for (let i = 0; i < 3; i++)
    await assert.rejects(downloads.download(installer, sink), InvalidResponseError);
  await assert.rejects(downloads.download(installer, sink), { status: 302 });
  await assert.rejects(
    downloads.download({ ...installer, filename: "../installer" }, sink),
    TypeError,
  );
  assert.equal(calls.length, 4);
});

test("bad inputs and missing files fail locally before token issuance or any write", async (t) => {
  const { client, calls, app } = await server(t, (_req, res) => res.destroy());
  for (const options of [
    { copies: 100 },
    { mediaWidthMm: 58 },
    { offsetXMm: Infinity },
    { duplexMode: "yes" },
    { typo: 1 },
  ]) {
    await assert.rejects(client.printJobs.create({ ...params, options }), TypeError);
  }
  for (const idempotencyKey of ["", "a b", "a".repeat(129), "x\r\nAuthorization: x"]) {
    await assert.rejects(client.printJobs.create({ ...params, idempotencyKey }), TypeError);
  }
  for (const url of ["http://example.test", "https://u:p@example.test", "file:///tmp/test.pdf"]) {
    await assert.rejects(client.printJobs.fromUrl({ printerId, url }), TypeError);
  }
  await assert.rejects(
    client.printJobs.fromBase64({ printerId, base64: "not base64!!" }),
    TypeError,
  );
  await assert.rejects(
    client.documents.upload({ file: Buffer.from("x"), filename: "a\nb.pdf" }),
    TypeError,
  );
  await assert.rejects(
    client.documents.upload({
      file: new Uint8Array(8 * 1024 * 1024 + 1),
      filename: "large",
      language: "cpcl",
    }),
    TypeError,
  );
  await assert.rejects(
    client.printJobs.fromFile({ printerId, file: join(tmpdir(), randomUUID()) }),
    code("file"),
  );
  await assert.rejects(client.printJobs.get("../me"), TypeError);
  await assert.rejects(client.printJobs.list({ limit: 101 }), TypeError);
  await assert.rejects(client.me({ requestId: "bad\nheader" }), TypeError);
  await assert.rejects(
    app.managedAccounts.list({ cursor: randomUUID(), externalCustomerId: "id" }),
    TypeError,
  );
  await assert.rejects(
    app.managedAccounts.create({
      agentOnboarding,
      name: "Store",
      externalCustomerId: "id",
      idempotencyKey: "x".repeat(201),
    }),
    TypeError,
  );
  await assert.rejects(app.usage("2026-13"), TypeError);
  assert.equal(calls.length, 0);
});

test("the operation deadline cancels a stalled source, too", async (t) => {
  const { client } = await server(t, (req, res) => {
    if (req.url === "/oauth/token") reply(res, oauth);
    else res.destroy();
  });
  await client.accessToken();
  let cancelled = false;
  const file = new ReadableStream({
    cancel() {
      cancelled = true;
    },
  });
  await assert.rejects(
    client.documents.upload({ file, filename: "test.pdf" }, { timeoutMs: 100 }),
    code("timeout"),
  );
  assert.equal(cancelled, true);
});

test("a failed download never opens its destination and a failed sink produces a sanitized error", async (t) => {
  let opened = 0;
  let ok = false;
  const { downloads } = await server(t, (req, res) => {
    assert.equal(req.headers.accept, "application/octet-stream");
    if (!ok) return reply(res, { error: "not_found" }, 404);
    res.end("data");
  });
  const open = () => {
    opened++;
    return new Writable({
      write(_chunk, _encoding, done) {
        done(new Error("secret file path"));
      },
    });
  };
  await assert.rejects(downloads.download(installer, open), { status: 404 });
  assert.equal(opened, 0);
  ok = true;
  await assert.rejects(downloads.download(installer, open), (error) => {
    assert.ok(error instanceof TransportError);
    assert.ok(!inspect(error).includes("secret file path"));
    return true;
  });
});

test("a failed managed account write can be repeated explicitly with the original operation and fresh assertion", async (t) => {
  const { app, calls } = await server(t, (_req, res) => res.destroy());
  const data = {
    externalCustomerId: "customer",
    name: "Customer",
    agentOnboarding,
    idempotencyKey: "onboard",
  };
  for (let i = 1; i <= 2; i++) {
    await assert.rejects(app.managedAccounts.create(data), TransportError);
    assert.equal(calls.length, i);
    assert.equal(calls[i - 1].headers["idempotency-key"], "onboard");
  }
  assert.notEqual(calls[0].headers.authorization, calls[1].headers.authorization);
  assert.deepEqual(calls[0].body, calls[1].body);
});
