import { z } from "zod";
import { contract } from "./contract.js";

export const permission = z.enum(contract.permissions);
export type Permission = z.infer<typeof permission>;

export const id = z
  .string()
  .regex(/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i);
const text = z.string();
const nullableText = text.nullable();
const count = z.int().nonnegative();
const flag = z.boolean();
export const rawLanguage = z.enum(contract.languages);
export type RawLanguage = z.infer<typeof rawLanguage>;
const documentFields = {
  documentFormat: z.enum(contract.formats),
  documentRawLanguage: rawLanguage.nullable(),
};
export const document = z.object({
  documentId: id,
  originalFilename: text,
  mimeType: text,
  ...documentFields,
  sizeBytes: count,
});
export type UploadedDocument = z.infer<typeof document>;

const orientation = z.enum(contract.orientation);
const dimension = z.number().min(1).max(2000).nullable();
const offset = z.number().min(-2000).max(2000);
const margin = z.number().min(0).max(2000);
const settings = z.object({
  copies: z.int().min(1).max(99),
  intent: z.enum(contract.intents),
  colorMode: z.enum(contract.color),
  duplexMode: z.enum(contract.duplex),
  mediaWidthMm: dimension,
  mediaHeightMm: dimension,
  dpi: z.int().min(72).max(2400).nullable(),
  scaleMode: z.enum(contract.scale),
  orientation,
  offsetXMm: offset,
  offsetYMm: offset,
  marginTopMm: margin,
  marginRightMm: margin,
  marginBottomMm: margin,
  marginLeftMm: margin,
});
export const printOptions = settings.partial().strict();
export type PrintOptions = z.infer<typeof printOptions>;
export const job = settings.extend({
  printJobId: id,
  documentId: id,
  documentMimeType: text,
  ...documentFields,
  printerId: id,
  status: z.enum(contract.statuses),
  createdAt: text,
  reservedAt: nullableText,
  startedAt: nullableText,
  completedAt: nullableText,
  failureReason: nullableText,
});
export type PrintJob = z.infer<typeof job>;
export type PrintJobStatus = PrintJob["status"];
export function isTerminal(status: PrintJobStatus): boolean {
  return status === "printed" || status === "failed" || status === "cancelled";
}

const agentStatus = z.enum(["online", "offline", "revoked"]);
const agentFields = {
  agentId: id,
  name: text,
  status: agentStatus,
  agentInstanceId: nullableText,
  hostname: nullableText,
  version: nullableText,
  lastSeenAt: nullableText,
};
export const agent = z.object({
  ...agentFields,
  buildFlavor: z.enum(["standard", "windows7-legacy"]),
  update: z.object({
    status: z.enum(["up_to_date", "available", "required", "unknown"]),
    currentVersion: nullableText,
    latestVersion: nullableText,
    latestUpdateVersion: nullableText.optional(),
    latestCommit: nullableText.optional(),
    minimumSupportedVersion: nullableText,
    channel: text,
    required: flag,
  }),
});
export type Agent = z.infer<typeof agent>;

const size = { widthMm: z.number(), heightMm: z.number() };
const capabilities = z.object({
  backend: z.enum(["cups", "windows_native", "simulate"]),
  languageProfiles: z.array(
    z.object({
      language: rawLanguage,
      version: nullableText,
      supportedCommands: text.array(),
      maxBitmapWidthDots: count.nullable(),
      maxBitmapHeightDots: count.nullable(),
      compressionModes: text.array(),
      codepage: nullableText,
    }),
  ),
  supportsCustomMedia: flag,
  supportsOrientation: flag,
  supportsCopies: flag,
  supportsDuplex: flag,
  supportsColor: flag,
  supportsScaling: flag,
  supportsOffsets: flag,
  supportsPrintableArea: flag,
  supportedDpi: count.array(),
  supportedMediaSizes: z.object(size).array(),
  supportedFeedTypes: text.array(),
  darknessMin: z.int().nullable(),
  darknessMax: z.int().nullable(),
  speedMin: z.int().nullable(),
  speedMax: z.int().nullable(),
});
export type PrinterCapabilities = z.infer<typeof capabilities>;
const endpoint = z.object({
  systemPrintAvailable: flag,
  rawPassthroughAvailable: flag,
  configurationIssue: z.literal("interactive_output_port").nullable(),
  os: nullableText,
  driverName: nullableText,
  portName: nullableText,
  printProcessor: nullableText,
  dataType: nullableText,
  connectionType: nullableText,
  defaultMediaProfileId: nullableText,
  defaultMediaProfile: z
    .object({
      ...size,
      dpi: count,
      orientation,
      feedType: nullableText,
      darkness: z.int().nullable(),
      speed: z.int().nullable(),
    })
    .nullable(),
});
export type PrinterEndpoint = z.infer<typeof endpoint>;
const evidence = z.object({
  source: z.enum(["unknown", "configured", "cups_ipp", "windows_spooler"]),
  reasons: z.array(
    z.enum([
      "configured_offline",
      "door_open",
      "error",
      "no_toner",
      "not_accepting_jobs",
      "offline",
      "out_of_memory",
      "output_bin_full",
      "page_punt",
      "paper_jam",
      "paper_out",
      "paper_problem",
      "paused",
      "pending_deletion",
      "server_unknown",
      "stopped",
      "unavailable",
      "user_intervention",
      "work_offline",
    ]),
  ),
  acceptingJobs: flag.nullish(),
  queuedJobs: count.nullish(),
});
export type PrinterStatusEvidence = z.infer<typeof evidence>;
export const printer = z.object({
  printerId: id,
  agentId: id,
  localIdentifier: text,
  name: text,
  status: z.enum(["online", "offline", "unknown"]),
  lastSeenAt: nullableText,
  agentName: nullableText,
  agentHostname: nullableText,
  agentStatus: agentStatus.nullable(),
  agentLastSeenAt: nullableText,
  capabilities,
  endpoint,
  statusEvidence: evidence,
});
export type Printer = z.infer<typeof printer>;

const identity = { accountId: id, accountName: text };
export const context = z.discriminatedUnion("authorizationMode", [
  z.object({
    ...identity,
    authorizationMode: z.literal("client_credentials"),
    installationId: z.null(),
    clientAppId: id.nullable(),
    clientAppName: nullableText,
    scopes: permission.array(),
  }),
  z.object({
    ...identity,
    authorizationMode: z.literal("app_installation"),
    installationId: id,
    applicationId: id.nullable(),
    applicationName: nullableText,
    permissions: permission.array(),
  }),
]);
export type ClientContext = z.infer<typeof context>;

export const accessToken = text.regex(/^[A-Za-z0-9._~+/-]+=*$/);
const bearer = z.object({
  tokenType: z.literal("Bearer"),
  accessToken,
  expiresIn: z.int().positive(),
});
export const oauthToken = bearer.extend({
  scope: text.refine((value) =>
    value.split(" ").every((item) => permission.safeParse(item).success),
  ),
});
export type OAuthToken = Readonly<z.infer<typeof oauthToken>>;
export const installationToken = bearer.extend({
  installationId: id,
  accountId: id,
  permissions: permission.array().nonempty().readonly(),
});
export type InstallationToken = Readonly<z.infer<typeof installationToken>>;

const invitationUrl = text.regex(/^https:\/\/[^\s]+#token=[^\s]+$/);
export const account = z.object({
  relationshipId: id,
  developerAccountId: id,
  cloudprintAccountId: id,
  externalCustomerId: text,
  name: text,
  applicationId: id,
  installationId: id.nullable(),
  agentEnrollmentId: id.nullable(),
  agentOnboardingExpiresAt: nullableText,
  agentOnboardingUrl: invitationUrl.nullable(),
  onboardingStatus: z.enum(["provisioning", "waiting_for_agent", "ready", "failed"]),
  status: z.enum(["provisioning", "active", "suspended", "closed"]),
  createdAt: text,
  updatedAt: text,
});
export type ManagedAccount = z.infer<typeof account>;
export const accountView = account.extend({
  health: z.object({
    agentCount: count,
    onlineAgentCount: count,
    printerCount: count,
    onlinePrinterCount: count,
    lastSeenAt: nullableText,
  }),
});
export type ManagedAccountView = z.infer<typeof accountView>;
export function isReadyToPrint({ status, health }: ManagedAccountView): boolean {
  return status === "active" && health.onlineAgentCount > 0 && health.onlinePrinterCount > 0;
}
export const invitation = z.object({
  agentEnrollmentId: id,
  expiresAt: text,
  agentOnboardingUrl: invitationUrl,
  status: z.literal("pending"),
});
export type Invitation = z.infer<typeof invitation>;
export const enrollment = z.object({
  agentEnrollmentId: id,
  name: text,
  status: z.enum(["pending", "claimed", "expired", "revoked"]),
  expiresAt: text,
  createdAt: text,
  agentId: id.nullable(),
  claimedAt: nullableText,
  revokedAt: nullableText,
});
export type Enrollment = z.infer<typeof enrollment>;
export const managedAgent = z.object({
  ...agentFields,
  createdAt: nullableText,
  revokedAt: nullableText,
});
export type ManagedAgent = z.infer<typeof managedAgent>;
export const usage = z.object({
  period: text.regex(/^\d{4}-(0[1-9]|1[0-2])$/),
  startsAt: text,
  endsAt: text,
  managedAccounts: count,
  activeAgents: count,
  printJobs: count,
});
export type Usage = z.infer<typeof usage>;

const installer = z.object({
  filename: text,
  platform: z.enum(["macos", "windows", "windows7", "linux"]),
  architecture: text,
  format: text,
  sizeBytes: count.positive(),
  sha256: text.regex(/^[a-f0-9]{64}$/),
  supportsBrowserLaunch: flag.optional(),
  compatibilityAlias: flag.optional(),
  downloadUrl: text,
});
export type Installer = z.infer<typeof installer>;
export const catalog = z.object({
  available: flag,
  channel: nullableText,
  unavailableReason: nullableText.optional(),
  releases: z.array(
    z.object({
      version: text,
      channel: text,
      publishedAt: nullableText,
      installers: installer.array(),
    }),
  ),
});
export type ReleaseCatalog = z.infer<typeof catalog>;
export type Release = ReleaseCatalog["releases"][number];

export interface Page<T> {
  items: T[];
  nextCursor: string | null;
}

export function page<T>(
  key: "agents" | "printers" | "printJobs" | "data",
  item: z.ZodType<T>,
): z.ZodType<Page<T>> {
  return z.preprocess(
    (value) => {
      if (!value || typeof value !== "object") return value;
      const record = value as Record<string, unknown>;
      return { items: record[key], nextCursor: record.nextCursor };
    },
    z.object({ items: item.array(), nextCursor: text.min(1).nullable() }),
  );
}
