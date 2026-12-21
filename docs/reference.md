# Node.js SDK reference

Use ES modules or `const { CloudPrint } = require("@cloudprint/sdk")` in CommonJS. TypeScript declarations are included. Install `@types/node` for your Node.js version and use `strict` and `module: "NodeNext"`. The examples use JavaScript modules with top-level await.

## Resource guide

| Client                                 | Methods                                                                               |
| -------------------------------------- | ------------------------------------------------------------------------------------- |
| Account or installation                | `me()`, `accessToken()`, `agents.list()`, `printers.list()`, `documents.upload()`     |
| `client.printJobs`                     | `create()`, `fromFile()`, `fromBase64()`, `fromUrl()`, `get(id)`, `list()`            |
| `app`                                  | `authorizationUrl(input)`, `installation(id, options)`, `usage()`, `usage("2026-10")` |
| `app.managedAccounts`                  | `create(input)`, `get(id)`, `list()`, `suspend(id)`, `resume(id)`, `close(id)`        |
| `accounts.invitations(relationshipId)` | `create(input)`, `get(id)`, `list()`, `revoke(id)`                                    |
| `accounts.agents(relationshipId)`      | `list()`, `revoke(id)`                                                                |
| `CloudPrint.downloads()`               | `releases()`, `download(installer, openDestination)`                                  |

For agent and printer lists, grant `agents:read` and `printers:read` respectively. Uploads require `documents:write`. Printing by document ID requires `print_jobs:write`. Inline, file and URL jobs need both write permissions. Grant `print_jobs:read` for job lists and status queries. Omitting `scopes` on an account or `permissions` on an installation requests the full effective set. An explicit list must be nonempty and contain unique permissions. Use `scopes` for `CloudPrint.account` and `permissions` for `app.installation` and `managedAccounts.create`. Mixing these option names raises a `TypeError` before sending a request.

### Download a public installer

No credentials are required. Select the intended platform, architecture and format from the catalog. Supply a function that opens a fresh temporary file. The SDK uses the configured API origin, checks the byte count and SHA-256 while streaming, and rejects redirects. Use the file only after success. Discard partial files after errors.

```js
import { createWriteStream } from "node:fs";
import { CloudPrint } from "@cloudprint/sdk";

const downloads = CloudPrint.downloads();
const catalog = await downloads.releases();
const installer = catalog.releases[0]?.installers.find(
  (item) => item.platform === "windows" && !item.compatibilityAlias,
);
if (installer) {
  await downloads.download(installer, () => createWriteStream("installer.part", { flags: "wx" }), {
    timeoutMs: 180_000,
  });
}
```

## Timeouts, errors and retries

Keep a print client per credential or installation and permission set. Each account or installation client caches its own token in memory and renews it shortly before expiry. Concurrent calls share an in-flight exchange. Cancelling one caller leaves other waiters running. Use `const token = await client.accessToken()` for explicit access. The token is read-only. Its `expiresIn` property reports the remaining lifetime in seconds. The `me()` method checks the authorization mode, granted permissions and client ID or installation and account IDs against the active credentials. Access tokens and non-null invitation URLs are non-enumerable. Never log them or pass them to analytics.

Set origins only in trusted server configuration. Never take them from end users. A gateway set via `apiUrl` receives your credentials, including JWTs and tokens. Set `accountUrl` separately for the consent page.

The default API origin is `https://public-api.cloudprint.me`. Overriding `apiUrl` changes only HTTP routing, including the port. Developer Application JWTs still use the default origin for `aud`. For an independent environment, configure `audienceOrigin` with its HTTPS origin and use that environment's keys. The SDK appends `/partner-api/v1` or the installation token path.

All factories accept `timeoutMs` (default 60,000). Each network method accepts final request options with `timeoutMs`, `signal` and a nonsecret `requestId`. The deadline covers token acquisition, any authentication retry and reading the response. JSON responses are limited to 16 MiB. A mismatched account, invitation, job ID or requested usage month raises `InvalidResponseError`.

```js
import { ApiError, InvalidResponseError, TransportError } from "@cloudprint/sdk";

/**
 * @param {import("@cloudprint/sdk").BearerClient} client
 * @param {string} jobId
 * @param {AbortSignal} signal
 */
async function lookup(client, jobId, signal) {
  try {
    return await client.printJobs.get(jobId, { signal, timeoutMs: 5_000, requestId: "lookup-42" });
  } catch (error) {
    if (error instanceof ApiError) {
      console.warn(error.status, error.code, error.retryAfter, error.requestId);
    } else if (error instanceof TransportError) {
      console.warn(error.code, error.requestId);
    } else if (error instanceof InvalidResponseError) {
      console.warn(error.status, error.requestId);
    }
    throw error;
  }
}
```

- For account and installation clients, a Print API 401 evicts the rejected token. The SDK retries once with a fresh token and the same request bytes and key when the body is replayable. One-shot streams, token exchanges and management calls are never automatically retried.
- A timeout, disconnection or invalid response can leave the outcome unknown. Retry a write only with a documented idempotency key and the identical payload. Use a new key for an intentional reprint. Print keys accept 1–128 visible ASCII characters without spaces. Managed creation requests require a key of up to 200 such characters.
- Investigate 409 conflicts, correct 422 inputs, and honor the raw `Retry-After` value on 429. Use bounded backoff for retryable reads. `ApiError.code` comes from `error_code` or `error` when present. If an error body stalls after the server sends headers, the HTTP status, request ID and retry delay remain available at the deadline. SDK failures extend `CloudPrintError`. Invalid arguments raise `TypeError`.

## Supply a trusted transport

The default transport uses Node HTTP. All factories also accept `fetch`, for example for a trusted proxy or offline tests. The function can see credentials and documents. It must honor `redirect: "manual"` and `signal`, stream request and response bodies, and send each request at most once. Never follow redirects, log headers or add retries in a wrapper. The SDK rejects redirected responses, but cannot undo disclosure by a transport that already followed a redirect.

Forward the original `RequestInit` unchanged. The SDK supplies a one-shot `ReadableStream` and `duplex: "half"` for every POST and DELETE, including empty bodies. This prevents Node's built-in `fetch` from silently repeating a write after HTTP 421. Mock responses must use the API's snake_case fields. The SDK converts them to camelCase for callers.

```js
import { CloudPrint } from "@cloudprint/sdk";

const downloads = CloudPrint.downloads({ fetch: globalThis.fetch });
const catalog = await downloads.releases({ signal: AbortSignal.timeout(10_000) });
console.log(catalog.available);
```

## Run the examples

[Install the SDK](https://github.com/cloudprint-me/cloudprint-node#install) in your application. Save [common.mjs](https://github.com/cloudprint-me/cloudprint-node/blob/main/examples/common.mjs) and either [print.mjs](https://github.com/cloudprint-me/cloudprint-node/blob/main/examples/print.mjs) or [developer.mjs](https://github.com/cloudprint-me/cloudprint-node/blob/main/examples/developer.mjs) in an `examples/` directory. Keep their original filenames. Run the commands below from your application directory.

For an Account API Client, set `CLOUDPRINT_CLIENT_ID` and `CLOUDPRINT_CLIENT_SECRET`. For a Developer Application, set `CLOUDPRINT_APP_CLIENT_ID`, `CLOUDPRINT_KEY_ID` and `CLOUDPRINT_PRIVATE_KEY_PATH`. The print example uses `CLOUDPRINT_ACCESS_TOKEN` if set. Otherwise it requests only the scopes required by the command. Errors include safe diagnostic fields.

| Command                                           | Additional inputs                                                                                                      |
| ------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| `node examples/print.mjs printers`                | None                                                                                                                   |
| `node examples/print.mjs status`                  | `CLOUDPRINT_JOB_ID`                                                                                                    |
| `node examples/print.mjs pdf`                     | `CLOUDPRINT_PDF` file path                                                                                             |
| `node examples/print.mjs zpl`                     | A printer that accepts the sample ZPL label                                                                            |
| `node examples/print.mjs url`                     | `CLOUDPRINT_DOCUMENT_URL`                                                                                              |
| `node examples/developer.mjs usage` or `accounts` | Developer Application credentials                                                                                      |
| `node examples/developer.mjs consent`             | `CLOUDPRINT_REDIRECT_URI`, `CLOUDPRINT_STATE`, `CLOUDPRINT_OUTPUT`                                                     |
| `node examples/developer.mjs callback`            | `CLOUDPRINT_CALLBACK_URL` and the saved `CLOUDPRINT_STATE`                                                             |
| `node examples/developer.mjs create`              | `CLOUDPRINT_CUSTOMER_ID`, `CLOUDPRINT_CUSTOMER_NAME`, `CLOUDPRINT_RETURN_URI`, `CLOUDPRINT_STATE`, `CLOUDPRINT_OUTPUT` |

For each print command, set `CLOUDPRINT_PRINTER_ID`. Printing and managed account creation require an explicit `CLOUDPRINT_IDEMPOTENCY_KEY` and `CLOUDPRINT_ALLOW_WRITES=yes`. Enable writes only for the intended command. Generate a fresh state with `generateState()`, save it privately, and consume it once on callback. The developer example requests printer discovery only. Use a new private file path in `CLOUDPRINT_OUTPUT` for the consent or invitation URL. Preserve all original creation inputs if you need to recover the same invitation.
