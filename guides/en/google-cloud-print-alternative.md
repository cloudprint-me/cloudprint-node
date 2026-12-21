# Google Cloud Print alternative for Node.js

If your Node.js backend used Google Cloud Print to send PDFs to a remote printer, you can move that workflow to the CloudPrint API. Your server creates the print job, and CloudPrint Agent sends it to the printer from a computer that can already print to it.

[Read this guide in another language](../README.md)

## What changes when you migrate

Google Cloud Print support ended in January 2021. Moving to CloudPrint means updating your print integration, creating new API credentials, and replacing your old printer IDs with CloudPrint printer IDs. [Google’s migration guidance](https://support.google.com/chrome/a/answer/9633006?hl=en)

## Connect a printer and install the Node.js SDK

1. Create a CloudPrint account or sign in. Install CloudPrint Agent on a computer that can already print to your target printer. Connect the agent to your account and check that the printer appears online.
2. Use Node.js 22.17 or later. Run this command in your project.

   ```sh
   git clone --depth 1 https://github.com/cloudprint-me/cloudprint-node.git
   (cd cloudprint-node && npm ci && npm pack)
   npm install ./cloudprint-node/cloudprint-*.tgz
   ```

3. Create API client credentials in your CloudPrint account with the `printers:read`, `documents:write`, `print_jobs:write`, and `print_jobs:read` scopes. Keep the client secret on your server. Use `client.printers.iterate()` to find the CloudPrint `printerId` for your printer.

## Print a PDF on a remote printer

Save the example as `print.mjs` and set `CLOUDPRINT_CLIENT_ID` and `CLOUDPRINT_CLIENT_SECRET`. Run `node print.mjs` with `CLOUDPRINT_PRINTER_ID` unset to list printers. Then set it to the chosen `printerId`, choose a unique `CLOUDPRINT_PRINT_KEY` for this print job, and put a print-ready `document.pdf` in your working directory. Run `node print.mjs --send` again to submit the PDF.

[`print.mjs`](../examples/google-cloud-print-alternative/print.mjs)

The status returned by `client.printJobs.get(printJobId)` is a snapshot. A job may still be queued when you check it. A status of `printed` means the operating system’s print spooler accepted the document.

If submission times out, set `CLOUDPRINT_DOCUMENT_ID` to the ID printed after upload. Retry with the same printer and `CLOUDPRINT_PRINT_KEY`. To print a new PDF, unset `CLOUDPRINT_DOCUMENT_ID` and use a new key.

For the full migration workflow and setup details, see the [CloudPrint migration guide](https://cloudprint.me/docs/migration/google-cloud-print/) and the [CloudPrint SDK](https://github.com/cloudprint-me/cloudprint-node).
