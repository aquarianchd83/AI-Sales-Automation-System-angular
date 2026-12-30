/** PlatformWhatsAppSettingsDto - the number the platform sends tenant notices from. The access token is never returned, only a hint. */
export interface PlatformWhatsAppSettings {
  enabled: boolean;
  phoneNumberId: string;
  whatsAppBusinessAccountId: string;
  hasAccessToken: boolean;
  accessTokenHint: string | null;
  apiVersion: string;
  apiBaseUrl: string;
  /** Switched on with a phone number id and a token. */
  isConfigured: boolean;
  /** Configured and has a business account id - what pushing templates to Meta needs. */
  canManageTemplates: boolean;
  /** A Meta App Secret is stored for this number's webhooks (otherwise the shared WhatsApp:AppSecret is used). */
  hasAppSecret?: boolean;
  appSecretHint?: string | null;
  /** The number itself (+91...), for the "message us first" link on Tenant Conversations. Verify fills it in. */
  displayPhoneNumber?: string;
  /** Which saved number the platform sends from. The fields above describe that one. */
  activeMode?: WhatsAppMode;
  /** Both saved numbers. Secrets only as "stored?" plus the last four characters. */
  test?: PlatformWhatsAppSlot;
  live?: PlatformWhatsAppSlot;
  /** The one "Connect with Meta" switch for both modes. On unless saved as off. */
  embeddedSignupEnabled?: boolean;
  /** Platform-wide web addresses (no trailing slash). Empty when not saved yet. */
  frontendUrl?: string;
  backendUrl?: string;
}

export type WhatsAppMode = 'test' | 'live';

/** One mode's saved number. */
export interface PlatformWhatsAppSlot {
  mode: WhatsAppMode;
  phoneNumberId: string;
  whatsAppBusinessAccountId: string;
  displayPhoneNumber: string;
  hasAccessToken: boolean;
  accessTokenHint: string | null;
  hasAppSecret: boolean;
  appSecretHint: string | null;
  /** Phone number id and access token saved - enough to send from this mode. */
  isSaved: boolean;
  /** This mode's Meta app. The secret and verify token only come back as "stored?" plus the last four characters. */
  metaAppId?: string;
  hasMetaAppSecret?: boolean;
  metaAppSecretHint?: string | null;
  embeddedSignupConfigId?: string;
  hasWebhookVerifyToken?: boolean;
  webhookVerifyTokenHint?: string | null;
  /** App id, app secret and config id saved - enough for tenants to use "Connect with Meta" through this mode's app. */
  isMetaAppSaved?: boolean;
}

/** accessToken: null keeps the stored one, '' clears it, anything else replaces it. */
export interface UpdatePlatformWhatsAppSettingsRequest {
  enabled: boolean;
  phoneNumberId: string;
  whatsAppBusinessAccountId: string;
  accessToken: string | null;
  apiVersion: string;
  apiBaseUrl: string;
  /** null keeps the stored one, '' clears it. */
  appSecret?: string | null;
  /** null keeps the stored one. */
  displayPhoneNumber?: string | null;
  /** Whose number this is. Omitted means the active mode. Only that mode's saved values change. */
  mode?: WhatsAppMode;
  /** This mode's Meta app. null keeps what is saved; for the two secrets '' clears them. */
  metaAppId?: string | null;
  metaAppSecret?: string | null;
  embeddedSignupConfigId?: string | null;
  webhookVerifyToken?: string | null;
  /** The one "Connect with Meta" switch for both modes. null keeps it. */
  embeddedSignupEnabled?: boolean | null;
  /** Platform-wide. null keeps the saved one, '' clears it. */
  frontendUrl?: string | null;
  backendUrl?: string | null;
}

export type PlatformTemplateStatus = 'Pending' | 'Approved' | 'Rejected';

/** PlatformMessageTemplateDto - one WhatsApp template per kind of tenant notice. */
export interface PlatformMessageTemplate {
  id: string;
  /** The notice this template carries, e.g. "PlanExpiring7". */
  eventKey: string;
  name: string;
  language: string;
  category: string;
  whatsAppTemplateName: string;
  status: PlatformTemplateStatus;
  bodyText: string;
  /** The wording it was seeded with - what "Restore default" brings back. */
  defaultBodyText: string;
  /** What {{Message}} looks like for this notice: the example Meta reviews and a test send shows. */
  sampleMessage: string;
  isActive: boolean;
  metaTemplateId: string | null;
  headerMediaAssetId: string | null;
  /** True once Meta holds the template WITH an image header; that is fixed at creation. */
  headerOnMeta: boolean;
  headerFileName: string | null;
  headerUrl: string | null;
  headerPreviewUrl: string | null;
  createdAt: string;
  updatedAt: string | null;
  /** Meta's rejected_reason code (e.g. INVALID_FORMAT) while the template is Rejected. */
  rejectionReason?: string | null;
  /** That reason in plain words, and what to change before syncing again. */
  rejectionTitle?: string | null;
  rejectionTip?: string | null;
  /** What Meta answered when the last sync tried to create or edit this template and failed. */
  lastSyncError?: string | null;
}

/** headerMediaAssetId: null keeps the current image; removeHeaderImage clears it. */
export interface UpdatePlatformMessageTemplateRequest {
  name: string;
  bodyText: string;
  isActive: boolean;
  headerMediaAssetId: string | null;
  removeHeaderImage: boolean;
}

export interface PlatformTemplateSyncResult {
  configured: boolean;
  note: string | null;
  created: number;
  updated: number;
  failures: string[];
  remoteCount: number;
  statusUpdated: number;
  /** Templates that had a Meta id but are not on the WhatsApp Business Account (deleted there, or the number moved to another account); sent again. */
  missingOnMeta?: number;
}

/** What a notice can fill in. Anything else in a body is refused by the server. */
export const PLATFORM_TEMPLATE_TOKENS = ['TenantName', 'Title', 'Message'] as const;
export type PlatformTemplateToken = (typeof PLATFORM_TEMPLATE_TOKENS)[number];

export const PLATFORM_TEMPLATE_TOKEN_HELP: Record<PlatformTemplateToken, string> = {
  TenantName: "The company's name",
  Title: "The notice's headline",
  Message: 'The details: amounts, dates, what to do',
};

/** Meta's limit for a template body. */
export const PLATFORM_TEMPLATE_MAX_BODY = 1024;

/** The sample values a preview shows, as the server sends them to Meta for review. */
export const PLATFORM_TEMPLATE_SAMPLE_TENANT = 'Acme Traders';
export const PLATFORM_TEMPLATE_SAMPLE_TITLE = 'Your plan renews soon';

/** Fills a body's {{Tokens}} with sample values, the way a notice would read to a tenant. */
export function renderTemplatePreview(body: string, sampleMessage: string): string {
  const values: Record<string, string> = {
    TenantName: PLATFORM_TEMPLATE_SAMPLE_TENANT,
    Title: PLATFORM_TEMPLATE_SAMPLE_TITLE,
    Message: sampleMessage,
  };
  return body.replace(/\{\{(\w+)\}\}/g, (whole, token: string) => values[token] ?? whole);
}

/** The tokens a body uses that a notice cannot fill. */
export function unknownTemplateTokens(body: string): string[] {
  const known = new Set<string>(PLATFORM_TEMPLATE_TOKENS);
  const found = new Set<string>();
  for (const match of body.matchAll(/\{\{(\w+)\}\}/g)) {
    if (!known.has(match[1])) {
      found.add(match[1]);
    }
  }
  return [...found];
}

/** Meta refuses a template that starts or ends with a variable. */
export function startsOrEndsWithToken(body: string): boolean {
  const trimmed = body.trim();
  return trimmed.startsWith('{{') || trimmed.endsWith('}}');
}

/** One place in the app whose saved keys can't be read. `module` ties it to a screen (platform-whatsapp, razorpay, email, sms, ai, storage, meta-ads, tenants, other). */
export interface SecretHealthItem {
  module: string;
  label: string;
  affects: string;
  count: number;
  keys: string[];
}

/** Whether the saved secrets (app secrets, tokens, API keys) can still be read by the server. */
export interface SecretHealth {
  unreadableCount: number;
  unreadableKeys: string[];
  keysFolderInsideApp: boolean;
  message: string;
  items?: SecretHealthItem[];
}

/** One line of the Meta setup checklist. group: 'auto' is read from what is saved (or from Meta); 'manual' is done inside Meta and ticked by the admin. */
export interface MetaSetupStep {
  id: string;
  group: 'auto' | 'manual';
  title: string;
  detail: string;
  status: 'done' | 'todo';
  metaUrl: string | null;
  canMarkDone: boolean;
  /** UTC time the line refers to (when Meta last called the webhook). */
  at: string | null;
}

export interface MetaSetupChecklist {
  mode: WhatsAppMode;
  /** UTC. */
  checkedAt: string;
  doneCount: number;
  totalCount: number;
  allDone: boolean;
  steps: MetaSetupStep[];
}
