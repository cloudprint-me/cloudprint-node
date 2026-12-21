import assert from "node:assert/strict";
import { randomUUID, sign, verify } from "node:crypto";
import test from "node:test";
import { inspect } from "node:util";
import {
  ApiError,
  CloudPrint,
  CloudPrintError,
  InvalidResponseError,
  TransportError,
} from "../dist/index.js";
import {
  accountId,
  appId,
  context,
  fixture,
  installation,
  installationId,
  keyId,
  me,
  privateKey,
  publicKey,
  scopes,
} from "./support.mjs";

const appOptions = { clientId: appId, keyId };
const tokenPath = `/developer-api/v1/app-installations/${installationId}/access-tokens`;
const canonical = "https://public-api.cloudprint.me";
const gateway = "https://gateway.example.test:8443";
const receiver = "https://audience.example.test:9443";

for (const { apiUrl, audienceOrigin } of [
  {},
  { apiUrl: canonical },
  { apiUrl: gateway },
  { apiUrl: "https://proxy.example.test/" },
  { apiUrl: gateway, audienceOrigin: `${receiver}/` },
  { audienceOrigin: receiver },
]) {
  const route = new URL(apiUrl ?? canonical).origin;
  const audience = audienceOrigin ? receiver : canonical;
  test(`route via ${apiUrl ?? "default API"} and sign for ${audience}`, async () => {
    const calls = [];
    const accountUrl = "https://accounts.example.test";
    const app = CloudPrint.application({
      ...appOptions,
      privateKey,
      apiUrl,
      accountUrl,
      audienceOrigin,
      fetch: async (url, init) => {
        calls.push({ url, token: init.headers.Authorization.slice(7), redirect: init.redirect });
        return Response.json(
          url.endsWith(tokenPath) ? installation : { data: [], next_cursor: null },
        );
      },
    });
    const consent = app.authorizationUrl({
      redirectUri: "https://shop.example.test/callback",
      state: "single-use",
      permissions: scopes,
    });
    assert.equal(new URL(consent).origin, accountUrl);
    await app.managedAccounts.list();
    await app.installation(installationId).accessToken();
    const targets = calls.map(({ url, token, redirect }) => {
      const [header, payload, signature] = token.split(".");
      assert.ok(
        verify(
          "RSA-SHA256",
          Buffer.from(`${header}.${payload}`),
          publicKey,
          Buffer.from(signature, "base64url"),
        ),
      );
      return [url, JSON.parse(Buffer.from(payload, "base64url")).aud, redirect];
    });
    assert.deepEqual(targets, [
      [`${route}/partner-api/v1/accounts`, `${audience}/partner-api/v1`, "manual"],
      [route + tokenPath, audience + tokenPath, "manual"],
    ]);
  });
}

test("audienceOrigin requires a bare HTTPS origin even for local servers", () => {
  for (const audienceOrigin of [
    null,
    "",
    "audience.example.test",
    "http://audience.example.test",
    "http://127.0.0.1:8080",
    "https://user:secret@audience.example.test",
    "https://@audience.example.test",
    `${receiver}/partner-api/v1`,
    `${receiver}/x/..`,
    `${receiver}/?q=1`,
    `${receiver}?`,
    `${receiver}#fragment`,
    `${receiver}#`,
  ]) {
    assert.throws(
      () => CloudPrint.application({ ...appOptions, privateKey, audienceOrigin }),
      TypeError,
    );
  }
});

test("clients sharing a gateway and installation keep token exchanges and caches separate by audience", async () => {
  const exchanges = [];
  const options = {
    ...appOptions,
    privateKey,
    apiUrl: gateway,
    fetch: async (_url, init) => {
      const payload = init.headers.Authorization.split(".")[1];
      const { aud } = JSON.parse(Buffer.from(payload, "base64url"));
      exchanges.push(aud);
      return Response.json({
        ...installation,
        access_token: aud === receiver + tokenPath ? "independent" : "default",
      });
    },
  };
  const first = CloudPrint.application(options).installation(installationId);
  const second = CloudPrint.application({ ...options, audienceOrigin: receiver }).installation(
    installationId,
  );
  const [a, b] = await Promise.all([first.accessToken(), second.accessToken()]);
  assert.equal(a.accessToken, "default");
  assert.equal(b.accessToken, "independent");
  assert.equal(await first.accessToken(), a);
  assert.equal(await second.accessToken(), b);
  assert.deepEqual(exchanges.sort(), [canonical + tokenPath, receiver + tokenPath].sort());
});

test("only account_id can bind an installation token to an account", async () => {
  const { account_id, ...withoutAccount } = installation;
  const responses = [
    { ...withoutAccount, accountId: account_id },
    { ...installation, account_id: randomUUID(), accountId },
    { ...installation, accountId: randomUUID() },
  ];
  const app = CloudPrint.application({
    ...appOptions,
    privateKey,
    fetch: async () => Response.json(responses.shift()),
  });
  const client = app.installation(installationId, { expectedAccountId: accountId });
  await assert.rejects(client.accessToken(), InvalidResponseError);
  await assert.rejects(client.accessToken(), InvalidResponseError);
  assert.equal((await client.accessToken()).accountId, accountId);
});

test("usage rejects an invalid month or totals for another requested period", async () => {
  const periods = ["2026-13", "2026-03", "2026-02"];
  const app = CloudPrint.application({
    ...appOptions,
    privateKey,
    fetch: async () => Response.json(fixture("PartnerUsage", { period: periods.shift() })),
  });
  await assert.rejects(app.usage(), InvalidResponseError);
  await assert.rejects(app.usage("2026-02"), InvalidResponseError);
  assert.equal((await app.usage("2026-02")).period, "2026-02");
});

test("remote RS256 signing receives only the signing input and a cancellation signal", async () => {
  const inputs = [];
  const assertions = [];
  const app = CloudPrint.application({
    ...appOptions,
    apiUrl: gateway,
    signer: async (input, signal) => {
      inputs.push({ input: Buffer.from(input), signal });
      return sign("RSA-SHA256", input, privateKey);
    },
    fetch: async (url, init) => {
      assertions.push({ url, token: init.headers.Authorization.slice(7) });
      return Response.json(
        url.endsWith(tokenPath) ? installation : fixture("PartnerUsage", { period: "2026-02" }),
      );
    },
  });
  const installed = app.installation(installationId, {
    expectedAccountId: accountId,
    permissions: scopes,
  });
  await Promise.all([installed.accessToken(), installed.accessToken()]);
  await app.usage();
  await app.usage();
  assert.equal(inputs.length, 3);
  const ids = new Set();
  for (const [i, { url, token }] of assertions.entries()) {
    assert.equal(url, gateway + (i === 0 ? tokenPath : "/partner-api/v1/usage"));
    const [header, payload, signature] = token.split(".");
    const { input, signal } = inputs[i];
    assert.ok(signal instanceof AbortSignal);
    assert.equal(input.toString(), `${header}.${payload}`);
    assert.ok(verify("RSA-SHA256", input, publicKey, Buffer.from(signature, "base64url")));
    assert.deepEqual(JSON.parse(Buffer.from(header, "base64url")), { alg: "RS256", kid: keyId });
    const { iss, sub, jti, iat, exp, aud } = JSON.parse(Buffer.from(payload, "base64url"));
    assert.equal(aud, canonical + (i === 0 ? tokenPath : "/partner-api/v1"));
    assert.equal(iss, appId);
    assert.equal(sub, appId);
    assert.equal(exp - iat, 120);
    ids.add(jti);
  }
  assert.equal(ids.size, 3);
});

test("signer failures, invalid signatures and cancellation never reach the network or expose KMS details", async () => {
  for (const options of [{}, { privateKey, signer: () => {} }, { signer: 42 }])
    assert.throws(() => CloudPrint.application({ ...appOptions, ...options }), TypeError);
  const marker = "kms-internal-trace";
  let calls = 0;
  const fetch = async () => {
    calls++;
    throw Error(marker);
  };
  for (const signer of [
    () => {
      throw new TypeError(marker);
    },
    async () => {
      throw new ApiError(401, marker);
    },
    async () => Buffer.alloc(32),
    async () => marker,
  ]) {
    const app = CloudPrint.application({ ...appOptions, signer, fetch });
    await assert.rejects(
      app.usage(),
      (error) =>
        error instanceof CloudPrintError &&
        !(error instanceof ApiError) &&
        !inspect(error).includes(marker),
    );
  }
  const signals = [];
  const app = CloudPrint.application({
    ...appOptions,
    fetch,
    signer: (_input, signal) => {
      signals.push(signal);
      return new Promise(() => {});
    },
  });
  await assert.rejects(app.installation(installationId).accessToken({ timeoutMs: 30 }), {
    code: "timeout",
  });
  const controller = new AbortController();
  const result = app.usage(undefined, { signal: controller.signal });
  controller.abort(new Error(marker));
  await assert.rejects(result, { code: "aborted" });
  assert.ok(signals.length === 2 && signals.every((s) => s.aborted));
  assert.equal(calls, 0);
});

test("bearer clients are isolated, do not invent expiry and never refresh or replay a denied job", async () => {
  for (const accessToken of ["", "ABC\nheader", "Bearer xyz", "a b", null, 123])
    assert.throws(() => CloudPrint.bearer({ accessToken }), TypeError);
  const sent = [];
  const fetch = async (url, init) => {
    sent.push([url, init.headers.Authorization]);
    if (url.endsWith("/me"))
      return Response.json(init.headers.Authorization === "Bearer first-secret" ? me : context);
    return Response.json(
      { error_code: "expired" },
      { status: 401, headers: { "X-Request-Id": "trace-id" } },
    );
  };
  const first = CloudPrint.bearer({ accessToken: "first-secret", fetch });
  const second = CloudPrint.bearer({ accessToken: "second-secret", fetch });
  assert.equal("accessToken" in first, false);
  assert.ok(!inspect(first).includes("first-secret"));
  const [a, b] = await Promise.all([first.me(), second.me()]);
  assert.equal(a.clientAppId, me.client_app_id);
  assert.equal(b.installationId, installationId);
  await assert.rejects(
    second.printJobs.create({
      printerId: randomUUID(),
      documentId: randomUUID(),
      idempotencyKey: "once",
    }),
    { status: 401, code: "expired", requestId: "trace-id" },
  );
  assert.deepEqual(sent, [
    [`${canonical}/api/v1/me`, "Bearer first-secret"],
    [`${canonical}/api/v1/me`, "Bearer second-secret"],
    [`${canonical}/api/v1/print-jobs`, "Bearer second-secret"],
  ]);
});

test("iteration is lazy, tolerates empty pages, preserves options and never reads ahead", async () => {
  const agent = fixture("Agent");
  const calls = [];
  const client = CloudPrint.bearer({
    accessToken: "one",
    fetch: async (url, init) => {
      calls.push([url, init.headers["X-Request-Id"]]);
      return Response.json(
        calls.length === 1
          ? { agents: [], next_cursor: "opaque/+" }
          : { agents: [agent], next_cursor: "third" },
      );
    },
  });
  const params = { limit: 1, cursor: "start" };
  const items = client.agents.iterate(params, { requestId: "trace" });
  params.limit = 77;
  assert.equal(calls.length, 0);
  for await (const item of items) {
    assert.equal(item.agentId, agent.agent_id);
    break;
  }
  assert.deepEqual(calls, [
    [`${canonical}/api/v1/agents?limit=1&cursor=start`, "trace"],
    [`${canonical}/api/v1/agents?limit=1&cursor=opaque%2F%2B`, "trace"],
  ]);
});

test("iteration rejects cycles and stops on abort even with buffered items", async () => {
  let count = 0;
  const job = fixture("PrintJob");
  const client = CloudPrint.bearer({
    accessToken: "one",
    fetch: async () => {
      count++;
      return Response.json({
        print_jobs: [job, job],
        next_cursor: count % 2 === 1 ? "next" : "start",
      });
    },
  });
  await assert.rejects(
    Array.fromAsync(client.printJobs.iterate({ cursor: "start" })),
    CloudPrintError,
  );
  assert.equal(count, 2);
  const ctl = new AbortController();
  const iter = client.printJobs.iterate({}, { signal: ctl.signal, requestId: "trace" });
  assert.equal((await iter.next()).value.printJobId, job.print_job_id);
  ctl.abort("sensitive reason");
  await assert.rejects(iter.next(), { code: "aborted", requestId: "trace" });
  assert.equal(count, 3);
});

test("managed account pages, invitations and agents keep their relationship and customer filters", async () => {
  const view = fixture("PartnerManagedAccountView", { external_customer_id: "tenant" });
  const enrollment = fixture("PartnerAgentEnrollment");
  const agent = fixture("PartnerManagedAgent");
  const calls = [];
  const accountUrl = `${canonical}/partner-api/v1/accounts`;
  const accounts = CloudPrint.application({
    ...appOptions,
    privateKey,
    fetch: async (url) => {
      calls.push(url);
      const item = url.endsWith("/agents")
        ? agent
        : url.endsWith("agent-enrollments")
          ? enrollment
          : view;
      return Response.json({ data: [item], next_cursor: null });
    },
  }).managedAccounts;
  const [account] = await Array.fromAsync(accounts.iterate({ externalCustomerId: "tenant" }));
  assert.equal(account.relationshipId, view.relationship_id);
  const [invite] = await Array.fromAsync(accounts.invitations(account.relationshipId).iterate());
  const [managed] = await Array.fromAsync(accounts.agents(account.relationshipId).iterate());
  assert.equal(invite.agentEnrollmentId, enrollment.agent_enrollment_id);
  assert.equal(managed.agentId, agent.agent_id);
  assert.deepEqual(calls, [
    `${accountUrl}?external_customer_id=tenant`,
    `${accountUrl}/${account.relationshipId}/agent-enrollments`,
    `${accountUrl}/${account.relationshipId}/agents`,
  ]);
});

test("bearer printer traversal validates every page and does not skip malformed responses", async () => {
  const printer = fixture("Printer");
  const data = [{ printers: [printer], next_cursor: "later" }, { printers: [] }];
  const client = CloudPrint.bearer({
    accessToken: "one",
    fetch: async () => Response.json(data.shift()),
  });
  const iter = client.printers.iterate();
  assert.equal((await iter.next()).value.printerId, printer.printer_id);
  await assert.rejects(iter.next(), InvalidResponseError);
});

test("an injected fetch cannot turn transport exceptions into a retryable 401", async () => {
  let count = 0;
  const client = CloudPrint.bearer({
    accessToken: "one",
    fetch: async () => {
      count++;
      throw new ApiError(401, "sensitive-token");
    },
  });
  await assert.rejects(
    client.me(),
    (e) =>
      e instanceof TransportError &&
      e.code === "network" &&
      !inspect(e).includes("sensitive-token"),
  );
  assert.equal(count, 1);
});
