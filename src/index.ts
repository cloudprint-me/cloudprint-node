import { application } from "./application.js";
import { type AccountOptions, accountTokens } from "./auth.js";
import { downloads } from "./downloads.js";
import { Http } from "./http.js";
import type { OAuthToken } from "./models.js";
import { bearer, type PrintClient, printing } from "./printing.js";

function account(options: AccountOptions): PrintClient<OAuthToken> {
  const http = new Http(options);
  return printing(http, accountTokens(http, options));
}

export const CloudPrint = { account, bearer, application, downloads };

export type {
  ApplicationClient,
  AccountListParams,
  CreateInvitation,
  CreateManagedAccount,
} from "./application.js";
export type {
  AccountOptions,
  ApplicationOptions,
  InstallationOptions,
  RS256Signer,
} from "./auth.js";
export { generateState, parseInstallationCallback, parseOnboardingCallback } from "./callbacks.js";
export type { Consent, InstallationCallback, Onboarding, OnboardingCallback } from "./callbacks.js";
export type { DownloadClient } from "./downloads.js";
export * from "./errors.js";
export type { Upload } from "./files.js";
export type { ClientOptions, RequestOptions } from "./http.js";
export type { Fetch } from "./transport.js";
export type { ListParams } from "./input.js";
export type {
  Agent,
  ClientContext,
  Enrollment,
  InstallationToken,
  Installer,
  Invitation,
  ManagedAccount,
  ManagedAccountView,
  ManagedAgent,
  OAuthToken,
  Page,
  Permission,
  PrintJob,
  PrintJobStatus,
  PrintOptions,
  Printer,
  PrinterCapabilities,
  PrinterEndpoint,
  PrinterStatusEvidence,
  RawLanguage,
  Release,
  ReleaseCatalog,
  UploadedDocument,
  Usage,
} from "./models.js";
export { isTerminal, isReadyToPrint } from "./models.js";
export type {
  Base64Print,
  BearerClient,
  BearerOptions,
  DocumentPrint,
  FilePrint,
  PrintClient,
  PrintRequest,
  UrlPrint,
} from "./printing.js";
