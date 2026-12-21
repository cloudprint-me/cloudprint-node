<a href="https://cloudprint.me/"><img src="https://raw.githubusercontent.com/cloudprint-me/.github/main/assets/logo.svg" alt="CloudPrint" width="56" height="56"></a>

# CloudPrint SDK for Node.js

[![CI](https://github.com/cloudprint-me/cloudprint-node/actions/workflows/ci.yml/badge.svg?branch=main&event=push)](https://github.com/cloudprint-me/cloudprint-node/actions/workflows/ci.yml?query=branch%3Amain)
[![Coverage 99.85%](https://img.shields.io/badge/coverage-99.85%25-blue)](https://github.com/cloudprint-me/cloudprint-node/actions/workflows/ci.yml?query=branch%3Amain)
[![Node.js >=22.17.0](https://img.shields.io/badge/Node.js-%3E%3D22.17.0-417E38)](https://nodejs.org/en/download)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](https://github.com/cloudprint-me/cloudprint-node/blob/main/LICENSE)

Print PDFs, labels and receipts from a Node.js server. The SDK includes TypeScript types and supports your own account, customer installations and Managed Accounts.

[Node.js guide](https://cloudprint.me/docs/integrations/nodejs-sdk/) · [API reference](https://cloudprint.me/docs/api/v1/) · [CloudPrint account](https://my.cloudprint.me/) · [Examples](https://github.com/cloudprint-me/cloudprint-node/tree/main/examples)

![Your server sends a print job through the CloudPrint API to CloudPrint Agent and the local printer.](https://raw.githubusercontent.com/cloudprint-me/.github/main/assets/print-flow.jpg)

## Install

Use Node.js 22.17 or later. Run this command in your application directory.

```sh
npm install @cloudprint/sdk
```

These examples require SDK 0.2.0 or later. If you have an earlier version, [install from source](https://github.com/cloudprint-me/cloudprint-node#install-from-source).

### Install from source

From your application directory, build and install the 0.2.0 package. Skip the first line if you already have the source in `cloudprint-node`.

```sh
git clone --depth 1 https://github.com/cloudprint-me/cloudprint-node.git &&
(cd cloudprint-node && npm ci --ignore-scripts && npm pack) &&
npm install ./cloudprint-node/cloudprint-sdk-0.2.0.tgz
```

Keep the archive at the path recorded in `package-lock.json` on every machine that runs `npm ci`, including your build server.

## Find a printer

1. [Install CloudPrint Agent](https://cloudprint.me/download-agent/) on a computer that can print to your device. [Connect the computer](https://cloudprint.me/docs/getting-started/) to your account.
2. Create an [Account API Client](https://cloudprint.me/docs/api/authentication/) with `printers:read`. Set `CLOUDPRINT_CLIENT_ID` and `CLOUDPRINT_CLIENT_SECRET` on your server. Keep both out of browser code and logs.

![Install CloudPrint Agent, link the computer and check the printer in your account.](https://raw.githubusercontent.com/cloudprint-me/.github/main/assets/agent-setup.jpg)

Save this as `printers.mjs` and run `node printers.mjs`. It only lists printers.

```js
import { CloudPrint } from "@cloudprint/sdk";

const { CLOUDPRINT_CLIENT_ID, CLOUDPRINT_CLIENT_SECRET } = process.env;
if (!CLOUDPRINT_CLIENT_ID || !CLOUDPRINT_CLIENT_SECRET) {
  throw new Error("Set the CloudPrint client ID and secret");
}

const client = CloudPrint.account({
  clientId: CLOUDPRINT_CLIENT_ID,
  clientSecret: CLOUDPRINT_CLIENT_SECRET,
  scopes: ["printers:read"],
});

for await (const printer of client.printers.iterate()) {
  console.log(printer.printerId, printer.name, printer.status, printer.agentStatus);
}
```

## Send a PDF

Choose a printer with both statuses `online`. Grant `documents:write` and `print_jobs:write` to the same API client. Set `CLOUDPRINT_PRINTER_ID` and put `packing-slip.pdf` in your application directory. Save this as `print.mjs`.

```js
import { CloudPrint } from "@cloudprint/sdk";

/** @param {string} name */
function required(name) {
  const value = process.env[name];
  if (!value) throw new Error(`Set ${name}`);
  return value;
}

const action = process.argv[2];
if (action !== "pdf" && action !== "status") throw new Error("Choose pdf or status");
if (action === "pdf" && process.env.CLOUDPRINT_ALLOW_WRITES !== "yes") {
  throw new Error("Set CLOUDPRINT_ALLOW_WRITES=yes to print");
}

const client = CloudPrint.account({
  clientId: required("CLOUDPRINT_CLIENT_ID"),
  clientSecret: required("CLOUDPRINT_CLIENT_SECRET"),
  scopes: action === "status" ? ["print_jobs:read"] : ["documents:write", "print_jobs:write"],
});

const job =
  action === "status"
    ? await client.printJobs.get(required("CLOUDPRINT_JOB_ID"))
    : await client.printJobs.fromFile({
        printerId: required("CLOUDPRINT_PRINTER_ID"),
        file: "packing-slip.pdf",
        idempotencyKey: required("CLOUDPRINT_IDEMPOTENCY_KEY"),
      });
console.log(job.printJobId, job.status);
```

**This command prints a document.** Confirm the printer and file first. Set `CLOUDPRINT_IDEMPOTENCY_KEY` to a unique value for this print, such as `order-1042-slip-1`. Save it before sending.

```sh
CLOUDPRINT_ALLOW_WRITES=yes node print.mjs pdf
```

Save the returned job ID. With `print_jobs:read`, set `CLOUDPRINT_JOB_ID` and run `node print.mjs status`. A `printed` job reached the operating system's print queue.

If a request times out, retry with the **same key, printer, file and options**. Use a new key for an extra copy. For a rate limit, honor `ApiError.retryAfter`. See [errors and retries](https://github.com/cloudprint-me/cloudprint-node/blob/main/docs/reference.md#timeouts-errors-and-retries).

## More examples

- [Browse the integration guides](https://github.com/cloudprint-me/cloudprint-node/blob/main/guides/README.md).
- [Print PDFs and RAW labels](https://github.com/cloudprint-me/cloudprint-node/blob/main/docs/printing.md) from files, streams or URLs.
- [Connect a customer's account](https://github.com/cloudprint-me/cloudprint-node/blob/main/docs/developer-platform.md) through the [Developer Portal](https://developer.cloudprint.me/).
- [Provision Managed Accounts](https://github.com/cloudprint-me/cloudprint-node/blob/main/docs/developer-platform.md#managed-accounts) and invite computers.
- [Explore methods, permissions and runnable examples](https://github.com/cloudprint-me/cloudprint-node/blob/main/docs/reference.md).

[Report a bug or request a feature](https://github.com/cloudprint-me/cloudprint-node/issues) · [Report a security issue privately](https://github.com/cloudprint-me/.github/blob/main/SECURITY.md)
