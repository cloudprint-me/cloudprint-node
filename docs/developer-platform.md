# Developer Platform and Managed Accounts

[Install the SDK](https://github.com/cloudprint-me/cloudprint-node#install) on your server. To print for a customer, connect an existing account with consent or provision a managed account. Both flows give you an installation ID. Once you verify its owner, use the installation client with the [printing methods](https://github.com/cloudprint-me/cloudprint-node/blob/main/docs/printing.md).

## Create an application

Create a Developer Application, register each exact callback URI, declare permissions and add your RSA public key in the [Developer Portal](https://developer.cloudprint.me). Keep the corresponding private key in your backend. Use an RSA key of at least 2048 bits. For rotation, register the new public key, switch the application to its new key ID and private key, then revoke the old key.

```js
import { readFile } from "node:fs/promises";
import {
  CloudPrint,
  generateState,
  isReadyToPrint,
  parseInstallationCallback,
  parseOnboardingCallback,
} from "@cloudprint/sdk";

const { CLOUDPRINT_APP_CLIENT_ID, CLOUDPRINT_KEY_ID, CLOUDPRINT_PRIVATE_KEY_PATH } = process.env;
if (!CLOUDPRINT_APP_CLIENT_ID || !CLOUDPRINT_KEY_ID || !CLOUDPRINT_PRIVATE_KEY_PATH) {
  throw new Error("Set the application credentials and private key path");
}
const app = CloudPrint.application({
  clientId: CLOUDPRINT_APP_CLIENT_ID,
  keyId: CLOUDPRINT_KEY_ID,
  privateKey: await readFile(CLOUDPRINT_PRIVATE_KEY_PATH),
});
/** @type {import("@cloudprint/sdk").Permission[]} */
const permissions = ["printers:read", "documents:write", "print_jobs:write", "print_jobs:read"];
```

The SDK signs a fresh RS256 assertion with a random `jti` for each management request and each installation token exchange. The SDK sets the audience for the management API or the specific installation token endpoint and limits each assertion to 120 seconds. Keep the server clock synchronized.

### Connect a customer's existing account

Start in the signed-in customer's session. Generate a fresh state, save it with the tenant, browser session, permissions and expiry, then redirect the browser to the consent URL.

```js
const state = generateState();
const consentUrl = app.authorizationUrl({
  redirectUri: "https://shop.example/cloudprint/installation",
  state,
  permissions,
});
```

Use HTTPS, except for local consent tests on `http://localhost`, `http://127.0.0.1` or `http://[::1]`. Match the registered port, path and query exactly. Use the original query parameters so duplicate values remain detectable. Load the expected state from your session store and consume it atomically once. The SDK checks the value. Your session store must prevent reuse.

```js
/** @param {string} callbackUrl @param {string} savedState */
async function finishConsent(callbackUrl, savedState) {
  const result = parseInstallationCallback(new URL(callbackUrl).searchParams, savedState);
  if (result.action === "cancelled") return null;
  const print = app.installation(result.installationId, { permissions });
  const identity = await print.me();
  if (identity.installationId !== result.installationId) throw new Error("Installation mismatch");
  return { installationId: result.installationId, accountId: identity.accountId };
}
```

Verify the account against your tenant before saving the mapping. Resolve IDs from your trusted store on later requests. Never let a browser choose an installation to print through. Use `app.installation(installationId, { expectedAccountId: accountId, permissions })` for subsequent work.

A grant returns `installed`. To expand access, declare the additional permissions and repeat consent with a new state. Approval can return `permissions_updated`. Requesting fewer permissions at consent keeps the previous grant. Customers can reduce or revoke access in CloudPrint. Discard clients after permission changes. A suspended installation must resume before fresh tokens can be issued. Reinstallation after revocation creates a new ID.

### Managed Accounts

Use [Managed Accounts](https://cloudprint.me/docs/developer-platform/managed-accounts/) when your application provisions CloudPrint for customers. Use a stable customer ID unique within your application. Prepare the operation once and persist the **whole request** before sending. Use a fresh state per invitation and a separate idempotency key per intended operation. Register the exact HTTPS return URI without `result`, `agent_id` or `state` query parameters. For local onboarding tests you can register HTTP callbacks on `localhost` or `127.0.0.1`.

```js
const accounts = app.managedAccounts;
const returnUri = "https://shop.example/cloudprint/computer";
const provision = {
  externalCustomerId: "store-42",
  name: "Store 42",
  permissions,
  agentOnboarding: { returnUri, state: generateState() },
  idempotencyKey: "store-42-provision-v1",
};

if (process.env.CLOUDPRINT_ALLOW_WRITES !== "yes") throw new Error("Write blocked");
const account = await accounts.create(provision);
const { relationshipId, installationId, agentEnrollmentId, cloudprintAccountId } = account;
const setupUrl = account.agentOnboardingUrl;
```

Save the relationship ID for administration, installation and account IDs for printing, and enrollment ID for this invitation. Open the complete `setupUrl` unchanged, including its fragment. Keep it secret. If relaying it through your UI, set `Cache-Control: private, no-store`. Ordinary reads return a null link. Recover a lost creation response by resending the exact request including the original key and state. Find an existing relationship with `accounts.list({ externalCustomerId: "store-42" })` without a cursor.

To invite another computer, continue in the same script with the same write guard. To replace a pending invitation, also pass `replacesEnrollmentId`. Save this operation before submission too.

```js
const invitations = accounts.invitations(relationshipId);
const inviteRequest = {
  name: "Warehouse desk",
  agentOnboarding: { returnUri, state: generateState() },
  idempotencyKey: "store-42-warehouse-v1",
};
if (process.env.CLOUDPRINT_ALLOW_WRITES !== "yes") throw new Error("Write blocked");
const invite = await invitations.create(inviteRequest);
const nextSetupUrl = invite.agentOnboardingUrl;
```

Consume the stored state once on return. Match the exact enrollment to the returned agent. Use the saved relationship and enrollment IDs, including for the initial invitation. A heartbeat can complete onboarding before any printer is available.

```js
/**
 * @param {string} callbackUrl
 * @param {string} savedState
 * @param {string} relationshipId
 * @param {string} enrollmentId
 */
async function finishSetup(callbackUrl, savedState, relationshipId, enrollmentId) {
  const result = parseOnboardingCallback(new URL(callbackUrl).searchParams, savedState);
  if (result.result === "expired") return null;

  const enrollment = await accounts.invitations(relationshipId).get(enrollmentId);
  if (enrollment.status !== "claimed" || enrollment.agentId !== result.agentId) return null;
  const current = await accounts.get(relationshipId);
  if (!current.installationId || !isReadyToPrint(current)) return null;

  const print = app.installation(current.installationId, {
    expectedAccountId: current.cloudprintAccountId,
    permissions,
  });
  const agents = await accounts.agents(relationshipId).list();
  const printers = await print.printers.list();
  return { agents, printers };
}
```

Follow cursors and select a printer whose status and agent status are both `online`. For polling, check the exact invitation every few seconds. Its status is `pending`, `claimed`, `expired` or `revoked`. An expired invitation needs a new request. `isReadyToPrint` requires an active relationship, an online agent and an online printer. Account health alone cannot identify the computer that claimed a specific link.

## Sign with a KMS or HSM

Pass a `signer` instead of `privateKey` to keep key material outside your process. The SDK prepares the protected header, claims and fresh `jti`. Your adapter receives the exact signing bytes and an `AbortSignal`. Ask the provider for RSASSA-PKCS1-v1_5 with SHA-256 using a registered RSA key of at least 2048 bits. Hash exactly once. Return the raw signature as a `Uint8Array` or `Buffer`. Decode Base64 first if your provider returns text. Never log the input or signature.

```ts
import { CloudPrint, type RS256Signer } from "@cloudprint/sdk";

export function application(clientId: string, keyId: string, signWithKms: RS256Signer) {
  return CloudPrint.application({
    clientId,
    keyId,
    signer: (bytes, signal) => signWithKms(bytes, signal),
  });
}
```
