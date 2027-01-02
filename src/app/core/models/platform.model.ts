import { QuotaType } from './billing.model';
import { PlatformFeature } from './wallet.model';
import { AppRole } from './user.model';

/**
 * The Platform Admin Console (backend `Platform*Controller`s under `/api/v1/platform/*`, plus
 * `/api/v1/announcements`) is PlatformSuperAdmin-only — verified against a running instance's
 * `/swagger/v1/swagger.json` and by exercising every endpoint live while building this module.
 */
export const PLATFORM_ADMIN_ROLES: string[] = [AppRole.PlatformSuperAdmin];

/** TenantStatus — plain int enum, not a string (verified from a live response, e.g. `"status":0`). */
export enum TenantStatus {
  Trial = 0,
  Active = 1,
  Suspended = 2,
  Cancelled = 3,
  /** Operator-initiated terminal state (the Tenants screen's Delete action) — distinct from
   * Cancelled (customer-initiated). Never a physical delete of the tenant's data. */
  Deleted = 4,
}

export const TENANT_STATUS_LABELS: Record<TenantStatus, string> = {
  [TenantStatus.Trial]: 'Trial',
  [TenantStatus.Active]: 'Active',
  [TenantStatus.Suspended]: 'Suspended',
  [TenantStatus.Cancelled]: 'Cancelled',
  [TenantStatus.Deleted]: 'Deleted',
};

/** SubscriptionStatus — mirrors Stripe's own vocabulary, collapsed to four values. */
export enum SubscriptionStatus {
  Trialing = 0,
  Active = 1,
  PastDue = 2,
  Canceled = 3,
}

export const SUBSCRIPTION_STATUS_LABELS: Record<SubscriptionStatus, string> = {
  [SubscriptionStatus.Trialing]: 'Trialing',
  [SubscriptionStatus.Active]: 'Active',
  [SubscriptionStatus.PastDue]: 'Past due',
  [SubscriptionStatus.Canceled]: 'Canceled',
};

export enum AnnouncementSeverity {
  Info = 0,
  Warning = 1,
  Critical = 2,
}

export const ANNOUNCEMENT_SEVERITY_LABELS: Record<AnnouncementSeverity, string> = {
  [AnnouncementSeverity.Info]: 'Info',
  [AnnouncementSeverity.Warning]: 'Warning',
  [AnnouncementSeverity.Critical]: 'Critical',
};

// ---------------------------------------------------------------------------
// Dashboard (GET /platform/dashboard)
// ---------------------------------------------------------------------------

/** PlatformDashboardDto. mrrUsd/estimatedAiSpendThisMonthUsd are both estimates — see the
 * backend's own AiSpendEstimator/PlatformDashboardService doc comments. */
/** PlatformDashboardDto. These are platform-wide figures, so `currencyCode`/`currencySymbol` and the
 * `*Local` amounts are the SIGNED-IN OPERATOR's currency (from the country on their own profile), not any
 * tenant's — a per-tenant figure is quoted in that tenant's currency instead (see PlatformTenantUsage). */
export interface PlatformDashboard {
  activeTenants: number;
  trialTenants: number;
  suspendedTenants: number;
  signupsThisMonth: number;
  mrrUsd: number;
  messagesSentThisMonth: number;
  aiInteractionsThisMonth: number;
  estimatedAiSpendThisMonthUsd: number;
  webhookFailuresLast24h: number;
  systemHealthy: boolean;
  currencyCode: string;
  currencySymbol: string;
  mrrLocal: number;
  estimatedAiSpendThisMonthLocal: number;
}

// ---------------------------------------------------------------------------
// Tenants (GET/PUT /platform/tenants/*)
// ---------------------------------------------------------------------------

export interface PlatformTenantQuery {
  page?: number;
  pageSize?: number;
  search?: string;
  status?: TenantStatus;
}

/** PlatformTenantListItemDto. */
export interface PlatformTenantListItem {
  id: string;
  name: string;
  slug: string;
  status: TenantStatus;
  planName: string | null;
  userCount: number;
  createdAt: string;
  trialEndsAtUtc: string | null;
}

/** Outcome of resending the owner's verification email. */
export interface ResendVerificationResult {
  sent: boolean;
  reason: string | null;
}

/** PlatformTenantDetailDto. maxMessagesPerMonth/subscriptionStatus/currentPeriodEndUtc are null
 * when the tenant has no active plan yet (still on trial, or between plans). */
export interface PlatformTenantDetail {
  id: string;
  name: string;
  slug: string;
  status: TenantStatus;
  createdAt: string;
  trialEndsAtUtc: string | null;
  ownerUserId: string | null;
  ownerEmail: string | null;
  /** False until the owner clicks the link emailed to them; the operator can resend it. */
  ownerEmailConfirmed?: boolean;
  /** Where the tenant's own notices are emailed. Null means they go to the owner's address. */
  billingAlertEmail?: string | null;
  userCount: number;
  planName: string | null;
  subscriptionStatus: SubscriptionStatus | null;
  currentPeriodEndUtc: string | null;
  whatsAppConnected: boolean;
  /** The WhatsApp number the tenant gave during onboarding - what the operator connects to WhatsApp for it. */
  whatsAppNumber?: string | null;
  messagesSentThisMonth: number;
  maxMessagesPerMonth: number | null;
  aiInteractionsThisMonth: number;
  estimatedAiSpendThisMonthUsd: number;
  /** Always the effective value (defaults to "Asia/Kolkata" when the tenant hasn't set one) - see
   * the backend's TenantProfileDto's own doc comment. */
  timezone: string;
  /** Null when never set - plan pricing quotes in USD until it is (RegionalPricingCatalog.Resolve
   * on the backend). Unlike timezone, has no universal default. */
  countryCode: string | null;
  /** The tenant's state where its country's tax splits by state (India). */
  stateCode?: string | null;
  /** This tenant's own currency, resolved from countryCode — what they're quoted in on their own screens. */
  currencyCode: string;
  currencySymbol: string;
  estimatedAiSpendThisMonthLocal: number;
  /** Whether this tenant can ask for refunds from its own Billing page - off by default, switched on here. */
  refundRequestsEnabled: boolean;
}

/** ImpersonationSessionDto — deliberately carries no refresh token (see the backend's
 * IJwtTokenService.GenerateImpersonationAccessToken doc comment): a support session is
 * time-boxed and ends on its own rather than silently renewing. */
export interface ImpersonationSession {
  accessToken: string;
  accessTokenExpiresAtUtc: string;
  impersonatedUserId: string;
  impersonatedUserEmail: string;
  tenantId: string;
  tenantName: string;
}

export interface OverrideTenantPlanRequest {
  planId: string;
}

/** CreatePlatformTenantRequest — operator-initiated tenant creation, the Platform Admin Console's
 * counterpart to self-serve signup: same shape (a new Tenant on trial plus its first Admin user),
 * except the PlatformSuperAdmin sets adminPassword as a temporary password to hand off rather than
 * the new admin choosing their own during signup. */
export interface CreatePlatformTenantRequest {
  companyName: string;
  /** Optional — derived from companyName and de-duplicated automatically when omitted. */
  slug?: string | null;
  adminFullName: string;
  adminEmail: string;
  adminPassword: string;
  /** Optional business details — validated and normalized exactly like the tenant's own Business
   * Profile (see TenantProfile). countryCode/timezone must be supported values when given; timezone
   * defaults to India Standard Time like signup. */
  countryCode?: string | null;
  stateCode?: string | null;
  timezone?: string | null;
  productName?: string | null;
  industry?: string | null;
  businessDescription?: string | null;
  websiteUrl?: string | null;
  supportEmail?: string | null;
  supportPhone?: string | null;
  domainKeywords?: string[];
}

// ---------------------------------------------------------------------------
// Billing (GET /platform/billing/*)
// ---------------------------------------------------------------------------

/** PlatformPlanDto — the platform-only view of the catalog (includes inactive plans, unlike the
 * tenant-facing PlanDto used by /billing/plans). */
export interface PlatformPlan {
  id: string;
  code: string;
  name: string;
  maxUsers: number;
  maxMessagesPerMonth: number;
  maxCampaigns: number;
  /** The most customers a tenant on this plan may keep; 0 for no limit. Absent from an older API. */
  maxCustomers?: number;
  maxKnowledgeBaseArticles: number;
  /** The most new leads one lead discovery run may add for a tenant on this plan. */
  maxLeadDiscoveryBatchSize: number;
  /** The authored base list price, always USD — what the create/update dialog edits. */
  priceMonthlyCents: number;
  isActive: boolean;
  /** The same price in the signed-in operator's currency (from their profile country), for display. The
   * catalog is still authored in USD, so a rate change never rewrites a plan. */
  currencyCode: string;
  currencySymbol: string;
  priceMonthlyLocal: number;
  /** Credits put in a tenant's wallet once when it goes onto the plan, kept until spent (the plan never expires). */
  starterCredits: number;
  /** Credits added to the wallet every month. Unspent credits carry over. */
  monthlyCredits: number;
  /** The features a tenant on the plan can use; any other is hidden in the app and refused by the API. */
  features: PlatformFeature[];
  /** Explicit prices set per country, each in that country's own currency. A country without one is quoted the
   * USD price converted at the platform rate. */
  countryPrices: CountryPrice[];
  /** Free uses the plan gives of features it does NOT include: a tenant can try each this many times, then is asked to upgrade. */
  freeTrials?: PlanFeatureTrial[] | null;
}

/** Free uses a plan gives of one feature it does not include. `unit` is what one use is ("leads"). */
export interface PlanFeatureTrial {
  feature: PlatformFeature;
  freeUses: number;
  unit: string;
}

/** Free uses being set for one feature; 0 means none. */
export interface PlanFeatureTrialInput {
  feature: PlatformFeature;
  freeUses: number;
}

/** One country's explicit price (PlatformPlanDto/PlatformCreditPackDto.countryPrices). */
export interface CountryPrice {
  countryCode: string;
  countryName: string;
  currencyCode: string;
  currencySymbol: string;
  amount: number;
}

/** A country price being set. An amount of 0 removes the country's price. */
export interface CountryPriceInput {
  countryCode: string;
  amount: number;
}

/** One quota line of a plan write: units per billing period for a quota type (0 removes the line on update). */
export interface PlanQuotaInput {
  quotaType: QuotaType;
  units: number;
}

/** Body of POST the plan catalog endpoint. code is immutable once a plan exists — there is no
 * update path for it, only creation (see UpdatePlanRequest). maxLeadDiscoveryBatchSize omitted
 * means the backend default (25). */
export interface CreatePlanRequest {
  code: string;
  name: string;
  maxUsers: number;
  maxMessagesPerMonth: number;
  maxCampaigns: number;
  maxKnowledgeBaseArticles: number;
  priceMonthlyCents: number;
  maxLeadDiscoveryBatchSize?: number | null;
  /** The most customers a tenant on the plan may keep; 0 for no limit. Omitted on an update leaves it unchanged. */
  maxCustomers?: number | null;
  starterCredits?: number;
  monthlyCredits?: number;
  features?: PlatformFeature[] | null;
  countryPrices?: CountryPriceInput[] | null;
  /** Free uses of features outside the plan. On an update, omitted leaves them unchanged; each feature listed is set (0 for none). */
  freeTrials?: PlanFeatureTrialInput[] | null;
}

/** Body of PUT one plan. isActive is how a plan is both retired (the Delete button sets it false)
 * and un-retired — there is no separate reactivate endpoint. maxLeadDiscoveryBatchSize omitted
 * leaves the stored value unchanged. */
export interface UpdatePlanRequest {
  name: string;
  maxUsers: number;
  maxMessagesPerMonth: number;
  maxCampaigns: number;
  maxKnowledgeBaseArticles: number;
  priceMonthlyCents: number;
  isActive: boolean;
  maxLeadDiscoveryBatchSize?: number | null;
  /** The most customers a tenant on the plan may keep; 0 for no limit. Omitted on an update leaves it unchanged. */
  maxCustomers?: number | null;
  /** Omitted leaves the credits unchanged. */
  starterCredits?: number | null;
  monthlyCredits?: number | null;
  /** Omitted leaves the plan's features unchanged; when sent it is the complete set. */
  features?: PlatformFeature[] | null;
  /** Omitted leaves the plan's country prices unchanged; when sent it is the complete set. */
  countryPrices?: CountryPriceInput[] | null;
  /** Free uses of features outside the plan. On an update, omitted leaves them unchanged; each feature listed is set (0 for none). */
  freeTrials?: PlanFeatureTrialInput[] | null;
}

/** PlatformCreditPackDto — the credit-pack catalog. priceCents is the authored USD price; priceLocal is the
 * same in the signed-in operator's currency, for display. Retired packs (isActive false) stay listed. */
export interface PlatformCreditPack {
  id: string;
  quotaType: QuotaType;
  name: string;
  units: number;
  priceCents: number;
  isActive: boolean;
  currencyCode: string;
  currencySymbol: string;
  priceLocal: number;
  countryPrices: CountryPrice[];
}

export interface CreateCreditPackRequest {
  quotaType: QuotaType;
  name: string;
  units: number;
  priceCents: number;
  countryPrices?: CountryPriceInput[] | null;
}

export interface UpdateCreditPackRequest {
  name: string;
  units: number;
  priceCents: number;
  isActive: boolean;
  countryPrices?: CountryPriceInput[] | null;
}

// ---------------------------------------------------------------------------
// Plan cost report (POST /platform/billing/plan-cost-report)
// ---------------------------------------------------------------------------

/** What a plan's quotas cost to serve depends on how they get used; these are the usage assumptions the report rests on. */
export interface PlanCostAssumptions {
  /** How the pooled WhatsApp units are spent, by template category. Relative shares - they need not add to 100. */
  marketingSharePercent: number;
  utilitySharePercent: number;
  authenticationSharePercent: number;
  promptTokensPerConversation: number;
  completionTokensPerConversation: number;
  inputTokensPerCandidate: number;
  outputTokensPerCandidate: number;
  webSearchesPerCandidate: number;
}

/** The starting assumptions, and where the AI and lead figures came from (real usage, or a built-in estimate). */
export interface PlanCostDefaults {
  assumptions: PlanCostAssumptions;
  aiSource: string;
  leadSource: string;
}

/** What a credit pack should cost: its quota type and size, and the margin wanted over what it costs to serve. */
export interface CreditPackCostRequest {
  quotaType: QuotaType;
  units: number;
  marginPercent: number;
}

/** One country's view of a credit pack: what serving it costs there, and the price that leaves the wanted margin - in that
 * country's currency and in rupees. The price is before tax; tax is added on top at checkout. */
export interface CreditPackCostCountry {
  countryCode: string;
  countryName: string;
  currencyCode: string;
  currencySymbol: string;
  costLocal: number;
  suggestedPriceLocal: number;
  costInr: number;
  suggestedPriceInr: number;
}

export interface CreditPackCostReport {
  quotaType: QuotaType;
  units: number;
  marginPercent: number;
  /** What one unit costs to serve, in rupees (India's figure). */
  unitCostInr: number;
  totalCostInr: number;
  countries: CreditPackCostCountry[];
  warnings: string[];
  assumptions: PlanCostAssumptions;
}

export interface PlanCostReportRequest {
  includedQuotas: PlanQuotaInput[];
  countryPrices: CountryPriceInput[];
}

export interface PlanCostCategory {
  category: string;
  sharePercent: number;
  quotaWeight: number;
  messages: number;
}

/** One country's view of the plan. Local amounts are in that country's currency; costs are also given in USD. */
export interface PlanCostCountry {
  countryCode: string;
  countryName: string;
  currencyCode: string;
  currencySymbol: string;
  priceLocal: number;
  isCustomPrice: boolean;
  whatsAppCostUsd: number;
  aiCostUsd: number;
  leadCostUsd: number;
  totalCostUsd: number;
  costLocal: number;
  marginLocal: number;
  marginPercent: number | null;
  /** False where no price is set for the country: the plan is not sold there and has no margin. */
  isSold: boolean;
  /** The platform admin is in India, so these are what the report leads with. */
  priceInr: number;
  costInr: number;
  marginInr: number;
}

export interface PlanCostReport {
  whatsAppUnits: number;
  whatsAppMessagesEstimate: number;
  whatsAppCategories: PlanCostCategory[];
  ai: { units: number; model: string | null; costPerConversationUsd: number; totalUsd: number };
  leads: { units: number; model: string; costPerCandidateUsd: number; totalUsd: number };
  countries: PlanCostCountry[];
  warnings: string[];
  assumptions: PlanCostAssumptions;
  /** Rupees per dollar - what the USD unit costs are converted at. */
  inrPerUsd: number;
}

export interface PlatformSubscriptionQuery {
  page?: number;
  pageSize?: number;
  search?: string;
  status?: SubscriptionStatus;
}

/** PlatformSubscriptionListItemDto. hasFailedPayment is derived from Status === PastDue — this
 * system keeps no per-period ledger, so it is not a history of payments. */
export interface PlatformSubscriptionListItem {
  tenantId: string;
  tenantName: string;
  planName: string | null;
  status: SubscriptionStatus | null;
  currentPeriodEndUtc: string | null;
  hasFailedPayment: boolean;
}

// ---------------------------------------------------------------------------
// Usage & Quotas (GET /platform/usage)
// ---------------------------------------------------------------------------

/** PlatformTenantUsageDto. A null *Limit means the tenant has no active plan, so no quota
 * applies — never rendered as a breach.
 *
 * The three spend figures come from three different estimators and are not interchangeable:
 * conversational AI, WhatsApp message sending, and lead discovery runs. estimatedTotalSpendThisMonthUsd
 * is their sum — what serving this tenant costs the platform this month, not what the tenant pays.
 * Every one is an estimate from a hand-maintained rate table; label them as such wherever shown. */
export interface PlatformTenantUsage {
  tenantId: string;
  tenantName: string;
  messagesSentThisMonth: number;
  messageLimit: number | null;
  messageQuotaBreached: boolean;
  userCount: number;
  userLimit: number | null;
  userQuotaBreached: boolean;
  aiInteractionsThisMonth: number;
  estimatedAiSpendThisMonthUsd: number;
  /** Template sends only — inbound and free-form session messages cost nothing. */
  billableWhatsAppMessagesThisMonth: number;
  estimatedWhatsAppSpendThisMonthUsd: number;
  leadDiscoveryRunsThisMonth: number;
  leadDiscoveryLeadsThisMonth: number;
  estimatedLeadDiscoverySpendThisMonthUsd: number;
  estimatedTotalSpendThisMonthUsd: number;
  /** When the spend window opened: the start of the month in this tenant's own timezone, so the figures
   * match what that tenant sees. The quota columns still run on the UTC month the API enforces. */
  spendPeriodStartUtc: string;
  /** This row's money in THAT TENANT's currency (from their country), matching what they're quoted on their
   * own screens. A column therefore mixes currencies and is not comparable across rows — compare or total
   * the `*Usd` figures instead. */
  currencyCode: string;
  currencySymbol: string;
  estimatedAiSpendThisMonthLocal: number;
  estimatedWhatsAppSpendThisMonthLocal: number;
  estimatedLeadDiscoverySpendThisMonthLocal: number;
  estimatedTotalSpendThisMonthLocal: number;
}

// ---------------------------------------------------------------------------
// Payments (GET /platform/payments)
// ---------------------------------------------------------------------------

/** PaymentKind as its name — the query binder accepts the enum name, and the DTO's `kind` is a string. */
export type PlatformPaymentKind = 'Subscription' | 'CreditPack' | 'Refund';

export const PLATFORM_PAYMENT_KIND_LABELS: Record<string, string> = {
  Subscription: 'Plan subscription',
  CreditPack: 'Credit pack',
  Refund: 'Refund',
};

export interface PlatformPaymentQuery {
  /** The column the user clicked to sort by (the grid's own column key) and its direction. */
  sortBy?: string;
  sortDir?: 'asc' | 'desc';
  page: number;
  pageSize: number;
  search?: string;
  kind?: PlatformPaymentKind;
  tenantId?: string;
}

/** PlatformPaymentListItemDto — money that actually moved. Amounts are in the tenant's own currency
 * (snapshotted at charge time); a refund carries negative amounts. Total per currency, never across. */
export interface PlatformPaymentListItem {
  id: string;
  tenantId: string;
  tenantName: string;
  kind: string;
  description: string;
  amountCents: number;
  currencyCode: string;
  currencySymbol: string;
  localAmount: number;
  provider: string;
  /** Null on an upcoming charge, which has not been paid yet - see dueAtUtc. */
  paidAtUtc: string | null;
  refundOfPaymentId: string | null;
  countryCode?: string | null;
  stateCode?: string | null;
  /** localAmount is the price before tax; the tenant paid totalLocal. */
  taxLocal?: number;
  totalLocal?: number;
  taxLines?: { name: string; ratePercent: number; amount: number }[];
  /** The total in rupees at the exchange rate of the day. */
  amountInr?: number;
  /** "Paid" is money that moved. The rest are monthly subscriptions not charged yet: "Upcoming" (next charge scheduled),
   * "NotScheduled" (a plan an operator set, no billing period yet) and "NoPrice" (no price in the tenant's country, so it
   * cannot be charged or renewed there). Absent on older responses, meaning Paid. */
  status?: 'Paid' | 'Upcoming' | 'NotScheduled' | 'NoPrice';
  /** For an upcoming charge: when it is next due. */
  dueAtUtc?: string | null;
}

// ---------------------------------------------------------------------------
// Configuration (GET/PUT /platform/configuration)
// ---------------------------------------------------------------------------

/** The whole Configuration page. The same shape is read and written — a save replaces the document. All money is USD. */
export interface PlatformConfiguration {
  refunds: RefundPolicyConfig;
  alerts: BillingAlertConfig;
  trial: TrialQuotaConfig;
  charges: ChargesConfig;
  /** Every country the platform prices for, on or off. Omitted on a save leaves the choice as it is. */
  countries?: CountryConfig[];
  /** Tax added on top of prices. Omitted on a save leaves it as it is. */
  tax?: TaxConfig;
  /** Rupees per US dollar. Omitted on a save leaves it as it is. */
  fx?: FxConfig;
  /** Typical usage the plan cost report prices a plan against. Omitted on a save leaves it as it is. */
  costAssumptions?: PlanCostAssumptions;
}

export interface TaxCountryConfig {
  countryCode: string;
  countryName: string;
  taxName: string;
  ratePercent: number;
  /** India's GST: CGST + SGST inside the platform's own state, IGST anywhere else. */
  splitByState: boolean;
}

export interface TaxConfig {
  /** The platform's GST switch. On: tax is added to every new payment and shown on its invoice. Off: no tax is charged or
   * shown on anything new (payments already made keep theirs). Missing means on. */
  enabled?: boolean;
  /** The state the platform is registered in — decides CGST + SGST versus IGST. */
  supplierStateCode: string;
  countries: TaxCountryConfig[];
}

export interface FxConfig {
  inrPerUsd: number;
}

/** One country the platform prices for. Switched off, it is offered nowhere; tenants already in it are unaffected. */
export interface CountryConfig {
  countryCode: string;
  countryName: string;
  currencyCode: string;
  currencySymbol: string;
  isEnabled: boolean;
}

export interface RefundPolicyConfig {
  creditWindowDays: number;
  subscriptionWindowDays: number;
  /** 0–1 on the wire (0.10 = 10%). */
  subscriptionMaxUsageFraction: number;
  subscriptionPeriodDays: number;
  requestExpiryDays: number;
}

export interface BillingAlertConfig {
  whatsAppTemplateName: string;
  whatsAppTemplateLanguage: string;
}

export interface TrialQuotaConfig {
  whatsAppMessages: number;
  aiConversations: number;
  leadCandidates: number;
}


export interface WhatsAppCategoryRates {
  marketing: number;
  utility: number;
  authentication: number;
}

export interface WhatsAppCountryRates extends WhatsAppCategoryRates {
  countryCode: string;
  countryName: string;
}

export interface LeadDiscoveryModelRates {
  /** "Default" for the fallback row. */
  model: string;
  inputPerMillion: number;
  outputPerMillion: number;
  cacheReadPerMillion: number;
  cacheWritePerMillion: number;
}

/** Reads "Provider:model", e.g. "OpenAI:gpt-5-mini". */
export interface AiModelRates {
  model: string;
  promptPer1K: number;
  completionPer1K: number;
}

export interface ChargesConfig {
  whatsApp: { default: WhatsAppCategoryRates; countries: WhatsAppCountryRates[] };
  leadDiscovery: {
    webSearchPerThousand: number;
    default: LeadDiscoveryModelRates;
    models: LeadDiscoveryModelRates[];
  };
  ai: {
    models: AiModelRates[];
  };
}

// ---------------------------------------------------------------------------
// WhatsApp Connections (GET /platform/whatsapp-connections)
// ---------------------------------------------------------------------------

/** PlatformWhatsAppConnectionDto — not paged (one row per tenant that has ever connected a
 * WABA). Deliberately no token-expiry field: BYO-WABA tenant tokens aren't tracked by any
 * refresh mechanism today — see the backend's TenantWhatsAppConnectionSummary doc comment. */
export interface PlatformWhatsAppConnection {
  tenantId: string;
  tenantName: string;
  phoneNumberId: string | null;
  whatsAppBusinessAccountId: string | null;
  isConnected: boolean;
  configUpdatedAtUtc: string | null;
  webhookEventsLast24h: number;
  webhookFailuresLast24h: number;
  lastWebhookReceivedAtUtc: string | null;
}

// ---------------------------------------------------------------------------
// Cross-tenant user search (GET /platform/users/search)
// ---------------------------------------------------------------------------

/** PlatformUserSearchResultDto — a capped support lookup, not a listing; the backend returns
 * nothing for a blank search term rather than every user on the platform. */
export interface PlatformUserSearchResult {
  userId: string;
  email: string;
  fullName: string;
  tenantId: string | null;
  tenantName: string | null;
  roles: string[];
  isActive: boolean;
  createdAt: string;
  lastLoginAt: string | null;
}

// ---------------------------------------------------------------------------
// Audit Log (GET /platform/audit-log)
// ---------------------------------------------------------------------------

export interface PlatformAuditLogQuery {
  /** The column the user clicked to sort by (the grid's own column key) and its direction. */
  sortBy?: string;
  sortDir?: 'asc' | 'desc';
  page?: number;
  pageSize?: number;
  search?: string;
  targetTenantId?: string;
}

/** PlatformAuditLogEntryDto. */
export interface PlatformAuditLogEntry {
  id: string;
  actorUserId: string;
  actorEmail: string;
  action: string;
  targetTenantId: string | null;
  targetTenantName: string | null;
  targetUserId: string | null;
  details: string | null;
  createdAt: string;
}

// ---------------------------------------------------------------------------
// Logs (GET /logs, /logs/dates, /logs/modules)
// ---------------------------------------------------------------------------

/** Serilog's level names, most severe first. The API also accepts the 3-letter codes. */
export const LOG_LEVELS = ['Fatal', 'Error', 'Warning', 'Information', 'Debug', 'Verbose'];

/** LogQueryRequest. `date` is `YYYY-MM-DD`; the API defaults to today (IST) when it is omitted.
 * `levels` matches any of them (empty/omitted means every level). `module` is a substring match on
 * the logging class. */
export interface PlatformLogQuery {
  /** The column the user clicked to sort by (the grid's own column key) and its direction. */
  sortBy?: string;
  sortDir?: 'asc' | 'desc';
  page?: number;
  pageSize?: number;
  search?: string;
  date?: string;
  levels?: string[];
  module?: string;
  tenantId?: string;
}

/** LogEntryDto. `tenantId` is null for platform-level lines with no tenant, and for every line
 * written before the API started tagging lines with their tenant. */
export interface PlatformLogEntry {
  timestamp: string;
  level: string;
  module: string | null;
  method: string | null;
  message: string;
  tenantId: string | null;
  tenantName: string | null;
}

// ---------------------------------------------------------------------------
// Announcements (GET/POST/PUT/DELETE /announcements)
// ---------------------------------------------------------------------------

/** AnnouncementDto. */
export interface Announcement {
  id: string;
  title: string;
  body: string;
  severity: AnnouncementSeverity;
  isActive: boolean;
  startsAtUtc: string | null;
  endsAtUtc: string | null;
  createdAt: string;
}

export interface CreateAnnouncementRequest {
  title: string;
  body: string;
  severity: AnnouncementSeverity;
  startsAtUtc?: string | null;
  endsAtUtc?: string | null;
}

export interface UpdateAnnouncementRequest {
  title: string;
  body: string;
  severity: AnnouncementSeverity;
  isActive: boolean;
  startsAtUtc: string | null;
  endsAtUtc: string | null;
}

// ---------------------------------------------------------------------------
// Background jobs (GET/PUT/POST /platform/jobs)
// ---------------------------------------------------------------------------

/** TenantJobRunOutcome — plain int enum, like TenantStatus. How the tenant's own last run went,
 * which is not the same thing as Hangfire's job state: the per-tenant runner catches a tenant's
 * failure on purpose so one tenant cannot stall the others, so Hangfire records Succeeded either
 * way. This is the tenant-level answer. */
export enum TenantJobRunOutcome {
  Succeeded = 0,
  Failed = 1,
  /** Ran but deliberately did nothing — the tenant stopped being eligible, or the job was disabled,
   * between the schedule firing and the run starting. Not an error. */
  Skipped = 2,
}

export const TENANT_JOB_RUN_OUTCOME_LABELS: Record<TenantJobRunOutcome, string> = {
  [TenantJobRunOutcome.Succeeded]: 'Succeeded',
  [TenantJobRunOutcome.Failed]: 'Failed',
  [TenantJobRunOutcome.Skipped]: 'Skipped',
};

/** TenantJobDefinition — the server's catalog of what a per-tenant job is. Fetched rather than
 * hard-coded here so the job-type filter and the "reset to default" cron come from one definition
 * (TenantJobCatalog) instead of a second copy that drifts. */
export interface TenantJobDefinition {
  key: string;
  displayName: string;
  description: string;
  defaultCron: string;
}

/**
 * PlatformTenantJobDto — one tenant's copy of one recurring job.
 *
 * `isRegistered` false while `isEnabled` is true is the combination worth reading closely: it means
 * the tenant's status makes it ineligible (suspended/cancelled/deleted), not that an operator paused
 * the job.
 */
export interface PlatformTenantJob {
  tenantId: string;
  tenantName: string;
  tenantSlug: string;
  tenantStatus: TenantStatus;
  jobType: string;
  displayName: string;
  description: string;
  cronExpression: string;
  defaultCron: string;
  isEnabled: boolean;
  isRegistered: boolean;
  nextExecutionUtc: string | null;
  lastExecutionUtc: string | null;
  /** Hangfire's own state for the last triggered run ("Succeeded"/"Failed"/"Processing"). */
  hangfireLastJobState: string | null;
  lastRunAtUtc: string | null;
  lastRunOutcome: TenantJobRunOutcome | null;
  lastRunSummary: string | null;
  lastRunDurationMs: number | null;
  consecutiveFailureCount: number;
}

/** PlatformTenantJobsDto — every job for one tenant. `runsBackgroundJobs` is the tenant-level answer
 * to "why is nothing registered": false for a suspended/cancelled/deleted tenant regardless of any
 * individual job's own `isEnabled`. */
export interface PlatformTenantJobs {
  tenantId: string;
  tenantName: string;
  tenantSlug: string;
  tenantStatus: TenantStatus;
  runsBackgroundJobs: boolean;
  jobs: PlatformTenantJob[];
}

export interface PlatformJobQuery {
  page?: number;
  pageSize?: number;
  search?: string;
  sortBy?: string;
  sortDir?: 'asc' | 'desc';
  tenantId?: string;
  jobType?: string;
  isEnabled?: boolean;
  failingOnly?: boolean;
}

export interface UpdateTenantJobScheduleRequest {
  cronExpression: string;
  isEnabled: boolean;
}

/** PlatformJobTriggerResultDto. `backgroundJobId` is Hangfire's id for the one-off run, so an
 * operator can follow that exact execution in the Hangfire dashboard. */
export interface PlatformJobTriggerResult {
  recurringJobId: string;
  backgroundJobId: string;
}

/** PlatformGlobalJobDto — a recurring job that is platform-global rather than per-tenant (currently
 * just the tenant-job reconcile pass; the WhatsApp token refresh is per tenant). Read-only: there is no
 * tenant to scope a schedule edit to. */
export interface PlatformGlobalJob {
  recurringJobId: string;
  cronExpression: string | null;
  nextExecutionUtc: string | null;
  lastExecutionUtc: string | null;
  lastJobState: string | null;
  error: string | null;
}

/** TenantJobReconcileSummary — what one "Reconcile now" pass changed. */
export interface TenantJobReconcileSummary {
  tenantsExamined: number;
  schedulesCreated: number;
  jobsRegistered: number;
  jobsRemoved: number;
  orphanRegistrationsRemoved: number;
}

export type PlatformNotificationKind =
  | 'JobFailing'
  | 'JobRecovered'
  | 'TenantSignedUp'
  | 'RefundRequested'
  | 'RefundFailed'
  | 'PlanRenewalFailed'
  | 'ConfigurationNeeded'
  | 'DatabaseCapacity'
  | 'WalletPaymentNeedsAttention';
export type PlatformNotificationSeverity = 'Info' | 'Warning' | 'Critical';

/** An alert for the platform operators — a tenant's background job that keeps failing, or has recovered. */
export interface PlatformNotification {
  id: string;
  kind: PlatformNotificationKind;
  severity: PlatformNotificationSeverity;
  tenantId: string | null;
  tenantName: string | null;
  jobType: string | null;
  title: string;
  body: string;
  createdAt: string;
  acknowledged: boolean;
}

/** Where opening an operator alert should go: the refund queue, the tenant it is about, or the background jobs. */
export function platformNotificationRoute(n: Pick<PlatformNotification, 'kind' | 'tenantId'>): string {
  switch (n.kind) {
    case 'RefundRequested':
    case 'RefundFailed':
      return '/platform/refunds';
    case 'ConfigurationNeeded':
      return '/platform/tickets';
    case 'DatabaseCapacity':
      return '/platform/database-size';
    case 'TenantSignedUp':
    case 'PlanRenewalFailed':
    case 'WalletPaymentNeedsAttention':
      return n.tenantId ? `/platform/tenants/${n.tenantId}` : '/platform/tenants';
    default:
      return '/platform/jobs';
  }
}

/** PlatformAwsSettingsDto: the platform's S3 media bucket settings. The access key and secret never come back - only
 * whether one is stored and its last four characters. Stored in the database only; appsettings.json holds none of it. */
export interface PlatformAwsSettings {
  storageProvider: 'Local' | 'S3';
  bucketName: string;
  region: string;
  keyPrefix: string;
  publicBaseUrl: string;
  hasAccessKeyId: boolean;
  accessKeyIdHint: string | null;
  hasSecretAccessKey: boolean;
  secretAccessKeyHint: string | null;
  isConfigured: boolean;
}

/** UpdatePlatformAwsSettingsRequest. For the two credentials: null keeps the stored value, '' clears it, text replaces it. */
export interface UpdatePlatformAwsSettingsRequest {
  storageProvider: string;
  bucketName: string;
  region: string;
  keyPrefix: string;
  publicBaseUrl: string;
  accessKeyId: string | null;
  secretAccessKey: string | null;
}

/** One check in a connection test (Write, Read, Delete). */
export interface AwsConnectionStep {
  name: string;
  passed: boolean;
  detail: string | null;
}

/** AwsConnectionTestResultDto: the outcome of trying the settings against AWS without saving them. */
export interface AwsConnectionTestResult {
  success: boolean;
  message: string;
  steps: AwsConnectionStep[];
}

/** GET /platform/delivery-settings - how the platform reaches people for sign-in. Secrets never come back: only whether one is stored,
 * plus the last four characters. */
export interface PlatformDeliverySettings {
  publicUrl: string;
  smtpHost: string;
  smtpPort: number;
  smtpUser: string;
  smtpFrom: string;
  smtpEnableSsl: boolean;
  hasSmtpPassword: boolean;
  smtpPasswordHint: string | null;
  isEmailConfigured: boolean;
  smsEnabled: boolean;
  smsOtpTemplateId: string;
  smsBaseUrl: string;
  hasSmsAuthKey: boolean;
  smsAuthKeyHint: string | null;
  isSmsConfigured: boolean;
}

/** PUT body. `smtpPassword` / `smsAuthKey`: null keeps the stored one, '' clears it, text replaces it. */
export interface UpdatePlatformDeliverySettingsRequest {
  publicUrl: string;
  smtpHost: string;
  smtpPort: number;
  smtpUser: string;
  smtpFrom: string;
  smtpEnableSsl: boolean;
  smtpPassword: string | null;
  smsEnabled: boolean;
  smsOtpTemplateId: string;
  smsBaseUrl: string;
  smsAuthKey: string | null;
}

/** POST test-email / test-sms: the form's settings (saved or not) and where to send the one real message. */
export interface SendDeliveryTestRequest {
  settings: UpdatePlatformDeliverySettingsRequest;
  to: string;
}

export interface DeliveryTestResult {
  success: boolean;
  message: string;
}

/** How one outside service on the Integrations page is handled: by the built-in simulator or by a third-party API. */
export type IntegrationMode = 'Simulator' | 'Api';

/** What a channel runs on. MSG91 is offered for the consent SMS only (a DLT-registered template kept at MSG91). */
export type IntegrationChannelMode = IntegrationMode | 'Msg91';

/** The API key never comes back: only whether one is stored, plus its last four characters. */
export interface IntegrationChannel {
  mode: IntegrationChannelMode;
  apiUrl: string;
  apiKeyHeader: string;
  senderId: string;
  timeoutSeconds: number;
  hasApiKey: boolean;
  apiKeyHint: string | null;
  /** A provider is selected and has what it needs (address and key, or MSG91's key and template), so real calls go out. */
  isLive: boolean;
  /** MSG91 only: the consent SMS template id, and the reminder's (empty: the same template). */
  templateId?: string;
  reminderTemplateId?: string;
}

/** GET /platform/integration-settings. */
export interface PlatformIntegrationSettings {
  consentSms: IntegrationChannel;
  dndCheck: IntegrationChannel;
}

/** One channel in the PUT / test body. `apiKey`: null keeps the stored one, '' clears it, text replaces it. */
export interface IntegrationChannelRequest {
  mode: IntegrationChannelMode;
  apiUrl: string;
  apiKey: string | null;
  apiKeyHeader: string;
  senderId: string;
  timeoutSeconds: number;
  templateId?: string;
  reminderTemplateId?: string;
}

export interface UpdatePlatformIntegrationSettingsRequest {
  consentSms: IntegrationChannelRequest;
  dndCheck: IntegrationChannelRequest;
}

/** The third-party tool an AI feature can run on: OpenAI is ChatGPT, Anthropic is Claude, Google is Gemini. */
export type AiToolProvider = 'OpenAI' | 'Anthropic' | 'Google';

/** How an AI feature runs: the simulator, a third-party tool, or - for a product-knowledge task group only - Off (the AI step is skipped). */
export type AiFeatureMode = IntegrationMode | 'Off';

/** One AI feature on the Integrations page: the simulator, or a third-party tool using the key saved under Configuration > AI Providers. */
export interface AiFeatureChannel {
  mode: AiFeatureMode;
  provider: AiToolProvider;
  /** A key is saved for `provider`, so it can be switched to. */
  providerHasKey: boolean;
  isLive: boolean;
  /** The tools this feature can really run on - the only ones to offer. Empty: the feature uses no third-party tool yet. */
  supportedProviders: AiToolProvider[];
  /** False when the saved tool is one the feature cannot run on: it is kept as saved but not used. */
  savedProviderSupported: boolean;
  /** False when the tool is switched Off under Configuration > AI Providers: kept as saved, not used, the simulator answers. Absent means on. */
  providerEnabled?: boolean;
}

/** What answers customers in WhatsApp conversations, and what embeds the knowledge base text it searches. Embeddings: ChatGPT or Gemini only. */
export interface AiConversationChannel {
  mode: IntegrationMode;
  provider: AiToolProvider;
  providerHasKey: boolean;
  embeddingMode: IntegrationMode;
  embeddingProvider: AiToolProvider;
  embeddingProviderHasKey: boolean;
  isLive: boolean;
  supportedProviders: AiToolProvider[];
  supportedEmbeddingProviders: AiToolProvider[];
}

/** GET /platform/integration-settings/ai-features. */
export interface PlatformAiFeatureSettings {
  discoveryLead: AiFeatureChannel;
  knowledgeBase: AiFeatureChannel;
  contentGeneration: AiFeatureChannel;
  videoRenders: AiFeatureChannel;
  businessKeywords: AiFeatureChannel;
  discoveryKeywords: AiFeatureChannel;
  copilot: AiFeatureChannel;
  conversation: AiConversationChannel;
  /** Product knowledge, one switch per group of tasks (reading documents, scanned pages, suggested answers, ...). */
  productKnowledgeTasks: AiTaskGroup[];
}

/** A product-knowledge task group and its switch. `feature` is the API name, e.g. "ProductSuggestedAnswers". */
export interface AiTaskGroup {
  feature: string;
  title: string;
  description: string;
  tasks: string[];
  channel: AiFeatureChannel;
}

export interface AiFeatureChannelRequest {
  mode: AiFeatureMode;
  provider: AiToolProvider;
}

export interface AiTaskGroupRequest extends AiFeatureChannelRequest {
  feature: string;
}

export interface AiConversationRequest {
  mode: IntegrationMode;
  provider: AiToolProvider;
  embeddingMode: IntegrationMode;
  embeddingProvider: AiToolProvider;
}

export interface UpdatePlatformAiFeatureSettingsRequest {
  discoveryLead: AiFeatureChannelRequest;
  knowledgeBase: AiFeatureChannelRequest;
  contentGeneration: AiFeatureChannelRequest;
  videoRenders: AiFeatureChannelRequest;
  businessKeywords: AiFeatureChannelRequest;
  discoveryKeywords: AiFeatureChannelRequest;
  copilot: AiFeatureChannelRequest;
  conversation: AiConversationRequest;
  productKnowledgeTasks: AiTaskGroupRequest[];
}

/** POST ai-features/{feature}/test: the choice on screen, saved or not. */
export interface TestAiFeatureRequest {
  settings: AiFeatureChannelRequest;
}

/** POST test-consent-sms / test-dnd-check: the channel's settings (saved or not) and the number to try. */
export interface SendIntegrationTestRequest {
  settings: IntegrationChannelRequest;
  to: string;
}

// ---------------------------------------------------------------------------------------------------------------------------------------
// AI providers: what Configuration > AI Providers shows beside each provider's own settings (last Verify, capabilities, measured accuracy),
// and the product-knowledge AI policy and call log on the Integrations page. On/Off, key, model and prices stay ordinary settings.
// ---------------------------------------------------------------------------------------------------------------------------------------

export type AiProviderId = 'OpenAI' | 'Anthropic' | 'Google';

/** Off, NotConfigured (no key), NotVerified, Verified, Failed. Verified only for the key and model actually checked. */
export type AiProviderStatus = 'Off' | 'NotConfigured' | 'NotVerified' | 'Verified' | 'Failed';

export interface AiCapability {
  task: string;
  /** Customer chat, Onboarding and profile, Lead discovery or Product knowledge. */
  area: string;
  title: string;
  /** The code can send this kind of request to the provider. */
  declared: boolean;
  /** A real call for this task has succeeded. */
  verified: boolean;
  verifiedAtUtc: string | null;
}

export interface AiBenchmarkCase {
  name: string;
  passed: boolean;
  note: string | null;
}

export interface AiBenchmarkSummary {
  passed: number;
  total: number;
  accuracyPercent: number;
  averageLatencyMs: number;
  totalCostUsd: number | null;
  inputTokens: number | null;
  outputTokens: number | null;
  ranAtUtc: string;
  model: string;
  cases: AiBenchmarkCase[];
}

export interface AiProviderInsight {
  provider: AiProviderId;
  displayName: string;
  enabled: boolean;
  hasKey: boolean;
  model: string | null;
  status: AiProviderStatus;
  lastCheckedAtUtc: string | null;
  lastCheckMessage: string | null;
  capabilities: AiCapability[];
  inputPer1MUsd: number;
  outputPer1MUsd: number;
  priceSet: boolean;
  benchmark: AiBenchmarkSummary | null;
  /** What the application runs on this provider right now, by the names the Integrations page uses. */
  usedFor: string[];
}

export interface AiPolicy {
  fallbackEnabled: boolean;
  fallbackOrder: AiProviderId[];
  simulatorScenario: string;
  maxCostPerCallUsd: number;
  timeoutSeconds: number;
  maxRetriesPerProvider: number;
  scenarios: string[];
}

/** One model that can be chosen for a group on one provider, with its price on the AI Provider Charges page (null when it has none). */
export interface AiTaskModelOption {
  model: string;
  hasPrice: boolean;
  inputPer1M: number | null;
  outputPer1M: number | null;
}

/** One provider's column of a task group: what it runs on today and what can be chosen. selected is null for "Same as chat model". */
export interface AiTaskModelCell {
  provider: AiProviderId;
  providerLabel: string;
  /** The provider is on and has a key, so a choice made for it can take effect. */
  available: boolean;
  chatModel: string;
  selected: string | null;
  effectiveModel: string;
  hasPrice: boolean;
  inputPer1M: number | null;
  outputPer1M: number | null;
  options: AiTaskModelOption[];
}

export interface AiTaskModelGroup {
  key: string;
  title: string;
  description: string;
  tasks: string[];
  /** What "nothing chosen" is called: "Same as chat model", or "Default" for lead discovery. */
  defaultLabel: string;
  /** False when the group always has a model saved (lead discovery): no blank entry is offered. */
  allowDefault: boolean;
  providers: AiTaskModelCell[];
}

export interface AiTaskModels {
  groups: AiTaskModelGroup[];
}

/** model '' (or null) puts the group back on the provider's chat model. */
export interface AiTaskModelChoice {
  group: string;
  provider: AiProviderId;
  model: string | null;
}

export interface AiProvidersOverview {
  providers: AiProviderInsight[];
  policy: AiPolicy;
}

export interface UpdateAiPolicyRequest {
  fallbackEnabled: boolean;
  fallbackOrder: AiProviderId[];
  simulatorScenario: string;
  maxCostPerCallUsd: number;
}

export interface AiExecution {
  id: string;
  correlationId: string;
  task: string;
  feature: string | null;
  requestedProvider: string;
  provider: string;
  model: string | null;
  /** Live or Simulator. */
  mode: string;
  /** Succeeded or Failed. */
  status: string;
  attempt: number;
  fallbackFromProvider: string | null;
  durationMs: number;
  inputTokens: number | null;
  outputTokens: number | null;
  estimatedCostUsd: number | null;
  errorCode: string | null;
  errorSummary: string | null;
  createdAt: string;
}

export type PlatformTicketPriority = 'Low' | 'Normal' | 'High' | 'Urgent';
export type PlatformTicketStatus = 'Open' | 'InProgress' | 'Resolved';

/** PlatformTicketDto: work the system raises for the product owner when something only the platform can fix has affected a tenant. */
export interface PlatformTicket {
  id: string;
  tenantId: string | null;
  tenantName: string | null;
  kind: 'SimulatedAiConfiguration';
  subject: string;
  description: string;
  priority: PlatformTicketPriority;
  status: PlatformTicketStatus;
  /** How the product owner was told: in-app, email and WhatsApp results, one short line each. */
  deliveryNote: string | null;
  createdAt: string;
  resolvedAtUtc: string | null;
}

export const PLATFORM_TICKET_STATUS_LABELS: Record<PlatformTicketStatus, string> = {
  Open: 'Open',
  InProgress: 'In progress',
  Resolved: 'Resolved',
};


// ---------------------------------------------------------------------------
// Revenue report (GET /platform/revenue) - rupees, from payments only
// ---------------------------------------------------------------------------

/** RevenueFiguresDto. gross is what tenants paid (tax included); refunds is positive; netExTax is what the platform keeps. */
export interface RevenueFigures {
  gross: number;
  refunds: number;
  net: number;
  tax: number;
  netExTax: number;
  payments: number;
  refundCount: number;
}

export interface RevenueByKind {
  kind: string;
  amount: number;
  count: number;
}

export interface RevenueMonth {
  /** yyyy-MM */
  month: string;
  subscription: number;
  creditPack: number;
  refunds: number;
  net: number;
}

export interface RevenueTenant {
  tenantId: string;
  tenantName: string;
  net: number;
  payments: number;
  lastPaidAtUtc: string | null;
}

export interface RevenueCountry {
  countryCode: string;
  currencyCode: string;
  net: number;
  payments: number;
}

export interface PlatformRevenueReport {
  fromUtc: string;
  toUtc: string;
  totals: RevenueFigures;
  previous: RevenueFigures;
  byKind: RevenueByKind[];
  months: RevenueMonth[];
  topTenants: RevenueTenant[];
  countries: RevenueCountry[];
}

// ---------------------------------------------------------------------------
// Notifications sent to tenants (GET /platform/tenant-notifications)
// ---------------------------------------------------------------------------

export type TenantNotificationChannel = 'InApp' | 'Email' | 'WhatsApp';
export type TenantNotificationStatus = 'Pending' | 'Sent' | 'Failed' | 'Skipped';

export const TENANT_NOTIFICATION_CHANNEL_LABELS: Record<string, string> = { InApp: 'In-app', Email: 'Email', WhatsApp: 'WhatsApp message' };

export interface PlatformTenantNotificationQuery {
  page: number;
  pageSize: number;
  search?: string;
  channel?: TenantNotificationChannel;
  status?: TenantNotificationStatus;
  tenantId?: string;
  /** A notification kind by name, e.g. NextStepBooked. */
  kind?: string;
}

/** PlatformTenantNotificationDto - one channel of one notification, so a notification sent three ways is three rows. */
export interface PlatformTenantNotification {
  id: string;
  tenantId: string;
  tenantName: string;
  kind: string;
  title: string;
  body: string;
  channel: TenantNotificationChannel;
  status: TenantNotificationStatus;
  createdAtUtc: string;
  /** Why the channel failed or was skipped; null when it went fine. */
  deliveryNote: string | null;
  /** When the tenant dismissed the in-app copy. */
  acknowledgedAtUtc: string | null;
}

/** PUT /platform/tenants/{id}/notification-email - an empty email clears it, so notices go to the owner's address again. */
export interface UpdateTenantNotificationEmailRequest {
  email: string | null;
}

/** Where a tenant's notices go now: billingAlertEmail when set, otherwise the owner's address. */
export interface TenantNotificationEmail {
  billingAlertEmail: string | null;
  ownerEmail: string | null;
}

// Database size (GET /platform/database-size)
export interface DatabaseTableSize {
  name: string;
  rows: number;
  sizeMb: number;
  percentOfUsed: number;
}

/** capacityMb / percentUsed are null when the server has no capacity limit configured or detectable. */
export interface DatabaseSize {
  usedMb: number;
  capacityMb: number | null;
  percentUsed: number | null;
  thresholdPercent: number;
  overThreshold: boolean;
  monitorEnabled: boolean;
  measuredAtUtc: string;
  tables: DatabaseTableSize[];
  /** The quota the operator saved, in MB. 0 = none saved; the server then detects one, if it can. */
  configuredCapacityMb: number;
  /** Where an alert would go right now: each platform operator's alert email and urgent-alert WhatsApp number from their profile. */
  alertEmails: string[];
  alertPhones: string[];
  /** Delete expendable data (not business records) when the alert level is reached. */
  autoCleanup: boolean;
  cleanupRetentionDays: number;
  /** Every table the owner may allow the clean-up to erase from, and whether each is allowed now. */
  cleanableTables: CleanableTable[];
  /** The most recent automatic clean-up runs, newest first. */
  cleanups: CleanupRun[];
}

export interface CleanableTable {
  key: string;
  label: string;
  description: string;
  /** Customer records rather than logs - off by default and shown with a warning. */
  isBusinessData: boolean;
  /** The clean-up never keeps fewer days than this for the table. */
  floorDays: number;
  selected: boolean;
}

/** What clearing one table would free right now (GET /platform/database-size/cleanup-preview) - an estimate, nothing is deleted. */
export interface CleanupPreviewItem {
  key: string;
  eligibleRows: number;
  totalRows: number;
  tableMb: number;
  estimatedFreedMb: number;
  estimatedFreedPercent: number;
  keepDays: number;
}

export interface CleanupPreview {
  tables: CleanupPreviewItem[];
  /** True when the percentages are shares of the quota; false when there is no quota and they are shares of the space in use. */
  percentIsOfQuota: boolean;
}

export interface CleanupRun {
  runId: string;
  runAtUtc: string;
  keepDays: number;
  percentUsedBefore: number;
  usedMbBefore: number;
  usedMbAfter: number;
  totalRows: number;
  tables: { key: string; label: string; rowsDeleted: number }[];
}

// ---------------------------------------------------------------------------
// AI provider models (GET/POST/PUT/DELETE /platform/ai-provider-models)
// ---------------------------------------------------------------------------

/** AiModelType - serialized by name. */
export type AiModelType = 'Chat' | 'Embedding' | 'Image' | 'Speech' | 'Video';

export const AI_MODEL_TYPES: AiModelType[] = ['Chat', 'Embedding', 'Image', 'Speech', 'Video'];

/** AiModelCostTier - serialized by name: how expensive a model is relative to the others. */
export type AiModelCostTier = 'Cheap' | 'Average' | 'Expensive';

export const AI_MODEL_COST_TIERS: AiModelCostTier[] = ['Cheap', 'Average', 'Expensive'];

/** A task a model can be recommended for. The keys are the API's (AiModelTasks) and are stored on each model; only the labels are this screen's. */
export interface AiModelTask {
  key: string;
  label: string;
}

export const AI_MODEL_TASKS: AiModelTask[] = [
  { key: 'customer-replies', label: 'Customer WhatsApp replies' },
  { key: 'business-keywords', label: 'Business keyword suggestions' },
  { key: 'description-rewrite', label: 'Description rewrite' },
  { key: 'discovery-keywords', label: 'Discovery keyword suggestions' },
  { key: 'document-analysis', label: 'Product document analysis' },
  { key: 'information-extraction', label: 'Information extraction' },
  { key: 'scanned-pages', label: 'Scanned pages reading' },
  { key: 'content-studio', label: 'Content studio' },
  { key: 'discover-customers', label: 'Discover customers' },
];

/** Providers offered in the form's dropdown; the form also accepts any other name ("Other"). */
export const AI_PROVIDER_NAMES = ['Google', 'Anthropic', 'OpenAI'];

/** AiProviderModelDto. `createdAt` is UTC - show it with the zonedDate pipe. */
export interface AiProviderModel {
  id: string;
  provider: string;
  displayName: string;
  modelId: string;
  modelType: AiModelType;
  contextWindowTokens: number | null;
  maxOutputTokens: number | null;
  inputPricePer1MUsd: number | null;
  outputPricePer1MUsd: number | null;
  costTier: AiModelCostTier;
  /** Keys of the tasks this model is the recommended pick for (AI_MODEL_TASKS). */
  bestFor: string[];
  description: string | null;
  isActive: boolean;
  isDefault: boolean;
  createdAt: string;
}

/** SaveAiProviderModelRequest - the same body for create and update. */
export interface SaveAiProviderModelRequest {
  provider: string;
  displayName: string;
  modelId: string;
  modelType: AiModelType;
  contextWindowTokens: number | null;
  maxOutputTokens: number | null;
  inputPricePer1MUsd: number | null;
  outputPricePer1MUsd: number | null;
  costTier: AiModelCostTier;
  /** Keys of the tasks this model is the recommended pick for (AI_MODEL_TASKS). */
  bestFor: string[];
  description: string | null;
  isActive: boolean;
  isDefault: boolean;
}

// ---------------------------------------------------------------------------
// Error Logs (GET /platform/error-logs, /summary, /modules, /{errorCode}, /export)
// ---------------------------------------------------------------------------

/** ErrorLogItemDto - one row of the Error Logs list. */
export interface ErrorLogItem {
  errorCode: string;
  occurredAtUtc: string;
  level: string;
  tenantId: string | null;
  tenantName: string | null;
  module: string | null;
  method: string | null;
  message: string;
  requestMethod: string | null;
  requestPath: string | null;
  /** Set when the error was marked as resolved. */
  resolvedAtUtc: string | null;
}

/** ErrorLogDetailDto - one error with its stack trace and a ready-to-paste text report. */
export interface ErrorLogDetail extends ErrorLogItem {
  exception: string | null;
  reportText: string;
}

/** ErrorLogSummaryDto. */
export interface ErrorLogSummary {
  errorsLast24Hours: number;
  tenantsAffectedLast24Hours: number;
  topModuleLast24Hours: string | null;
}

export interface ErrorLogQuery {
  /** The column the user clicked to sort by (the grid's own column key) and its direction. */
  sortBy?: string;
  sortDir?: 'asc' | 'desc';
  /** Defaults to open on the API. */
  status?: 'open' | 'resolved' | 'all';
  page?: number;
  pageSize?: number;
  search?: string;
  tenantId?: string;
  module?: string;
  level?: string;
  /** ISO timestamp (UTC). */
  from?: string;
}

/** A model the provider no longer offers, removed by Refresh models. */
export interface AiModelRefreshRemoved {
  provider: string;
  displayName: string;
  modelId: string;
}

/** A model the provider no longer offers but that is still chosen somewhere, and no replacement exists, so it was kept. `usedIn` says where, in plain words. */
export interface AiModelRefreshKept extends AiModelRefreshRemoved {
  usedIn: string[];
}

/** A retired model that was still chosen somewhere: it was removed and those places now use `replacedWithModelId`. */
export interface AiModelRefreshReplaced extends AiModelRefreshRemoved {
  replacedWithModelId: string;
  usedIn: string[];
}

/** Whether a provider could be asked; when `checked` is false its models were left as they were and `message` says why. */
export interface AiModelRefreshProvider {
  provider: string;
  checked: boolean;
  message: string;
}

export interface AiModelRefreshResult {
  ranAtUtc: string;
  removed: AiModelRefreshRemoved[];
  kept: AiModelRefreshKept[];
  replaced: AiModelRefreshReplaced[];
  providers: AiModelRefreshProvider[];
}

export interface AiModelRefreshStatus {
  autoEnabled: boolean;
  everyDays: number;
  lastRefreshedAtUtc: string | null;
  lastSource: 'Manual' | 'Automatic' | null;
}
