import { CloudPrint } from "@cloudprint/sdk";

const {
  CLOUDPRINT_CLIENT_ID: clientId,
  CLOUDPRINT_CLIENT_SECRET: clientSecret,
  CLOUDPRINT_PRINTER_ID: printerId,
  CLOUDPRINT_PRINT_KEY: idempotencyKey,
} = process.env;
if (!clientId || !clientSecret)
  throw new Error("Set CLOUDPRINT_CLIENT_ID and CLOUDPRINT_CLIENT_SECRET.");
const send = process.argv.includes("--send");
const client = CloudPrint.account({
  clientId,
  clientSecret,
  scopes: send ? ["documents:write", "print_jobs:write", "print_jobs:read"] : ["printers:read"],
});
if (!send) {
  for await (const printer of client.printers.iterate()) {
    if (
      printer.status !== "online" ||
      printer.agentStatus !== "online" ||
      !printer.endpoint.rawPassthroughAvailable ||
      !printer.capabilities.languageProfiles.some((p) => p.language === "zpl")
    )
      continue;
    console.log(printer.printerId, printer.name, printer.status);
  }
} else {
  if (!printerId || !idempotencyKey)
    throw new Error("Set CLOUDPRINT_PRINTER_ID and CLOUDPRINT_PRINT_KEY.");
  const zpl = [
    "^XA",
    "^PW800",
    "^LL400",
    "^FO40,50^A0N,36,36^FDCLOUDPRINT DEMO^FS",
    "^FO40,112^BY2^BCN,96,Y,N,N^FD>:ORDER-1042^FS",
    "^PQ1",
    "^XZ",
  ].join("\n");
  const job = await client.printJobs.fromBase64({
    printerId,
    idempotencyKey,
    filename: "test-label.zpl",
    base64: Buffer.from(zpl, "ascii").toString("base64"),
    language: "zpl",
  });
  console.log(job.printJobId);
  const current = await client.printJobs.get(job.printJobId);
  console.log(current.status, current.failureReason ?? "");
}
