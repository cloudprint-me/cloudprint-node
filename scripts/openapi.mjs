import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";

const snapshot = "test/fixtures/openapi.json";
const output = "src/contract.ts";
const [command, source = snapshot] = process.argv.slice(2);
assert.ok(command === "sync" || command === "check");
const contents = readFileSync(source, "utf8");
const {
  components: { schemas },
} = JSON.parse(contents);

function values(name, ...types) {
  const enums = types.map((type) => {
    const field = schemas[type].properties[name];
    const options = (field.items ?? field).enum;
    assert.ok(
      Array.isArray(options) && options.length && options.every((v) => typeof v === "string"),
      `Missing ${type}.${name} enum`,
    );
    return options;
  });
  for (const other of enums.slice(1))
    assert.deepEqual(other, enums[0], `Conflicting ${name} enums`);
  return enums[0];
}

const inline = ["CreatePrintJobFromUrlRequest", "CreatePrintJobFromBase64Request"];
const documents = ["PrintJob", "UploadedDocument", ...inline];
const settings = ["PrintJob", "CreatePrintJobRequest", ...inline];
const contract = {
  permissions: values(
    "permissions",
    "IssuedInstallationAccessToken",
    "IssueInstallationAccessTokenRequest",
    "CreatePartnerManagedAccountRequest",
  ),
  formats: values("document_format", ...documents),
  languages: values("document_raw_language", ...documents),
  statuses: values("status", "PrintJob"),
  intents: values("intent", ...settings),
  color: values("color_mode", ...settings),
  duplex: values("duplex_mode", ...settings),
  scale: values("scale_mode", ...settings),
  orientation: values("orientation", ...settings),
};
const generated = execFileSync("biome", ["format", `--stdin-file-path=${output}`], {
  input: `// Generated from ${snapshot} by npm run openapi:sync.\nexport const contract = ${JSON.stringify(contract)} as const;\n`,
  encoding: "utf8",
});
if (command === "sync") {
  if (resolve(source) !== resolve(snapshot)) writeFileSync(snapshot, contents);
  writeFileSync(output, generated);
} else {
  assert.deepEqual(
    JSON.parse(contents),
    JSON.parse(readFileSync(snapshot, "utf8")),
    "OpenAPI snapshot differs from the supplied contract.",
  );
  assert.equal(
    readFileSync(output, "utf8"),
    generated,
    "Stale SDK contract. Run npm run openapi:sync.",
  );
}
