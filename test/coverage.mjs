import assert from "node:assert/strict";
import { once } from "node:events";
import { createWriteStream, globSync, mkdirSync, writeFileSync } from "node:fs";
import { relative } from "node:path";
import { run } from "node:test";
import { lcov, spec } from "node:test/reporters";

mkdirSync("coverage", { recursive: true });
const tests = run({
  files: globSync("test/*.test.mjs"),
  timeout: 20_000,
  coverage: true,
  // Node filters both the compiled modules and their source map targets.
  coverageIncludeGlobs: ["dist/**/*.js", "src/**/*.ts"],
  lineCoverage: 85,
});
tests.on("test:fail", () => {
  process.exitCode = 1;
});
tests.compose(lcov).pipe(createWriteStream("coverage/lcov.info"));
tests.compose(spec).pipe(process.stdout);

const [{ summary }] = await once(tests, "test:coverage");
writeFileSync("coverage/cobertura.xml", cobertura(summary));

function cobertura({ files, totals, workingDirectory }) {
  // V8 only sees loaded modules. An empty report can otherwise pass with 100%.
  const paths = files.map((file) => relative(workingDirectory, file.path));
  assert.deepEqual(paths.toSorted(), globSync("src/**/*.ts").sort());
  assert.ok(totals.totalLineCount > 0);

  const classes = files.map((file, i) => {
    const path = paths[i]
      .replaceAll("\\", "/")
      .replaceAll("&", "&amp;")
      .replaceAll("<", "&lt;")
      .replaceAll('"', "&quot;");
    const lines = file.lines.map(({ line, count }) => `<line number="${line}" hits="${count}"/>`);
    return `<class name="${path}" filename="${path}" ${rates(file)}>
<methods/><lines>${lines.join("\n")}</lines></class>`;
  });
  return `<?xml version="1.0" encoding="UTF-8"?>
<coverage ${rates(totals)} lines-valid="${totals.totalLineCount}" lines-covered="${totals.coveredLineCount}"
  branches-valid="${totals.totalBranchCount}" branches-covered="${totals.coveredBranchCount}"
  timestamp="${Math.floor(Date.now() / 1000)}" version="${process.version}">
<sources><source>.</source></sources>
<packages><package name="src" ${rates(totals)}><classes>
${classes.join("\n")}
</classes></package></packages></coverage>\n`;
}

function rates(stats) {
  return `line-rate="${stats.coveredLinePercent / 100}" branch-rate="${stats.coveredBranchPercent / 100}"`;
}
