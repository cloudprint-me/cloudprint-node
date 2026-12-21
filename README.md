<a href="https://cloudprint.me/"><img src="https://raw.githubusercontent.com/cloudprint-me/.github/main/assets/logo.svg" alt="CloudPrint" width="56" height="56"></a>

# CloudPrint SDK for Node.js

Print PDFs, ZPL labels and receipts on local printers from your Node.js backend. TypeScript types are included.

[![CI](https://github.com/cloudprint-me/cloudprint-node/actions/workflows/ci.yml/badge.svg?branch=main&event=push)](https://github.com/cloudprint-me/cloudprint-node/actions/workflows/ci.yml?query=branch%3Amain)
[![Coverage 99.85%](https://img.shields.io/badge/coverage-99.85%25-blue)](https://github.com/cloudprint-me/cloudprint-node/actions/workflows/ci.yml?query=branch%3Amain)
[![Node.js >=22.17.0](https://img.shields.io/badge/Node.js-%3E%3D22.17.0-417E38)](https://nodejs.org/en/download)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](https://github.com/cloudprint-me/cloudprint-node/blob/main/LICENSE)

<a name="install"></a>

## Installation

Requires Node.js 22.17 or later.

```sh
npm install @cloudprint/sdk
```

## Quick start

Create an [Account API Client](https://cloudprint.me/docs/api/authentication/) with `printers:read`. Set `CLOUDPRINT_CLIENT_ID` and `CLOUDPRINT_CLIENT_SECRET` on your server.

```js
import { CloudPrint } from "@cloudprint/sdk";

const { CLOUDPRINT_CLIENT_ID: clientId, CLOUDPRINT_CLIENT_SECRET: clientSecret } = process.env;
if (!clientId || !clientSecret) throw new Error("Missing CloudPrint credentials");

const client = CloudPrint.account({ clientId, clientSecret, scopes: ["printers:read"] });

for await (const printer of client.printers.iterate()) {
  console.log(printer.printerId, printer.name, printer.status, printer.agentStatus);
}
```

Save this as `printers.mjs` and run `node printers.mjs` to list printers. If the list is empty, [connect a computer with CloudPrint Agent](https://cloudprint.me/docs/getting-started/).

## Printing

The [PDF, ZPL and URL example](https://github.com/cloudprint-me/cloudprint-node/blob/main/examples/print.mjs) prints only when you choose a print command and set `CLOUDPRINT_ALLOW_WRITES=yes`. [Run the example](https://github.com/cloudprint-me/cloudprint-node/blob/main/docs/reference.md#run-the-examples) after checking the printer and document.

## Resources

- [Node.js guide](https://cloudprint.me/docs/integrations/nodejs-sdk/) · [API reference](https://cloudprint.me/docs/api/v1/) · [SDK methods](https://github.com/cloudprint-me/cloudprint-node/blob/main/docs/reference.md)
- [Print settings and job status](https://github.com/cloudprint-me/cloudprint-node/blob/main/docs/printing.md) · [Errors and retries](https://github.com/cloudprint-me/cloudprint-node/blob/main/docs/reference.md#timeouts-errors-and-retries)
- [Developer Platform](https://github.com/cloudprint-me/cloudprint-node/blob/main/docs/developer-platform.md) · [Managed Accounts](https://github.com/cloudprint-me/cloudprint-node/blob/main/docs/developer-platform.md#managed-accounts)
- [Integration guides](https://github.com/cloudprint-me/cloudprint-node/blob/main/guides/README.md) · [Examples](https://github.com/cloudprint-me/cloudprint-node/tree/main/examples)

[MIT license](https://github.com/cloudprint-me/cloudprint-node/blob/main/LICENSE) · [Issues](https://github.com/cloudprint-me/cloudprint-node/issues) · [Report a security issue privately](https://github.com/cloudprint-me/.github/blob/main/SECURITY.md)
