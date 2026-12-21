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
  const docs = [];
  const installed = join(cwd, "node_modules/@cloudprint/sdk");
  const metadata = JSON.parse(readFileSync(join(installed, "package.json"), "utf8"));
  assert.equal(metadata.name, "@cloudprint/sdk");
  assert.equal(metadata.version, version);
  const readme = readFileSync(join(installed, "README.md"), "utf8");
  assert.equal(readme, readFileSync("README.md", "utf8"));
  const installGuides = globSync("guides/*/*.md");
  assert.ok(installGuides.length);
  for (const file of ["README.md", ...installGuides]) {
    const source = readFileSync(file, "utf8");
    assert.match(source, /^ *npm install @cloudprint\/sdk$/m, file);
    assert.ok(source.includes(version), file);
    assert.ok(source.includes("#install-from-source"), file);
    assert.doesNotMatch(source, /\bnode cloudprint-node\//, file);
  }
  assert.match(readme, /^### Install from source$/m);
  assert.ok(readme.includes(`npm install ./cloudprint-node/${basename(archive)}`));
  for (const match of readme.matchAll(/\]\(([^)]+)\)/g)) {
    assert.equal(
      new URL(match[1]).protocol,
      "https:",
      "Package links must work outside the repository",
    );
  }
  const guides = globSync("docs/*.md");
  assert.ok(guides.length);
  for (const source of [readme, ...guides.map((file) => readFileSync(file, "utf8"))]) {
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
