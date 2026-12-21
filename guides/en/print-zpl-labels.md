# Print ZPL labels from Node.js

Send a barcode label from a Node.js server to a ZPL-compatible thermal printer with `cloudprint`. Your application prepares the ZPL commands and submits them to the CloudPrint API. CloudPrint Agent forwards the job from a computer that can already print to the target device.

[Read this guide in another language](../README.md#zpl-label-printing)

## Set up a printer for RAW ZPL

Create a CloudPrint account or sign in. Install CloudPrint Agent on the computer that can print to the target printer, connect the agent to your account, and check that both the agent and printer are online. Check the detected capabilities for any printer, including Zebra models. Its `capabilities.languageProfiles` must include the language `zpl`, and `endpoint.rawPassthroughAvailable` must be `true`.

Create API client credentials with `printers:read`, `documents:write`, `print_jobs:write`, and `print_jobs:read`. Keep the client secret on your server. Install the SDK in a project using Node.js 22.17 or later.

```sh
git clone --depth 1 https://github.com/cloudprint-me/cloudprint-node.git
(cd cloudprint-node && npm ci && npm pack)
npm install ./cloudprint-node/cloudprint-*.tgz
```

## Print a Code 128 barcode label

1. Save the example as `print-zpl.mjs` and set `CLOUDPRINT_CLIENT_ID` and `CLOUDPRINT_CLIENT_SECRET`. Run `node print-zpl.mjs` with `CLOUDPRINT_PRINTER_ID` unset to list online ZPL printers with RAW passthrough. If the printer is missing, check the agent, print queue, and both capability fields.
2. Set `CLOUDPRINT_PRINTER_ID` to the chosen `printerId` and `CLOUDPRINT_PRINT_KEY` to a unique idempotency key for this job. Load the label stock and run `node print-zpl.mjs --send` again to send one test label.

The built-in template prints `CLOUDPRINT DEMO` and a Code 128 barcode for `ORDER-1042`. It measures 800 × 400 dots, about 100 × 50 mm at 203 dpi. Adjust the dimensions and positions for different stock or printer resolutions. The script encodes the ZPL bytes as Base64 and calls `client.printJobs.fromBase64()` with `language: 'zpl'` and `base64`.

[`print-zpl.mjs`](../examples/print-zpl-labels/print-zpl.mjs)

Save `printJobId` and check its status with `client.printJobs.get(printJobId)`. The status `printed` means the operating system accepted the job into its print queue. Check one physical label and scan its barcode before rollout. After a submission timeout, retry with the same payload and key. Use a new key for an intentional additional print.

[Label printing guide](https://cloudprint.me/docs/guides/label-printing/) · [PDF and RAW print formats](https://cloudprint.me/docs/guides/print-formats/) · [CloudPrint SDK](https://github.com/cloudprint-me/cloudprint-node)
