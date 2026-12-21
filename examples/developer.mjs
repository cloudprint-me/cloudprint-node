import { readFile, writeFile } from "node:fs/promises";
import { CloudPrint, parseInstallationCallback } from "@cloudprint/sdk";
import { report, required, requireWritePermission } from "./common.mjs";

const action = process.argv[2];
if (!action || !["consent", "callback", "usage", "accounts", "create"].includes(action))
  throw new Error("Choose consent, callback, usage, accounts or create.");
if (action === "create") requireWritePermission();

const app = CloudPrint.application({
  clientId: required("CLOUDPRINT_APP_CLIENT_ID"),
  keyId: required("CLOUDPRINT_KEY_ID"),
  privateKey: await readFile(required("CLOUDPRINT_PRIVATE_KEY_PATH")),
});
/** @type {import("@cloudprint/sdk").Permission[]} */
const permissions = ["printers:read"];

async function main() {
  switch (action) {
    case "consent": {
      const url = app.authorizationUrl({
        redirectUri: required("CLOUDPRINT_REDIRECT_URI"),
        state: required("CLOUDPRINT_STATE"),
        permissions,
      });
      // Send this URL only to the customer whose session owns the saved state.
      await writeFile(required("CLOUDPRINT_OUTPUT"), url, { flag: "wx", mode: 0o600 });
      break;
    }
    case "callback": {
      const callback = parseInstallationCallback(
        new URL(required("CLOUDPRINT_CALLBACK_URL")).searchParams,
        required("CLOUDPRINT_STATE"),
      );
      if (callback.action === "cancelled") return;
      const identity = await app.installation(callback.installationId, { permissions }).me();
      console.log(identity.accountId, callback.installationId);
      break;
    }
    case "usage": {
      const usage = await app.usage();
      console.log(usage.period, usage.managedAccounts, usage.printJobs);
      break;
    }
    case "accounts":
      for await (const account of app.managedAccounts.iterate())
        console.log(account.relationshipId, account.status);
      break;
    case "create": {
      const path = required("CLOUDPRINT_OUTPUT");
      const account = await app.managedAccounts.create({
        name: required("CLOUDPRINT_CUSTOMER_NAME"),
        externalCustomerId: required("CLOUDPRINT_CUSTOMER_ID"),
        idempotencyKey: required("CLOUDPRINT_IDEMPOTENCY_KEY"),
        agentOnboarding: {
          returnUri: required("CLOUDPRINT_RETURN_URI"),
          state: required("CLOUDPRINT_STATE"),
        },
        permissions,
      });
      if (account.agentOnboardingUrl)
        await writeFile(path, account.agentOnboardingUrl, { flag: "wx", mode: 0o600 });
      console.log(
        account.relationshipId,
        account.installationId,
        account.cloudprintAccountId,
        account.agentEnrollmentId,
      );
    }
  }
}

await main().catch(report);
