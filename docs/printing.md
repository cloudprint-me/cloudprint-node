# Printing from Node.js

[Install the SDK](https://github.com/cloudprint-me/cloudprint-node#install) and [connect a printer](https://cloudprint.me/docs/getting-started/) before running these examples. For a printable PDF example using Base64, see the [Node.js guide](https://cloudprint.me/docs/integrations/nodejs-sdk/).

## Connect an Account API Client

Create an [Account API Client](https://cloudprint.me/docs/api/authentication/). Give it only the scopes your integration needs. Set `CLOUDPRINT_CLIENT_ID` and `CLOUDPRINT_CLIENT_SECRET` on your server. To list printers alone you need only `printers:read`. The client below also requests the permissions used by the print examples. Save this example as `printers.mjs` and run `node printers.mjs`. The next two sections build on the same script.

```js
import { CloudPrint, isTerminal } from "@cloudprint/sdk";

function env(/** @type {string} */ name) {
  const value = process.env[name];
  if (!value) throw new Error(`Set ${name}`);
  return value;
}

const client = CloudPrint.account({
  clientId: env("CLOUDPRINT_CLIENT_ID"),
  clientSecret: env("CLOUDPRINT_CLIENT_SECRET"),
  scopes: ["printers:read", "documents:write", "print_jobs:write", "print_jobs:read"],
});

for await (const printer of client.printers.iterate({ limit: 50 })) {
  console.log(printer.printerId, printer.name, printer.status);
}
```

Every paginated list supports `iterate(params, { signal })`. It loads pages on demand and yields individual items. Breaking the loop stops it without another request. A repeated cursor raises `CloudPrintError`. A timeout applies to each page. Use a single `AbortSignal` for a deadline across the entire traversal.

For manual pagination, call `client.printers.list({ limit: 50 })` and pass `page.nextCursor` as `cursor` on the next call until it is `null`. Each list call returns one `{ items, nextCursor }` page. Limits range from 1 to 100. Pass a cursor back unchanged to the same list. API fields use camelCase in JavaScript, for example `print_job_id` becomes `printJobId`. Enum values keep their wire spelling. Dates are strings.

### Send a PDF and check its status

Choose a printer, set `CLOUDPRINT_PRINTER_ID`, and place `invoice.pdf` in the working directory. Appending the following code **submits a print job**. Set `CLOUDPRINT_ALLOW_WRITES=yes` only after confirming the printer and file. Replace each sample key with a stable key saved before the first attempt. The following snippets share this client and write guard.

```js
if (process.env.CLOUDPRINT_ALLOW_WRITES !== "yes") throw new Error("Write blocked");
const printerId = env("CLOUDPRINT_PRINTER_ID");
const job = await client.printJobs.fromFile({
  printerId,
  file: "invoice.pdf",
  idempotencyKey: "order-1042-invoice-v1",
  options: { copies: 1, intent: "invoice" },
});

const latest = await client.printJobs.get(job.printJobId);
console.log(latest.printJobId, latest.status, isTerminal(latest.status));
```

Save the job ID and poll at a moderate interval. Jobs can be `pending`, `reserved` or `printing`. The terminal states are `printed`, `failed` and `cancelled`. A `printed` job reached the operating system's print queue. A device can still run out of paper. Check `failureReason` when a job fails.

### Documents, labels and settings

For larger files, upload once via multipart. Persist the returned ID before printing. If the print response is lost, retry with that same ID and key. Uploading the file again can create a second document.

```js
const document = await client.documents.upload({ file: "/srv/batches/1043.pdf" });
await client.printJobs.create({
  printerId,
  documentId: document.documentId,
  idempotencyKey: "batch-1043-v1",
  options: { colorMode: "monochrome", duplexMode: "duplex_long_edge" },
});
```

Omit `language` for PDF. For RAW, specify `"zpl"`, `"tspl"`, `"cpcl"` or `"escpos"` on upload, file, Base64 or URL input. Check the target printer's `capabilities.languageProfiles` and `endpoint.rawPassthroughAvailable`. The following examples submit separate jobs.

```js
const label = Buffer.from("^XA^FO20,20^A0N,30,30^FDOrder 1044^FS^XZ");
await client.printJobs.fromBase64({
  printerId: env("CLOUDPRINT_LABEL_PRINTER_ID"),
  base64: label.toString("base64"),
  filename: "label.zpl",
  language: "zpl",
  idempotencyKey: "shipment-1044-v1",
  options: { intent: "shipping_label", mediaWidthMm: 58, mediaHeightMm: 40, dpi: 203 },
});

await client.printJobs.fromUrl({
  printerId,
  url: env("CLOUDPRINT_DOCUMENT_URL"),
  idempotencyKey: "packing-slip-1045-v1",
  options: { intent: "packing_slip", scaleMode: "fit", orientation: "portrait" },
});
```

CloudPrint fetches the URL over public HTTPS on port 443. Keep the content stable across retries. The SDK never fetches that URL itself. `fromFile` reads a bounded file into one Base64 request. Base64 and JSON need additional memory. The file limits are 32 MiB for PDF and 8 MiB for RAW. For multipart, pass a path, or supply `filename` with a `Buffer`, `Uint8Array`, `Blob` or web `ReadableStream<Uint8Array>`. Convert a binary Node readable with `Readable.toWeb(stream)`. Each chunk must be a `Buffer` or `Uint8Array`. Text chunks cause a `TypeError` to prevent incomplete uploads. The SDK consumes the stream from its current position. Keep a file unchanged throughout upload.

All print methods accept the same optional `options` object. Inspect the printer's `capabilities`, `endpoint` and `statusEvidence` before choosing settings.

| Setting                                                          | Values                                                                                             |
| ---------------------------------------------------------------- | -------------------------------------------------------------------------------------------------- |
| `copies`                                                         | 1–99                                                                                               |
| `intent`                                                         | `document`, `shipping_label`, `product_label`, `invoice`, `packing_slip`, `a4_document`, `receipt` |
| `colorMode`                                                      | `default`, `monochrome`, `color`                                                                   |
| `duplexMode`                                                     | `default`, `simplex`, `duplex_long_edge`, `duplex_short_edge`                                      |
| `mediaWidthMm`, `mediaHeightMm`                                  | Specify both together, each 1–2000                                                                 |
| `dpi`                                                            | 72–2400                                                                                            |
| `scaleMode`, `orientation`                                       | `none` or `fit`, and `default`, `portrait` or `landscape`                                          |
| `offsetXMm`, `offsetYMm`                                         | −2000 to 2000                                                                                      |
| `marginTopMm`, `marginRightMm`, `marginBottomMm`, `marginLeftMm` | 0–2000                                                                                             |

## Bring an existing Print API token

If your service already issues short-lived access tokens, supply the raw token without a `Bearer ` prefix. Keep one client per token. This client exposes the Print API resources and `me()`. It does not expose `accessToken()`, infer an expiry, refresh credentials or retry a 401. Replace the client when your token changes. Compare the identity returned by `me()` with your own trusted tenant mapping before submitting work.

```js
import { CloudPrint } from "@cloudprint/sdk";

const accessToken = process.env.CLOUDPRINT_ACCESS_TOKEN;
if (!accessToken) throw new Error("Set CLOUDPRINT_ACCESS_TOKEN");
const print = CloudPrint.bearer({ accessToken });
const identity = await print.me();
console.log(identity.accountId, identity.authorizationMode);
```
