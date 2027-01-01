/**
 * TenantWhatsAppConfigDto. Same masking convention as SettingItem: secrets (accessToken, appSecret,
 * webhookVerifyToken) never round-trip — `hasAccessToken`/`hasAppSecret`/`hasWebhookVerifyToken` are
 * the only signal of what's stored. `appId` isn't a secret, so it round-trips in full.
 *
 * `hasWebhookVerifyToken` and `appId` are both stored for record-keeping/a future per-tenant-App
 * architecture — neither is what the backend's webhook routing actually keys off today (Meta
 * subscribes per-App, one shared platform Meta App under BYO-WABA, not per-WABA — see Configuration
 * → WhatsApp for the platform-global App this still runs through regardless of what's saved here).
 */
export interface TenantWhatsAppConfig {
  phoneNumberId: string | null;
  whatsAppBusinessAccountId: string | null;
  hasAccessToken: boolean;
  hasAppSecret: boolean;
  apiVersion: string | null;
  apiBaseUrl: string | null;
  isConnected: boolean;
  hasWebhookVerifyToken: boolean;
  appId: string | null;
  /** When Meta last confirmed these credentials reach the phone number ("Verify connection"). Null: never
   * verified since the last save, or the last attempt failed. Every save clears it. */
  verifiedAtUtc?: string | null;
  /** Meta's reason the last verification failed. */
  verificationError?: string | null;
  /** The number and display name as Meta reported them on a successful verification. */
  verifiedDisplayPhoneNumber?: string | null;
  verifiedName?: string | null;
  /** How the tenant chose to connect. Null: not chosen yet (connections saved before this existed) - read as Automatic. */
  connectionMode?: WhatsAppConnectionMode | null;
  /** Set when the number works but WhatsApp could not be told to send delivery updates and replies to AiSaarthi. Cleared by a later successful Verify or by a save. */
  webhookWarning?: string | null;
}

/** "Automatic" is Connect with Meta; "Manual" is entering the details by hand. */
export type WhatsAppConnectionMode = 'Automatic' | 'Manual';

/** What the screen shows when the tenant has not chosen yet. */
export const DEFAULT_WHATSAPP_CONNECTION_MODE: WhatsAppConnectionMode = 'Automatic';

/** Saved, and confirmed live by Meta since. */
export function isWhatsAppVerified(config: TenantWhatsAppConfig | null | undefined): boolean {
  return !!config?.isConnected && !!config.verifiedAtUtc;
}

/** TenantWhatsAppNumberDto - the WhatsApp number the tenant gave for its customers to message (null: none yet). Just
 * the number; connecting it to WhatsApp is the separate connection form. */
export interface TenantWhatsAppNumber {
  whatsAppNumber: string | null;
}

/** UpdateTenantWhatsAppConfigRequest — accessToken/appSecret/webhookVerifyToken null (omitted)
 * leaves the stored value unchanged; empty string explicitly clears it. `appId` isn't a secret and
 * follows the plainer "blank leaves it unchanged" convention apiVersion/apiBaseUrl already use —
 * there's no way to clear it back to null through this request. */
export interface UpdateTenantWhatsAppConfigRequest {
  phoneNumberId: string;
  whatsAppBusinessAccountId: string;
  accessToken?: string | null;
  appSecret?: string | null;
  apiVersion?: string | null;
  apiBaseUrl?: string | null;
  webhookVerifyToken?: string | null;
  appId?: string | null;
  /** Saved with the connection; omitted by hosts that do not choose one (the Platform Admin Console). */
  connectionMode?: WhatsAppConnectionMode | null;
}

/** TenantWhatsAppCategoryChargeDto — one template category's share. `category` is a TemplateCategory
 * name (Marketing/Utility/Authentication). */
export interface TenantWhatsAppCategoryCharge {
  category: string;
  messages: number;
  ratePerMessageUsd: number;
  estimatedCostUsd: number;
  estimatedCostLocal: number;
}

/** TenantWhatsAppChargesDto. `messagesSent` is every message this month (what the plan allowance counts);
 * `billableMessages` is the template sends Meta charges for — an inbound message or a free-form session
 * reply costs nothing, which is why the two differ. */
export interface TenantWhatsAppCharges {
  messagesSent: number;
  billableMessages: number;
  freeMessages: number;
  estimatedCostUsd: number;
  estimatedCostLocal: number;
  byCategory: TenantWhatsAppCategoryCharge[];
}

/** TenantLeadDiscoveryChargesDto — the current-month half of GET /lead-discovery/spend. */
export interface TenantLeadDiscoveryCharges {
  runs: number;
  leadsSaved: number;
  estimatedCostUsd: number;
  estimatedCostLocal: number;
}

/** TenantChargesDto (GET /tenant-settings/charges) — this calendar month's usage charges: WhatsApp
 * sending plus lead discovery, excluding the plan subscription fee. Every figure is an ESTIMATE priced
 * from hand-maintained rate tables, so any screen showing these must say so rather than implying a bill. */
export interface TenantCharges {
  currencyCode: string;
  currencySymbol: string;
  periodStartUtc: string;
  whatsApp: TenantWhatsAppCharges;
  leadDiscovery: TenantLeadDiscoveryCharges;
  totalEstimatedCostUsd: number;
  totalEstimatedCostLocal: number;
}

/**
 * TenantSettingItemDto — one tenant-overridable Campaigns/Media/Messaging/Ai tuning key (see the
 * backend's AppSettingDefinition.IsTenantOverridable doc comment for exactly which keys and why).
 * Nothing here is a secret, so every value round-trips in full — `effectiveValue` is what this tenant
 * is actually running with (== `overrideValue` when set, else == `globalValue`).
 */
export interface TenantSettingItem {
  key: string;
  category: string;
  isList: boolean;
  description: string | null;
  globalValue: string;
  overrideValue: string | null;
  effectiveValue: string;
  /** When present the value must be one of these, so the screen offers a dropdown. */
  options?: string[] | null;
}

export interface TenantSettingCategory {
  category: string;
  items: TenantSettingItem[];
}

/** UpdateTenantSettingsRequest — only the keys present are changed; a present key with a null/blank
 * value clears that override, reverting the tenant to the platform default for it. */
export interface UpdateTenantSettingsRequest {
  values: Record<string, string | null>;
}

/** TenantMessageUsageDto — how much of this calendar month's WhatsApp message quota the tenant has
 * used. maxMessagesPerMonth is null when the tenant has no plan yet (still on trial) and means
 * unlimited, not zero. */
export interface TenantMessageUsage {
  messagesSentThisMonth: number;
  maxMessagesPerMonth: number | null;
}

/** GET /tenant-settings/whatsapp/payment-status - whether Meta shows a payment method on the WhatsApp Business Account. */
export interface WhatsAppPaymentStatus {
  status: 'Confirmed' | 'NotConfirmed';
  message: string;
}

/** GET/POST .../whatsapp/display-name - the business name customers see on WhatsApp and where Meta's approval stands. */
export interface WhatsAppDisplayName {
  state: 'Approved' | 'Pending' | 'Declined' | 'NotSet' | 'Unavailable';
  displayPhoneNumber: string | null;
  currentName: string | null;
  requestedName: string | null;
  message: string;
  canRequest: boolean;
}
