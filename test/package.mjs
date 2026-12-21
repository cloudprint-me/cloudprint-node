import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import {
  globSync,
  copyFileSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { createRequire } from "node:module";
import { basename, dirname, join, resolve } from "node:path";
import { mock } from "node:test";
import { pathToFileURL } from "node:url";
import { fixture, job, oauth, printerId } from "./support.mjs";

const { devDependencies, version } = JSON.parse(readFileSync("package.json"));
const cwd = mkdtempSync(join(tmpdir(), "cloudprint-consumer-"));
function run(cmd, args) {
  execFileSync(cmd, args, { cwd, stdio: "inherit" });
}
try {
  const archive = resolve(process.argv[2]);
  assert.equal(basename(archive), `cloudprint-sdk-${version}.tgz`);
  const entries = execFileSync("tar", ["-tzf", archive], { encoding: "utf8" }).trim().split("\n");
  assert.ok(entries.includes("package/LICENSE"));
  for (const name of entries)
    assert.match(name, /^package\/(LICENSE|README\.md|package\.json|dist\/[\w-]+\.(js|d\.ts))$/);
  writeFileSync(
    join(cwd, "package.json"),
    JSON.stringify({ name: "consumer", private: true, type: "module" }),
  );
  copyFileSync("test/types.ts", join(cwd, "types.ts"));
  run("npm", [
    "install",
    "--no-audit",
    "--no-fund",
    "--ignore-scripts",
    archive,
    `@types/node@${devDependencies["@types/node"]}`,
  ]);
  run(resolve("node_modules/.bin/tsc"), [
    "--ignoreConfig",
    "--strict",
    "--target",
    "es2023",
    "--module",
    "nodenext",
    "--types",
    "node",
    "types.ts",
  ]);
  run(process.execPath, ["types.js"]);

  const examples = globSync("examples/*.mjs");
  const guideExamples = globSync("guides/examples/*/*.mjs");
  assert.ok(guideExamples.length, "Expected runnable migration and label examples");
  const installed = join(cwd, "node_modules/@cloudprint/sdk");
  const metadata = JSON.parse(readFileSync(join(installed, "package.json"), "utf8"));
  assert.equal(metadata.name, "@cloudprint/sdk");
  assert.equal(metadata.version, version);
  const readme = readFileSync(join(installed, "README.md"), "utf8");
  assert.equal(readme, readFileSync("README.md", "utf8"));
  const installation = readme.match(/^## Install\n([\s\S]*?)^## Getting started$/m)?.[1];
  assert.ok(installation, "Expected Install followed by Getting started");
  assert.match(installation, /^Requires Node\.js 22\.17 or later\.$/m);
  assert.match(installation, /^npm install @cloudprint\/sdk$/m);
  assert.doesNotMatch(
    readme,
    /install[ -]from[ -]source|git clone|npm (?:ci|pack)|\.tgz\b|\bnode cloudprint-node\//i,
  );
  assert.ok(!readme.includes(version), "The README must work across SDK versions");

  const installGuides = globSync("guides/*/*.md");
  assert.ok(installGuides.length >= 42);
  for (const file of installGuides) {
    const source = readFileSync(file, "utf8");
    assert.match(source, /^ *npm install @cloudprint\/sdk$/m, file);
    assert.ok(source.includes(`SDK ≥ ${version}`), file);
    assert.doesNotMatch(source, /#install-from-source|\bnode cloudprint-node\//, file);
  }
  for (const match of readme.matchAll(/(?:\]\(|(?:href|src)=")([^")]+)/g)) {
    assert.equal(
      new URL(match[1]).protocol,
      "https:",
      "Package links must work outside the repository",
    );
  }
  // All README snippets share one client and must work in the same module.
  const snippets = [...readme.matchAll(/^```js\n([\s\S]*?)^```$/gm)].map((match) => match[1]);
  assert.equal(snippets.length, 8, "Expected client setup, six usage examples and error handling");
  writeFileSync(join(cwd, "readme.mjs"), snippets.join("\n"));
  const docs = ["readme.mjs"];
  const guides = globSync("docs/*.md");
  assert.ok(guides.length);
  for (const file of guides) {
    const source = readFileSync(file, "utf8");
    const start = docs.length;
    for (const section of source.split(/^## /m)) {
      const snippets = [...section.matchAll(/^```(js|ts)\n([\s\S]*?)^```$/gm)];
      if (!snippets.length) continue;
      const filename = `snippet-${docs.length}.${snippets[0][1] === "ts" ? "mts" : "mjs"}`;
      writeFileSync(join(cwd, filename), snippets.map((match) => match[2]).join("\n"));
      docs.push(filename);
    }
    assert.ok(docs.length > start, "Expected runnable SDK snippets in each guide");
  }
  assert.ok(docs.length && examples.length);
  const files = [...examples, ...guideExamples];
  for (const file of files) {
    mkdirSync(join(cwd, dirname(file)), { recursive: true });
    copyFileSync(file, join(cwd, file));
  }
  run(resolve("node_modules/.bin/tsc"), [
    "--ignoreConfig",
    "--strict",
    "--target",
    "es2023",
    "--module",
    "nodenext",
    "--types",
    "node",
    "--allowJs",
    "--checkJs",
    "--noEmit",
    ...files,
    ...docs,
  ]);
  await checkReadme();

  for (const [file, command] of [
    ["print.mjs", "pdf"],
    ["print.mjs", "zpl"],
    ["print.mjs", "url"],
    ["developer.mjs", "create"],
  ]) {
    const result = spawnSync(process.execPath, [join("examples", file), command], {
      cwd,
      env: {},
      encoding: "utf8",
    });
    assert.notEqual(result.status, 0);
    assert.match(result.stderr, /CLOUDPRINT_ALLOW_WRITES/);
  }
  console.log(
    `Checked ${files.length} example files and ${docs.length} documentation sections against the installed package`,
  );
  for (const type of ["module", "commonjs"]) {
    const load =
      type === "module"
        ? 'import { CloudPrint } from "@cloudprint/sdk"'
        : 'const { CloudPrint } = require("@cloudprint/sdk")';
    run(process.execPath, [
      "--input-type",
      type,
      "-e",
      `${load};
      const client = CloudPrint.account({clientId:"test",clientSecret:"test"});
      client.me({signal:AbortSignal.abort()}).then(()=>process.exit(1),err=>{
        if(err.code!=="aborted")throw err;
      });`,
    ]);
  }
  console.log(
    `Verified ${entries.length} package entries, strict TS, ESM and CommonJS on ${process.version}`,
  );
} finally {
  rmSync(cwd, { recursive: true, force: true });
}

async function checkReadme() {
  const { ApiError, CloudPrint } = createRequire(join(cwd, "package.json"))("@cloudprint/sdk");
  const account = CloudPrint.account;
  const scopes = ["printers:read", "documents:write", "print_jobs:write", "print_jobs:read"];
  const printer = fixture("Printer", {
    printer_id: printerId,
    status: "online",
    agent_status: "online",
  });
  const labelPrinter = fixture("Printer");
  const url = "https://example.org/invoice.pdf";
  const pdf = Buffer.from("%PDF-1.7\n%%EOF");
  const zpl = Buffer.from("^XA^FO20,20^FDTest^FS^XZ");
  const calls = [];
  const submissions = [];
  const keys = new Set();
  let lookups = 0;

  async function fetch(url, init) {
    const route = `${init.method} ${new URL(url).pathname}`;
    calls.push(route);
    if (route === "POST /oauth/token") {
      return Response.json({ ...oauth, scope: scopes.join(" ") });
    }
    if (route === "GET /api/v1/printers") {
      return Response.json({ printers: [printer, labelPrinter], next_cursor: null });
    }
    if (route === "GET /api/v1/print-jobs/" + job.print_job_id) {
      if (++lookups === 1) return Response.json(job);
      return Response.json(
        { error_code: "rate_limited" },
        {
          status: 429,
          headers: { "X-Request-Id": "readme-request" },
        },
      );
    }
    const body = await new Response(init.body).json();
    submissions.push(body);
    keys.add(new Headers(init.headers).get("Idempotency-Key"));
    return Response.json({ ...job, ...body }, { status: 201 });
  }

  const originalDir = process.cwd();
  const originalEnv = process.env;
  try {
    process.chdir(cwd);
    process.env = {
      CLOUDPRINT_CLIENT_ID: "demo-id",
      CLOUDPRINT_CLIENT_SECRET: "demo-secret",
      CLOUDPRINT_PRINTER_ID: printerId,
      CLOUDPRINT_LABEL_PRINTER_ID: labelPrinter.printer_id,
      CLOUDPRINT_DOCUMENT_URL: url,
      CLOUDPRINT_JOB_ID: job.print_job_id,
    };
    writeFileSync("invoice.pdf", pdf);
    writeFileSync("label.zpl", zpl);
    mock.method(CloudPrint, "account", (options) => {
      assert.deepEqual(options, { clientId: "demo-id", clientSecret: "demo-secret", scopes });
      return account({ ...options, fetch });
    });
    const output = mock.method(console, "log", () => {});
    const errors = mock.method(console, "error", () => {});
    await assert.rejects(
      import(pathToFileURL(join(cwd, "readme.mjs"))),
      (error) =>
        error instanceof ApiError && error.status === 429 && error.requestId === "readme-request",
    );
    assert.deepEqual(calls, [
      "POST /oauth/token",
      "GET /api/v1/printers",
      "POST /api/v1/print-jobs/from-base64",
      "POST /api/v1/print-jobs/from-url",
      "POST /api/v1/print-jobs/from-base64",
      "POST /api/v1/print-jobs/from-base64",
      `GET /api/v1/print-jobs/${job.print_job_id}`,
      `GET /api/v1/print-jobs/${job.print_job_id}`,
    ]);
    assert.equal(keys.size, 4);
    assert.ok(!keys.has(null));
    const [invoice, remote, label, copies] = submissions;
    assert.equal(invoice.document_base64, pdf.toString("base64"));
    assert.equal(remote.document_url, url);
    assert.equal(label.printer_id, labelPrinter.printer_id);
    assert.equal(label.document_raw_language, "zpl");
    assert.equal(label.document_base64, zpl.toString("base64"));
    assert.equal(copies.copies, 2);
    const logged = output.mock.calls.flatMap((call) => call.arguments);
    for (const value of [printerId, job.print_job_id, job.status])
      assert.ok(logged.includes(value));
    assert.deepEqual(errors.mock.calls[0].arguments.slice(-2), [429, "readme-request"]);
  } finally {
    mock.restoreAll();
    process.env = originalEnv;
    process.chdir(originalDir);
  }
}
