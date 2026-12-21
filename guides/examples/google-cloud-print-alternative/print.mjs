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
    console.log(printer.printerId, printer.name, printer.status);
  }
} else {
  if (!printerId || !idempotencyKey)
    throw new Error("Set CLOUDPRINT_PRINTER_ID and CLOUDPRINT_PRINT_KEY.");
  const { documentId } = process.env.CLOUDPRINT_DOCUMENT_ID
    ? { documentId: process.env.CLOUDPRINT_DOCUMENT_ID }
    : await client.documents.upload({ file: "document.pdf" });
  console.log("CLOUDPRINT_DOCUMENT_ID", documentId);
  const job = await client.printJobs.create({ printerId, documentId, idempotencyKey });
  console.log(job.printJobId);
  const current = await client.printJobs.get(job.printJobId);
  console.log(current.status, current.failureReason ?? "");
}
