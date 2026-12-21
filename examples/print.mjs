import { CloudPrint, isTerminal } from "@cloudprint/sdk";
import { report, required, requireWritePermission } from "./common.mjs";

const action = process.argv[2];
if (!action || !["printers", "status", "pdf", "zpl", "url"].includes(action)) {
  throw new Error("Choose printers, status, pdf, zpl or url.");
}
if (action !== "printers" && action !== "status") requireWritePermission();

const client = process.env.CLOUDPRINT_ACCESS_TOKEN
  ? CloudPrint.bearer({ accessToken: process.env.CLOUDPRINT_ACCESS_TOKEN })
  : CloudPrint.account({
      clientId: required("CLOUDPRINT_CLIENT_ID"),
      clientSecret: required("CLOUDPRINT_CLIENT_SECRET"),
      scopes:
        action === "printers"
          ? ["printers:read"]
          : action === "status"
            ? ["print_jobs:read"]
            : ["documents:write", "print_jobs:write"],
    });

async function main() {
  if (action === "printers") {
    for await (const printer of client.printers.iterate({ limit: 50 })) {
      console.log(printer.printerId, printer.name, printer.status, printer.agentStatus);
    }
    return;
  }
  if (action === "status") {
    const job = await client.printJobs.get(required("CLOUDPRINT_JOB_ID"));
    console.log(job.printJobId, job.status, isTerminal(job.status));
    return;
  }
  const job = await submit();
  console.log(job.printJobId, job.status);
}

function submit() {
  const input = {
    printerId: required("CLOUDPRINT_PRINTER_ID"),
    idempotencyKey: required("CLOUDPRINT_IDEMPOTENCY_KEY"),
  };
  switch (action) {
    case "pdf":
      return client.printJobs.fromFile({ ...input, file: required("CLOUDPRINT_PDF") });
    case "zpl":
      return client.printJobs.fromBase64({
        ...input,
        language: "zpl",
        filename: "label.zpl",
        base64: Buffer.from("^XA^FO20,20^A0N,30,30^FDTest label^FS^XZ").toString("base64"),
      });
    case "url":
      return client.printJobs.fromUrl({ ...input, url: required("CLOUDPRINT_DOCUMENT_URL") });
    default:
      throw new Error("Choose pdf, zpl or url.");
  }
}
await main().catch(report);
