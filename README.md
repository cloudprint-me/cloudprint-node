<a href="https://cloudprint.me/"><img src="https://raw.githubusercontent.com/cloudprint-me/.github/main/assets/logo.svg" alt="CloudPrint" width="56" height="56"></a>

# CloudPrint SDK for Node.js

[![npm](https://img.shields.io/npm/v/@cloudprint/sdk)](https://www.npmjs.com/package/@cloudprint/sdk)
[![Node.js >=22.17.0](https://img.shields.io/badge/Node.js-%3E%3D22.17.0-417E38)](https://nodejs.org/en/download)
[![CI](https://github.com/cloudprint-me/cloudprint-node/actions/workflows/ci.yml/badge.svg?branch=main&event=push)](https://github.com/cloudprint-me/cloudprint-node/actions/workflows/ci.yml?query=branch%3Amain)
[![Coverage 99.85%](https://img.shields.io/badge/coverage-99.85%25-blue)](https://github.com/cloudprint-me/cloudprint-node/actions/workflows/ci.yml?query=branch%3Amain)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](https://github.com/cloudprint-me/cloudprint-node/blob/main/LICENSE)

The official Node.js SDK for [CloudPrint](https://cloudprint.me/), with TypeScript declarations included.

Print PDFs, shipping labels and receipts on local printers from your backend.

[Documentation](https://cloudprint.me/docs/) · [API Reference](https://cloudprint.me/docs/api/v1/) · [Examples](https://github.com/cloudprint-me/cloudprint-node/tree/main/examples)

<a name="installation"></a>

## Install

Requires Node.js 22.17 or later.

```sh
npm install @cloudprint/sdk
```

<a name="quick-start"></a>

## Getting started

[Connect a printer](https://cloudprint.me/docs/getting-started/) with CloudPrint Agent and create an [Account API Client](https://cloudprint.me/docs/api/authentication/) in your CloudPrint account.

Set `CLOUDPRINT_CLIENT_ID` and `CLOUDPRINT_CLIENT_SECRET` on your server. The examples share one client and use ES modules with top-level `await`.

```js
import { ApiError, CloudPrint } from "@cloudprint/sdk";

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
```

The SDK obtains and renews access tokens automatically. Grant and request only the scopes you need. To list printers, use just `scopes: ["printers:read"]`.

## Usage

### List your printers

```js
for await (const printer of client.printers.iterate()) {
  console.log(printer.printerId, printer.name, printer.status, printer.agentStatus);
}
```

Choose a printer whose status and agent status are both `online`. Set `CLOUDPRINT_PRINTER_ID` to its `printerId`.

**Each of the next four examples submits a real print job.** Confirm the printer and document, then run only the example you need. Use a unique idempotency key for each new job.

<a name="printing"></a>

### Print a PDF

Put `invoice.pdf` in the working directory of your Node.js process.

```js
const invoice = await client.printJobs.fromFile({
  printerId: env("CLOUDPRINT_PRINTER_ID"),
  file: "invoice.pdf",
  idempotencyKey: "invoice-1042",
});
console.log(invoice.printJobId);
```

### Print from a URL

Set `CLOUDPRINT_DOCUMENT_URL` to an HTTPS URL for a PDF that CloudPrint can fetch over port 443.

```js
const remote = await client.printJobs.fromUrl({
  printerId: env("CLOUDPRINT_PRINTER_ID"),
  url: env("CLOUDPRINT_DOCUMENT_URL"),
  idempotencyKey: "invoice-1043",
});
console.log(remote.printJobId);
```

### Print a shipping label

Set `CLOUDPRINT_LABEL_PRINTER_ID` to the ID of a thermal printer that accepts RAW ZPL. Put the ZPL commands in `label.zpl` in your working directory.

```js
const label = await client.printJobs.fromFile({
  printerId: env("CLOUDPRINT_LABEL_PRINTER_ID"),
  file: "label.zpl",
  language: "zpl",
  idempotencyKey: "label-1042",
});
console.log(label.printJobId);
```

CloudPrint supports ZPL, TSPL, CPCL and ESC/POS. Check the printer's `capabilities.languageProfiles` and `endpoint.rawPassthroughAvailable` before sending RAW data.

### Configure print options

Send two copies of `invoice.pdf` in one job.

```js
const copies = await client.printJobs.fromFile({
  printerId: env("CLOUDPRINT_PRINTER_ID"),
  file: "invoice.pdf",
  idempotencyKey: "invoice-1044",
  options: { copies: 2 },
});
console.log(copies.printJobId);
```

[Print options](https://github.com/cloudprint-me/cloudprint-node/blob/main/docs/printing.md#documents-labels-and-settings) include paper size, orientation, resolution, duplex printing, margins and scaling.

### Check job status

Keep the returned `printJobId`. Set `CLOUDPRINT_JOB_ID` to that value to check the job without resubmitting it.

```js
const printJobId = env("CLOUDPRINT_JOB_ID");
const job = await client.printJobs.get(printJobId);
console.log(job.status);
```

| Status      | Meaning                                             |
| ----------- | --------------------------------------------------- |
| `pending`   | Waiting for a print agent                           |
| `reserved`  | A print agent has claimed the job                   |
| `printing`  | The agent is processing the job                     |
| `printed`   | The operating system's print queue accepted the job |
| `failed`    | Printing failed                                     |
| `cancelled` | The job was cancelled                               |

A `printed` status does not confirm physical output.

## Error handling

For an HTTP error, log the status and request ID so you can trace the request. Rethrow the error for the caller to handle.

```js
try {
  const current = await client.printJobs.get(env("CLOUDPRINT_JOB_ID"));
  console.log(current.status);
} catch (error) {
  if (error instanceof ApiError) {
    console.error("CloudPrint API error", error.status, error.requestId);
  }
  throw error;
}
```

### Preventing duplicate prints

Store the idempotency key before submitting a job. If the request times out, retry with the **same key, printer, document and options**. Keep the file or URL content unchanged. Use a new key for an intentional reprint.

[Errors and retries](https://github.com/cloudprint-me/cloudprint-node/blob/main/docs/reference.md#timeouts-errors-and-retries)

## Developer Platform

- [Developer Platform](https://github.com/cloudprint-me/cloudprint-node/blob/main/docs/developer-platform.md) lets customers authorize your application to print through their existing accounts.
- [Managed Accounts](https://github.com/cloudprint-me/cloudprint-node/blob/main/docs/developer-platform.md#managed-accounts) lets your application create customer accounts and invite customers to connect their computers.

<a name="resources"></a>

## Documentation

- [Getting started](https://cloudprint.me/docs/getting-started/) · [Authentication](https://cloudprint.me/docs/api/authentication/)
- [Node.js guide](https://cloudprint.me/docs/integrations/nodejs-sdk/) · [SDK reference](https://github.com/cloudprint-me/cloudprint-node/blob/main/docs/reference.md)
- [Printing guide](https://github.com/cloudprint-me/cloudprint-node/blob/main/docs/printing.md) · [Integration guides](https://github.com/cloudprint-me/cloudprint-node/blob/main/guides/README.md)
- [API Reference](https://cloudprint.me/docs/api/v1/) · [Runnable examples](https://github.com/cloudprint-me/cloudprint-node/blob/main/docs/reference.md#run-the-examples)

## Support

[Open an issue](https://github.com/cloudprint-me/cloudprint-node/issues) to report a bug or request a feature. For vulnerabilities, follow the [security policy](https://github.com/cloudprint-me/.github/blob/main/SECURITY.md).

## License

[MIT](https://github.com/cloudprint-me/cloudprint-node/blob/main/LICENSE)
