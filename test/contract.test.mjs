import assert from "node:assert/strict";
import { createHash, randomUUID, verify } from "node:crypto";
import { Writable } from "node:stream";
import test from "node:test";
import { inspect } from "node:util";
import { isReadyToPrint, isTerminal } from "../dist/index.js";
import {
  accountId,
  agentOnboarding,
  appId,
  context,
  contract,
  document,
  documentId,
  fixture,
  installation,
  installationId,
  job,
  keyId,
  me,
  oauth,
  onboardingUrl,
  printerId,
  publicKey,
  relationshipId,
  reply,
  resolve,
  scopes,
  secret,
  server,
} from "./support.mjs";

const operations = new Map();
for (const [path, methods] of Object.entries(contract.paths)) {
  for (const [method, op] of Object.entries(methods)) {
    operations.set(op.operationId, { ...op, path, method: method.toUpperCase() });
  }
}

function assertion(token, aud, seen) {
  const [head, payload, sig] = token.split(".");
  assert.ok(
    verify(
      "RSA-SHA256",
      Buffer.from(`${head}.${payload}`),
      publicKey,
      Buffer.from(sig, "base64url"),
    ),
  );
  assert.deepEqual(JSON.parse(Buffer.from(head, "base64url")), { alg: "RS256", kid: keyId });
  const claims = JSON.parse(Buffer.from(payload, "base64url"));
  assert.equal(claims.iss, appId);
  assert.equal(claims.sub, appId);
  assert.equal(claims.aud, aud);
  assert.ok(Math.abs(claims.iat - Date.now() / 1000) < 10);
  assert.ok(claims.exp > claims.iat && claims.exp <= claims.iat + 300);
  assert.ok(claims.jti && !seen.has(claims.jti));
  seen.add(claims.jti);
}

test("all public operations, parameters, security schemes, media types and lifecycle actions", async (t) => {
  assert.deepEqual(
    contract.components.schemas.IssueInstallationAccessTokenRequest.properties.permissions.items
      .enum,
    scopes,
  );
  const seen = new Set();
  const assertions = new Set();
  const queue = [];
  const { client, app, apiUrl, downloads } = await server(t, async (req, res) => {
    const step = queue.shift();
    assert.ok(step, `unexpected ${req.method} ${req.url}`);
    const {
      id,
      params = {},
      query = {},
      body,
      key,
      response,
      status = 200,
      bearer = oauth.access_token,
    } = step;
    const op = operations.get(id);
    assert.ok(op, id);
    const url = new URL(req.url, apiUrl);
    const path = op.path.replace(/\{(\w+)\}/g, (_, name) => encodeURIComponent(params[name]));
    assert.equal(url.pathname, path);
    assert.equal(req.method, op.method);
    assert.deepEqual(Object.fromEntries(url.searchParams), query);
    for (const name of url.searchParams.keys()) {
      assert.ok(
        op.parameters.some((p) => p.in === "query" && p.name === name),
        `undocumented query parameter ${name}`,
      );
    }
    assert.ok(op.responses[status], `${id} status ${status}`);
    assert.equal(req.headers["idempotency-key"], key);
    if (key)
      assert.ok(op.parameters.some((p) => p.in === "header" && p.name === "Idempotency-Key"));
    for (const parameter of op.parameters) {
      if (!parameter.required) continue;
      assert.ok(
        parameter.in === "header"
          ? req.headers[parameter.name.toLowerCase()]
          : params[parameter.name],
      );
    }
    const auth = req.headers.authorization;
    if (op.security?.[0].developerApplicationAssertion) {
      assert.match(auth, /^Bearer /);
      assertion(
        auth.slice(7),
        contract.servers[0].url + (path.startsWith("/partner-api/") ? "/partner-api/v1" : path),
        assertions,
      );
    } else if (op.security?.[0].BearerAuth) {
      assert.equal(auth, `Bearer ${bearer}`);
    } else assert.equal(auth, undefined);

    if (op.requestBody) {
      const type = req.headers["content-type"].split(";")[0];
      const schema = resolve(op.requestBody.content[type].schema);
      for (const field of schema.required ?? []) assert.ok(Object.hasOwn(body, field), field);
      for (const field in body) assert.ok(Object.hasOwn(schema.properties, field), field);
      if (type === "application/x-www-form-urlencoded") {
        assert.deepEqual(Object.fromEntries(new URLSearchParams(req.body.toString())), body);
      } else if (type === "multipart/form-data") {
        const parts = await new Response(req.body, { headers: req.headers }).formData();
        assert.equal(parts.get("file").name, body.file);
        assert.equal(await parts.get("file").text(), "^XA^XZ");
        assert.equal(parts.get("document_format"), body.document_format);
        assert.equal(parts.get("document_raw_language"), body.document_raw_language);
      } else assert.deepEqual(req.json(), body);
    } else assert.equal(req.body.length, 0);
    seen.add(id);
    if (Buffer.isBuffer(response))
      res.writeHead(status, { "Content-Type": "application/octet-stream" }).end(response);
    else reply(res, response, status);
  });
  const expect = (id, response, details = {}) => queue.push({ id, response, ...details });
  expect("issueOAuthToken", oauth, {
    body: {
      grant_type: "client_credentials",
      client_id: me.client_app_id,
      client_secret: secret,
      scope: scopes.join(" "),
    },
  });
  expect("getApiClientContext", me);
  assert.equal((await client.me()).authorizationMode, "client_credentials");
  const agent = fixture("Agent");
  const cursor = "a?b/c +=&";
  const list = { limit: 25, cursor };
  const page = { query: { limit: "25", cursor } };
  expect("listAgents", { agents: [agent], next_cursor: cursor });
  const agents = await client.agents.list();
  assert.equal(agents.items[0].agentId, agent.agent_id);
  assert.equal(agents.nextCursor, cursor);
  expect(
    "listPrinters",
    { printers: [fixture("Printer", { printer_id: printerId })], next_cursor: null },
    page,
  );
  const printer = (await client.printers.list(list)).items[0];
  assert.equal(printer.printerId, printerId);
  assert.equal(printer.endpoint.configurationIssue, null);
  assert.equal(printer.capabilities.languageProfiles[0].language, "zpl");
  assert.equal(printer.statusEvidence.source, "unknown");

  expect(
    "uploadDocument",
    { ...document, document_format: "raw", document_raw_language: "zpl" },
    {
      status: 201,
      body: { file: "test.zpl", document_format: "raw", document_raw_language: "zpl" },
    },
  );
  const doc = await client.documents.upload({
    file: Buffer.from("^XA^XZ"),
    filename: "test.zpl",
    language: "zpl",
  });
  assert.equal(doc.documentRawLanguage, "zpl");
  const options = {
    copies: 2,
    intent: "shipping_label",
    colorMode: "monochrome",
    duplexMode: "simplex",
    mediaWidthMm: 58,
    mediaHeightMm: 40,
    dpi: 203,
    orientation: "landscape",
    scaleMode: "fit",
    offsetXMm: -1.5,
    offsetYMm: 2,
    marginTopMm: 1,
    marginRightMm: 2,
    marginBottomMm: 3,
    marginLeftMm: 4,
  };
  const wire = {
    printer_id: printerId,
    copies: 2,
    intent: "shipping_label",
    color_mode: "monochrome",
    duplex_mode: "simplex",
    media_width_mm: 58,
    media_height_mm: 40,
    dpi: 203,
    orientation: "landscape",
    scale_mode: "fit",
    offset_x_mm: -1.5,
    offset_y_mm: 2,
    margin_top_mm: 1,
    margin_right_mm: 2,
    margin_bottom_mm: 3,
    margin_left_mm: 4,
  };
  expect(
    "createPrintJob",
    { ...job, ...wire },
    { status: 201, key: "job", body: { ...wire, document_id: documentId } },
  );
  const created = await client.printJobs.create({
    printerId,
    documentId: doc.documentId,
    options,
    idempotencyKey: "job",
  });
  assert.equal(created.offsetXMm, -1.5);
  expect("createPrintJobFromBase64", job, {
    status: 201,
    key: "inline",
    body: {
      ...wire,
      document_format: "raw",
      document_raw_language: "escpos",
      document_base64: "AQI=",
      document_filename: "receipt.bin",
    },
  });
  await client.printJobs.fromBase64({
    printerId,
    options,
    idempotencyKey: "inline",
    filename: "receipt.bin",
    language: "escpos",
    base64: "AQI=",
  });
  const url = "https://shop.example/file?sig=private";
  expect("createPrintJobFromUrl", job, {
    status: 201,
    key: "remote",
    body: { ...wire, document_format: "pdf", document_url: url },
  });
  await client.printJobs.fromUrl({ printerId, options, idempotencyKey: "remote", url });
  expect("listPrintJobs", { print_jobs: [job], next_cursor: cursor }, page);
  assert.equal((await client.printJobs.list(list)).items[0].printJobId, created.printJobId);
  for (const status of contract.components.schemas.PrintJob.properties.status.enum) {
    expect("getPrintJob", { ...job, status }, { params: { printJobId: created.printJobId } });
    assert.equal(
      isTerminal((await client.printJobs.get(created.printJobId)).status),
      ["printed", "failed", "cancelled"].includes(status),
    );
  }

  const accounts = app.managedAccounts;
  const enrollmentId = randomUUID();
  const agentId = randomUUID();
  const params = { relationshipId };
  const account = fixture("PartnerManagedAccount", {
    relationship_id: relationshipId,
    cloudprint_account_id: accountId,
    installation_id: installationId,
    agent_enrollment_id: enrollmentId,
    status: "active",
    external_customer_id: "tenant+42",
  });
  const view = { ...account, health: fixture("PartnerManagedAccountHealth") };
  const onboarding = { return_uri: agentOnboarding.returnUri, state: agentOnboarding.state };
  const input = {
    name: "Shop",
    externalCustomerId: "tenant+42",
    permissions: scopes,
    agentOnboarding,
    idempotencyKey: "provision",
  };
  for (const status of [201, 200]) {
    expect(
      "createPartnerManagedAccount",
      { ...account, agent_onboarding_url: onboardingUrl },
      {
        status,
        key: "provision",
        body: {
          name: "Shop",
          external_customer_id: "tenant+42",
          permissions: scopes,
          agent_onboarding: onboarding,
        },
      },
    );
    const provisioned = await accounts.create(input);
    assert.equal(provisioned.agentOnboardingUrl, onboardingUrl);
    assert.ok(!JSON.stringify(provisioned).includes("private-link"));
  }
  expect(
    "listPartnerManagedAccounts",
    { data: [view], next_cursor: null },
    { query: { external_customer_id: "tenant+42" } },
  );
  assert.equal(
    (await accounts.list({ externalCustomerId: "tenant+42" })).items[0].relationshipId,
    relationshipId,
  );
  expect("getPartnerManagedAccount", view, { params });
  const current = await accounts.get(relationshipId);
  assert.ok(isReadyToPrint(current));
  assert.ok(!isReadyToPrint({ ...current, health: { ...current.health, onlinePrinterCount: 0 } }));

  const invites = accounts.invitations(relationshipId);
  expect(
    "createPartnerAgentEnrollment",
    fixture("PartnerIssuedAgentEnrollment", {
      agent_enrollment_id: enrollmentId,
      agent_onboarding_url: onboardingUrl,
    }),
    {
      status: 201,
      key: "replace",
      params,
      body: { agent_onboarding: onboarding, name: "Desk", replaces_enrollment_id: enrollmentId },
    },
  );
  const link = await invites.create({
    idempotencyKey: "replace",
    name: "Desk",
    agentOnboarding,
    replacesEnrollmentId: enrollmentId,
  });
  assert.equal(link.agentOnboardingUrl, onboardingUrl);
  assert.ok(!inspect(link).includes("private-link"));
  const enrollment = fixture("PartnerAgentEnrollment", {
    agent_enrollment_id: enrollmentId,
    status: "claimed",
    agent_id: agentId,
  });
  expect(
    "listPartnerAgentEnrollments",
    { data: [enrollment], next_cursor: null },
    { params, ...page },
  );
  assert.equal((await invites.list(list)).items[0].status, "claimed");
  expect("getPartnerAgentEnrollment", enrollment, { params: { relationshipId, enrollmentId } });
  assert.equal((await invites.get(enrollmentId)).agentId, agentId);
  expect("revokePartnerAgentEnrollment", undefined, {
    params: { relationshipId, enrollmentId },
    status: 204,
  });
  await invites.revoke(enrollmentId);
  const managed = accounts.agents(relationshipId);
  expect(
    "listPartnerManagedAgents",
    { data: [fixture("PartnerManagedAgent", { agent_id: agentId })], next_cursor: null },
    { params, ...page },
  );
  assert.equal((await managed.list(list)).items[0].agentId, agentId);
  expect("revokePartnerManagedAgent", undefined, {
    params: { relationshipId, agentId },
    status: 204,
  });
  await managed.revoke(agentId);
  expect("getPartnerUsage", fixture("PartnerUsage", { period: "2026-10" }), {
    query: { period: "2026-10" },
  });
  assert.equal((await app.usage("2026-10")).period, "2026-10");

  expect("issueInstallationAccessToken", installation, {
    params: { installationId },
    body: { permissions: scopes },
  });
  const installed = app.installation(current.installationId, {
    expectedAccountId: current.cloudprintAccountId,
    permissions: scopes,
  });
  expect("getApiClientContext", context, { bearer: installation.access_token });
  assert.equal((await installed.me()).installationId, installationId);
  const actions = operations
    .get("changePartnerManagedAccountState")
    .parameters.find((p) => p.name === "action").schema.enum;
  assert.deepEqual(actions, ["suspend", "resume", "close"]);
  for (const action of actions) {
    expect("changePartnerManagedAccountState", account, { params: { relationshipId, action } });
    assert.equal((await accounts[action](relationshipId)).relationshipId, relationshipId);
  }

  const bytes = Buffer.from("mock installer");
  const filename = "CloudPrint Linux.deb";
  const installer = fixture("PublicAgentInstaller", {
    filename,
    download_url: "https://other.invalid/private",
    size_bytes: bytes.length,
    sha256: createHash("sha256").update(bytes).digest("hex"),
  });
  expect(
    "listPublicAgentReleases",
    fixture("PublicAgentReleaseCatalog", {
      releases: [fixture("PublicAgentRelease", { installers: [installer] })],
    }),
  );
  const release = (await downloads.releases()).releases[0];
  expect("downloadPublicAgentInstaller", bytes, { params: { filename } });
  const chunks = [];
  await downloads.download(
    release.installers[0],
    () =>
      new Writable({
        write(chunk, _encoding, done) {
          chunks.push(chunk);
          done();
        },
      }),
  );
  assert.deepEqual(Buffer.concat(chunks), bytes);
  assert.deepEqual(queue, []);
  assert.deepEqual(seen, new Set(operations.keys()));
  assert.equal(seen.size, 24);
});
