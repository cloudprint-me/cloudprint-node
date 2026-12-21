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
import { basename, dirname, join, resolve } from "node:path";

const { devDependencies, version } = JSON.parse(readFileSync("package.json"));
const cwd = mkdtempSync(join(tmpdir(), "cloudprint-consumer-"));
function run(cmd, args, env = process.env) {
  execFileSync(cmd, args, { cwd, stdio: "inherit", env });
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
  const docs = [];
  const installed = join(cwd, "node_modules/@cloudprint/sdk");
  const metadata = JSON.parse(readFileSync(join(installed, "package.json"), "utf8"));
  assert.equal(metadata.name, "@cloudprint/sdk");
  assert.equal(metadata.version, version);
  const readme = readFileSync(join(installed, "README.md"), "utf8");
  assert.equal(readme, readFileSync("README.md", "utf8"));
  const installation = readme.match(/^## Installation\n([\s\S]*?)^## Quick start$/m)?.[1];
  assert.ok(installation, "Expected Installation followed by Quick start");
  assert.match(installation, /^Requires Node\.js 22\.17 or later\.$/m);
  assert.match(installation, /^npm install @cloudprint\/sdk$/m);
  assert.doesNotMatch(
    readme,
    /install[ -]from[ -]source|git clone|npm (?:ci|pack)|\.tgz\b|\bnode cloudprint-node\//i,
  );
  assert.ok(!readme.includes(version), "The README must work across SDK versions");

  const installGuides = globSync("guides/*/*.md");
  assert.ok(installGuides.length);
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
  let quickStart;
  const guides = globSync("docs/*.md");
  assert.ok(guides.length);
  for (const source of [readme, ...guides.map((file) => readFileSync(file, "utf8"))]) {
    const start = docs.length;
    for (const section of source.split(/^## /m)) {
      const snippets = [...section.matchAll(/^```(js|ts)\n([\s\S]*?)^```$/gm)];
      if (!snippets.length) continue;
      const filename = `snippet-${docs.length}.${snippets[0][1] === "ts" ? "mts" : "mjs"}`;
      writeFileSync(join(cwd, filename), snippets.map((match) => match[2]).join("\n"));
      if (source === readme && section.startsWith("Quick start\n")) quickStart = filename;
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
  assert.ok(quickStart, "Expected a runnable Quick start");
  run(
    process.execPath,
    [
      "--input-type",
      "module",
      "-e",
      `import assert from "node:assert/strict";
    import { CloudPrint } from "@cloudprint/sdk";
    const calls = [];
    const account = CloudPrint.account;
    CloudPrint.account = options => {
      assert.equal(options.clientId, "demo-id");
      assert.equal(options.clientSecret, "demo-secret");
      assert.deepEqual(options.scopes, ["printers:read"]);
      return account({ ...options, fetch: mockFetch });
    };
    async function mockFetch(url, init) {
      const path = new URL(url).pathname;
      calls.push(init.method + " " + path);
      if (path === "/oauth/token") {
        return Response.json({
          access_token: "mock", token_type: "Bearer", expires_in: 3600, scope: "printers:read"
        });
      }
      return Response.json({ printers: [], next_cursor: null });
    }
    await import("./${quickStart}");
    assert.deepEqual(calls, ["POST /oauth/token", "GET /api/v1/printers"]);`,
    ],
    { CLOUDPRINT_CLIENT_ID: "demo-id", CLOUDPRINT_CLIENT_SECRET: "demo-secret" },
  );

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
