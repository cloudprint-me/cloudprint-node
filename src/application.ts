import { z } from "zod";
import {
  type ApplicationOptions,
  type InstallationOptions,
  installationTokens,
  signer,
} from "./auth.js";
import { authorizationUrl, type Consent, type Onboarding, onboarding } from "./callbacks.js";
import { Http, jsonBody, type Request, type RequestOptions } from "./http.js";
import {
  check,
  key,
  type ListParams,
  origin,
  query,
  requestedPermissions,
  uuid,
  validText,
} from "./input.js";
import * as models from "./models.js";
import { paginated } from "./pagination.js";
import { type PrintClient, printing } from "./printing.js";

export interface CreateManagedAccount {
  externalCustomerId: string;
  name: string;
  permissions?: readonly models.Permission[];
  agentOnboarding: Onboarding;
  idempotencyKey: string;
}
export interface CreateInvitation {
  name?: string;
  replacesEnrollmentId?: string;
  agentOnboarding: Onboarding;
  idempotencyKey: string;
}
export interface AccountListParams extends ListParams {
  externalCustomerId?: string;
}

const partner = "/partner-api/v1";
const accounts = `${partner}/accounts`;

function accountPath(relationshipId: string) {
  return `${accounts}/${uuid(relationshipId)}`;
}

function matchesRelationship(relationshipId: string) {
  return (account: models.ManagedAccount) =>
    account.relationshipId.toLowerCase() === relationshipId.toLowerCase();
}

function matchesCustomer(externalCustomerId: string) {
  // ExternalCustomerReference trims ASCII spaces. Other Unicode whitespace is significant.
  const expected = externalCustomerId.replace(/^ +| +$/g, "");
  return (account: models.ManagedAccount) => account.externalCustomerId === expected;
}

function protectLink<T extends { agentOnboardingUrl: string | null }>(model: T): T {
  if (model.agentOnboardingUrl)
    Object.defineProperty(model, "agentOnboardingUrl", { enumerable: false });
  return model;
}

export function application(options: ApplicationOptions) {
  const { clientId } = options;
  const http = new Http(options);
  const accountOrigin = origin(options.accountUrl ?? "https://my.cloudprint.me", true);
  const sign = signer(options);

  function send<T>(req: Request, schema: z.ZodType<T>, opts?: RequestOptions): Promise<T> {
    return http.run(opts, async (op) => http.send(op, req, schema, await sign(partner, op)));
  }
  async function change(
    relationshipId: string,
    action: "suspend" | "resume" | "close",
    opts?: RequestOptions,
  ): Promise<models.ManagedAccount> {
    return send(
      { method: "POST", path: `${accountPath(relationshipId)}/${action}` },
      models.account.refine(matchesRelationship(relationshipId)).transform(protectLink),
      opts,
    );
  }

  return {
    authorizationUrl(input: Consent): string {
      return authorizationUrl(accountOrigin, clientId, input);
    },
    /** Keep this client for subsequent requests in the same authorization context. */
    installation(
      installationId: string,
      options: InstallationOptions = {},
    ): PrintClient<models.InstallationToken> {
      return printing(http, installationTokens(http, sign, installationId, options));
    },
    async usage(period?: string, opts?: RequestOptions): Promise<models.Usage> {
      check(
        period === undefined || models.usage.shape.period.safeParse(period).success,
        "Expected YYYY-MM.",
      );
      return send(
        { path: `${partner}/usage${period ? `?period=${period}` : ""}` },
        models.usage.refine((value) => period === undefined || value.period === period),
        opts,
      );
    },
    managedAccounts: {
      async create(
        input: CreateManagedAccount,
        opts?: RequestOptions,
      ): Promise<models.ManagedAccount> {
        const { externalCustomerId, name, agentOnboarding, idempotencyKey } = input;
        check(validText(externalCustomerId, 160), "Invalid external customer ID.");
        check(validText(name, 120), "Invalid managed account name.");
        const body = jsonBody({
          externalCustomerId,
          name,
          permissions: requestedPermissions(input, "permissions"),
          agentOnboarding: onboarding(agentOnboarding),
        });
        return send(
          { method: "POST", path: accounts, idempotencyKey: key(idempotencyKey, 200), body },
          models.account.refine(matchesCustomer(externalCustomerId)).transform(protectLink),
          opts,
        );
      },
      ...paginated<models.ManagedAccountView, AccountListParams>(async (params = {}, opts) => {
        if (params.cursor != null) uuid(params.cursor);
        const { externalCustomerId } = params;
        const path = accounts + query(params, externalCustomerId);
        const page = models.page("data", models.accountView.transform(protectLink));
        if (externalCustomerId === undefined) return send({ path }, page, opts);
        const matches = matchesCustomer(externalCustomerId);
        return send(
          { path },
          page.refine(
            ({ items, nextCursor }) =>
              nextCursor === null && items.length <= 1 && items.every(matches),
          ),
          opts,
        );
      }),
      async get(relationshipId: string, opts?: RequestOptions): Promise<models.ManagedAccountView> {
        return send(
          { path: accountPath(relationshipId) },
          models.accountView.refine(matchesRelationship(relationshipId)).transform(protectLink),
          opts,
        );
      },
      suspend(relationshipId: string, opts?: RequestOptions): Promise<models.ManagedAccount> {
        return change(relationshipId, "suspend", opts);
      },
      resume(relationshipId: string, opts?: RequestOptions): Promise<models.ManagedAccount> {
        return change(relationshipId, "resume", opts);
      },
      close(relationshipId: string, opts?: RequestOptions): Promise<models.ManagedAccount> {
        return change(relationshipId, "close", opts);
      },
      invitations(relationshipId: string) {
        const path = `${accountPath(relationshipId)}/agent-enrollments`;
        return {
          async create(input: CreateInvitation, opts?: RequestOptions): Promise<models.Invitation> {
            const { name, replacesEnrollmentId, agentOnboarding, idempotencyKey } = input;
            check(name === undefined || validText(name, 255), "Invalid invitation name.");
            const body = jsonBody({
              name,
              agentOnboarding: onboarding(agentOnboarding),
              replacesEnrollmentId:
                replacesEnrollmentId === undefined ? undefined : uuid(replacesEnrollmentId),
            });
            return send(
              { method: "POST", path, idempotencyKey: key(idempotencyKey, 200), body },
              models.invitation.transform(protectLink),
              opts,
            );
          },
          ...paginated<models.Enrollment>(async (params = {}, opts) => {
            return send(
              { path: path + query(params) },
              models.page("data", models.enrollment),
              opts,
            );
          }),
          async get(enrollmentId: string, opts?: RequestOptions): Promise<models.Enrollment> {
            const id = uuid(enrollmentId);
            return send(
              { path: `${path}/${id}` },
              models.enrollment.refine((e) => e.agentEnrollmentId.toLowerCase() === id),
              opts,
            );
          },
          async revoke(enrollmentId: string, opts?: RequestOptions): Promise<void> {
            return send(
              { method: "DELETE", path: `${path}/${uuid(enrollmentId)}` },
              z.undefined(),
              opts,
            );
          },
        };
      },
      agents(relationshipId: string) {
        const path = `${accountPath(relationshipId)}/agents`;
        return {
          ...paginated<models.ManagedAgent>(async (params = {}, opts) => {
            return send(
              { path: path + query(params) },
              models.page("data", models.managedAgent),
              opts,
            );
          }),
          async revoke(agentId: string, opts?: RequestOptions): Promise<void> {
            return send(
              { method: "DELETE", path: `${path}/${uuid(agentId)}` },
              z.undefined(),
              opts,
            );
          },
        };
      },
    },
  };
}

export type ApplicationClient = ReturnType<typeof application>;
