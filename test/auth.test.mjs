import assert from "node:assert/strict";
import { generateKeyPairSync, randomUUID } from "node:crypto";
import test from "node:test";
import { setTimeout as delay } from "node:timers/promises";
import { inspect } from "node:util";
import {
  ApiError,
  CloudPrint,
  generateState,
  InvalidResponseError,
  parseInstallationCallback,
  parseOnboardingCallback,
} from "../dist/index.js";
import {
  accountId,
  agentOnboarding,
  appId,
  code,
  context,
  installation,
  installationId,
  keyId,
  me,
  oauth,
  privateKey,
  reply,
  scopes,
  secret,
  server,
} from "./support.mjs";

const appOptions = { clientId: appId, keyId, privateKey };
const application = CloudPrint.application({ ...appOptions, apiUrl: "http://127.0.0.1:1" });

test("consent preserves exact redirect URI, permissions and state through approval, upgrade and cancellation", () => {
  const state = generateState();
  assert.notEqual(state, generateState());
  const redirectUri = "https://shop.example/cb?tenant=%2F&locale=en";
  const url = new URL(application.authorizationUrl({ state, redirectUri, permissions: scopes }));
  assert.equal(url.origin, "https://my.cloudprint.me");
  assert.equal(url.pathname, "/app/installations/new");
  assert.deepEqual(Object.fromEntries(url.searchParams), {
    client_id: appId,
    redirect_uri: redirectUri,
    state,
    permissions: scopes.join(" "),
  });
  for (const action of ["installed", "permissions_updated"]) {
    const params = new URLSearchParams({
      state,
      setup_action: action,
      installation_id: installationId,
    });
    assert.deepEqual(parseInstallationCallback(params, state), { action, installationId });
  }
  assert.deepEqual(
    parseInstallationCallback(new URLSearchParams({ state, setup_action: "cancelled" }), state),
    { action: "cancelled" },
  );
  for (const host of ["localhost", "127.0.0.1", "[::1]"]) {
    assert.ok(
      application.authorizationUrl({
        state,
        redirectUri: `http://${host}:8080/cb`,
        permissions: scopes,
      }),
    );
  }
});

test("onboarding callbacks require the right state, unique fields, UUID and unambiguous result", () => {
  const state = "é+&";
  const agentId = randomUUID();
  const ready = new URLSearchParams({ state, result: "ready", agent_id: agentId });
  assert.deepEqual(parseOnboardingCallback(ready, state), { result: "ready", agentId });
  assert.deepEqual(
    parseOnboardingCallback(new URLSearchParams({ state, result: "expired" }), state),
    { result: "expired" },
  );
  for (const invalid of [
    "result=ready",
    "result=unknown",
    "result=expired&agent_id=",
    "result=ready&agent_id=no",
    "result=ready&result=expired",
    "result=expired&state=x",
  ]) {
    assert.throws(
      () => parseOnboardingCallback(new URLSearchParams(`state=ok&${invalid}`), "ok"),
      TypeError,
    );
  }
  assert.throws(() => parseOnboardingCallback(ready, "é+#"), TypeError);
  for (const invalid of [
    "state=x&setup_action=installed",
    "state=x&state=y&setup_action=cancelled",
    "state=x&setup_action=cancelled&installation_id=a",
    "state=x&setup_action=other",
    "state=y&setup_action=cancelled",
    "setup_action=installed",
  ]) {
    assert.throws(() => parseInstallationCallback(new URLSearchParams(invalid), "x"), TypeError);
  }
});

test("rejects unsafe configuration, permission escalation by empty input and reserved callbacks locally", async () => {
  for (const apiUrl of [
    "http://cloudprint.me",
    "http://127.1",
    "http://localhost.example",
    "https://secret@host.test",
    "https://ok.test/path",
    "https://ok.test?foo",
    "https://ok.test#token",
    "https://ok.test\\@other.test",
  ]) {
    assert.throws(() => CloudPrint.application({ ...appOptions, apiUrl }), TypeError);
  }
  for (const key of [
    "private-material",
    generateKeyPairSync("ec", { namedCurve: "P-256" }).privateKey,
  ]) {
    assert.throws(() => CloudPrint.application({ ...appOptions, privateKey: key }), /private key/);
  }
  for (const permissions of [[], ["admin"], ["agents:read", "agents:read"]]) {
    assert.throws(() => application.installation(installationId, { permissions }), TypeError);
    assert.throws(
      () => CloudPrint.account({ clientId: "id", clientSecret: secret, scopes: permissions }),
      TypeError,
    );
  }
  for (const redirectUri of [
    "http://example.test",
    "https://a.example/cb?state=x",
    "https://a.example/cb#",
    "https://a.example/?installation_id=x",
    "https://a.example/*",
  ]) {
    assert.throws(
      () => application.authorizationUrl({ redirectUri, state: "ok", permissions: scopes }),
      TypeError,
    );
  }
  const invites = application.managedAccounts.invitations(randomUUID());
  for (const invalid of [
    { state: "å".repeat(257) },
    { state: "bad\n" },
    { returnUri: "https://a.example?result=x" },
    { returnUri: "https://a.example?%73tate[]=x" },
    { returnUri: "https://a.example?agent.id=x" },
  ]) {
    await assert.rejects(
      invites.create({
        idempotencyKey: "key",
        agentOnboarding: { ...agentOnboarding, ...invalid },
      }),
      TypeError,
    );
  }
});

test("authentication is shared by concurrent calls, a late 401 cannot discard the replacement", async (t) => {
  let issued = 0;
  let held;
  const { client, calls } = await server(t, (req, res) => {
    if (req.url === "/oauth/token")
      return reply(res, { ...oauth, access_token: `generation-${++issued}` });
    if (req.headers.authorization === "Bearer generation-1") {
      if (!held) {
        held = res;
        return;
      }
      return reply(res, { error: "expired" }, 401);
    }
    reply(res, me);
    if (!held.writableEnded) reply(held, { error: "expired" }, 401);
  });
  const result = await Promise.all([client.me(), client.me()]);
  assert.equal(result[0].accountId, accountId);
  assert.equal(issued, 2);
  assert.equal(calls.filter((r) => r.headers.authorization === "Bearer generation-2").length, 2);
  await client.me();
  assert.equal(issued, 2);
});

test("one impatient caller does not cancel token issuance for others", async (t) => {
  const started = Promise.withResolvers();
  const complete = Promise.withResolvers();
  const { client, calls } = await server(t, async (_req, res) => {
    started.resolve();
    await complete.promise;
    reply(res, oauth);
  });
  const controller = new AbortController();
  const aborted = client.accessToken({ signal: controller.signal });
  const healthy = client.accessToken();
  await started.promise;
  controller.abort(new Error("secret reason"));
  await assert.rejects(aborted, code("aborted"));
  complete.resolve();
  const token = await healthy;
  assert.equal(token.accessToken, oauth.access_token);
  assert.equal(calls.length, 1);
  assert.ok(!inspect(token).includes(oauth.access_token));
  assert.ok(!JSON.stringify(token).includes(oauth.access_token));
  assert.ok(Object.isFrozen(token));
});

test("last cancelled waiter releases the flight and subsequent requests can authenticate", async (t) => {
  let n = 0;
  const { client } = await server(t, (_req, res) => {
    if (++n === 1) res.write("{");
    else reply(res, oauth);
  });
  await assert.rejects(client.accessToken({ timeoutMs: 100 }), code("timeout"));
  assert.equal((await client.accessToken()).scope, oauth.scope);
});

test("expiry, invalid token responses and failed authorization are never cached indefinitely", async (t) => {
  let n = 0;
  const { client } = await server(t, (_req, res) => {
    n++;
    if (n === 1) return reply(res, { error: "invalid_client", error_description: secret }, 401);
    if (n === 2) return reply(res, { ...oauth, scope: "agents:read" });
    if (n === 3) return reply(res, { ...oauth, expires_in: 0 });
    reply(res, { ...oauth, access_token: `token-${n}`, expires_in: 1 });
  });
  await assert.rejects(client.accessToken(), {
    name: "ApiError",
    code: "invalid_client",
    status: 401,
  });
  await assert.rejects(client.accessToken(), InvalidResponseError);
  await assert.rejects(client.accessToken(), InvalidResponseError);
  assert.equal((await client.accessToken()).accessToken, "token-4");
  await delay(1050);
  assert.equal((await client.accessToken()).accessToken, "token-5");
});

test("installation, permissions and expected account are checked before any resource request", async (t) => {
  const other = randomUUID();
  const responses = [
    { ...installation, account_id: other },
    { ...installation, installation_id: other },
    installation,
  ];
  const { app, calls } = await server(t, (req, res) => {
    const bad = responses.shift();
    if (bad) return reply(res, bad);
    if (req.url.startsWith("/developer-api/")) {
      const id = req.url.split("/")[4];
      const permissions = req.json().permissions ?? scopes;
      return reply(res, {
        ...installation,
        installation_id: id,
        permissions,
        access_token: `t-${id}-${permissions.length}`,
      });
    }
    reply(res, context);
  });
  const granted = ["agents:read"];
  const narrow = app.installation(installationId, {
    permissions: granted,
    expectedAccountId: accountId,
  });
  granted.push("documents:write");
  for (let i = 0; i < 3; i++) await assert.rejects(narrow.me(), InvalidResponseError);
  assert.ok(calls.every((call) => call.url.startsWith("/developer-api/")));
  const full = app.installation(installationId);
  const second = app.installation(other);
  const [a, b, c, d] = await Promise.all([
    narrow.accessToken(),
    full.accessToken(),
    second.accessToken(),
    narrow.accessToken(),
  ]);
  assert.equal(a.accessToken, d.accessToken);
  assert.notEqual(a.accessToken, b.accessToken);
  assert.notEqual(b.accessToken, c.accessToken);
  assert.deepEqual(a.permissions, ["agents:read"]);
  assert.deepEqual(calls[4].json(), {});
  assert.equal(calls.length, 6);
});

test("an installation 401 signs once more, partner denials never replay", async (t) => {
  let issues = 0;
  const { app, calls } = await server(t, (req, res) => {
    if (req.url.startsWith("/developer-api/"))
      return reply(res, { ...installation, access_token: `token-${++issues}` });
    reply(res, { error_code: "access_denied" }, 401);
  });
  await assert.rejects(app.installation(installationId).me(), ApiError);
  assert.equal(issues, 2);
  assert.notEqual(calls[0].headers.authorization, calls[2].headers.authorization);
  await assert.rejects(app.managedAccounts.suspend(randomUUID()), ApiError);
  assert.equal(calls.length, 5);
});
