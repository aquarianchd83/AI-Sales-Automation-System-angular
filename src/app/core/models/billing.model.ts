import { PlatformFeature } from './wallet.model';
/** PlanDto — one row of the public plan catalog (GET /billing/plans, no auth required).
 * priceMonthlyCents stays the base USD list price; currencyCode/currencySymbol/localPriceAmount are
 * a display/quote figure resolved server-side from the caller's country (an authenticated tenant's
 * own stored country, or an anonymous caller's ?country= query param). */
/** One tax added on top of a price: "GST 18%", or "CGST 9%" and "SGST 9%" as two lines. */
export interface TaxLine {
  name: string;
  ratePercent: number;
  amount: number;
}

/** "CGST 9% ₹89.91 + SGST 9% ₹89.91" — how a tax is spelled out beside a price. Empty when there is no tax. */
export function taxBreakdown(lines: TaxLine[] | null | undefined, symbol: string): string {
  return (lines ?? [])
    .map((l) => `${l.name} ${l.ratePercent}% ${formatMoney(symbol, Math.abs(l.amount))}`)
    .join(' + ');
}

/** Money with two decimals, or none when it is a whole amount. */
export function formatMoney(symbol: string, amount: number): string {
  const decimals = Number.isInteger(amount) ? 0 : 2;
  return `${symbol}${amount.toLocaleString(undefined, { minimumFractionDigits: decimals, maximumFractionDigits: decimals })}`;
}

/** A state a tenant can be in, where the tax splits by state (India). */
export interface IndianState {
  code: string;
  name: string;
}

export interface Plan {
  id: string;
  code: string;
  name: string;
  maxUsers: number;
  maxMessagesPerMonth: number;
  maxCampaigns: number;
  maxKnowledgeBaseArticles: number;
  maxLeadDiscoveryBatchSize: number;
  priceMonthlyCents: number;
  currencyCode: string;
  currencySymbol: string;
  /** The price set for this country, before tax. A plan with no price for the country is not returned at all. */
  localPriceAmount: number;
  /** Credits put in the wallet once when a tenant goes onto the plan. They never expire - the plan does not. */
  starterCredits: number;
  /** Credits added to the wallet every month while on the plan. Unspent credits carry over. */
  monthlyCredits: number;
  /** The features a tenant on the plan can use. */
  features: PlatformFeature[];
  /** Tax added on top of localPriceAmount for this tenant, and what they would pay in all. */
  taxLines: TaxLine[];
  taxLocal: number;
  totalLocal: number;
}

/**
 * Renders a usage charge. A cheap month genuinely costs a fraction of a cent, which `| currency` would
 * render as "$0.00" and read as free — so anything below a cent keeps four decimals, and everything else
 * uses the ordinary two. Shared by the tenant Settings charges card and the platform usage table.
 */
export function formatCharge(amount: number, symbol = '$'): string {
  // Exactly zero is "nothing spent", not a tiny amount, so it gets the plain two decimals — a column of
  // "$0.0000" reads as noise.
  const decimals = amount === 0 || Math.abs(amount) >= 0.01 ? 2 : 4;
  return `${symbol}${amount.toFixed(decimals)}`;
}

/** RegionDto — one row of the public region catalog (GET /billing/regions, no auth required),
 * what the signup page's country picker renders. */
export interface RegionOption {
  countryCode: string;
  countryName: string;
  currencyCode: string;
  currencySymbol: string;
}

/** TimeZoneOption (GET /timezones, no auth required) — the same curated IANA timezone list backs
 * the signup page's picker, the tenant's own Workspace settings editor, and the Platform Admin
 * Console's tenant detail override. */
export interface TimeZoneOption {
  id: string;
  displayName: string;
  utcOffset: string;
}

/** SubscriptionDto — the calling tenant's current billing state. The whole object is null when
 * the tenant has no Subscription row at all yet (still on its signup trial). currentPeriodStartUtc/
 * currentPeriodEndUtc are both set together by choosing a plan (see BillingService.choosePlan), or
 * left null if the tenant's plan was only ever set by a PlatformSuperAdmin's plan override. */
export interface Subscription {
  planId: string | null;
  planName: string | null;
  status: string;
  currentPeriodStartUtc: string | null;
  currentPeriodEndUtc: string | null;
}

/** PaymentDto — one row of the calling tenant's payment history (GET /billing/payments), most
 * recent first. provider is "Simulated" for every row today (see BillingService.choosePlan) — a
 * real payment gateway's rows, once one is wired in, carry their own provider name here instead. */
export interface Payment {
  id: string;
  planName: string;
  amountCents: number;
  currencyCode: string;
  currencySymbol: string;
  localAmount: number;
  provider: string;
  paidAtUtc: string;
  /** "Subscription", "CreditPack" or "Refund" — a refund row carries negative amounts. */
  kind: string;
  /** localAmount is the price before tax; the tenant paid totalLocal. Absent on payments from before tax was recorded. */
  countryCode?: string | null;
  taxLocal?: number;
  totalLocal?: number;
  taxLines?: TaxLine[];
  amountInr?: number;
  /** "Succeeded" or "Failed". A failed row is an attempt the gateway could not complete: nothing was paid. Absent on old rows, which all succeeded. */
  status?: string;
  /** upi, card ... as the gateway reported it. */
  paymentMethod?: string | null;
  failureReason?: string | null;
  /** The gateway's own references, for a payment made through one. */
  transactionId?: string | null;
  invoiceId?: string | null;
}

// ---------------------------------------------------------------------------
// Prepaid quota, credits, alerts and refunds. Every enum below is a plain int on the wire (the API
// has no string-enum converter) — the numbers mirror the backend enums exactly.
// ---------------------------------------------------------------------------

export enum QuotaType {
  /** The five types below are retired: there is one credit wallet now. They only appear on old ledger rows. */
  WhatsAppMessages = 0,
  AiConversations = 1,
  LeadCandidates = 2,
  ContentGenerations = 3,
  VideoRenders = 4,
  /** The single wallet every feature spends from. */
  Credits = 5,
}

export const QUOTA_TYPE_LABELS: Record<QuotaType, string> = {
  [QuotaType.WhatsAppMessages]: 'WhatsApp messages',
  [QuotaType.AiConversations]: 'AI conversations',
  [QuotaType.LeadCandidates]: 'Lead candidates',
  [QuotaType.ContentGenerations]: 'Content generations',
  [QuotaType.VideoRenders]: 'Video renders',
  [QuotaType.Credits]: 'Credits',
};

export const QUOTA_TYPE_ICONS: Record<QuotaType, string> = {
  [QuotaType.WhatsAppMessages]: 'chat',
  [QuotaType.AiConversations]: 'smart_toy',
  [QuotaType.LeadCandidates]: 'travel_explore',
  [QuotaType.ContentGenerations]: 'auto_awesome',
  [QuotaType.VideoRenders]: 'movie',
  [QuotaType.Credits]: 'toll',
};

/** The wallets a tenant has: one. */
export const QUOTA_TYPES: QuotaType[] = [QuotaType.Credits];

export enum QuotaGrantOrigin {
  PlanAllocation = 0,
  CreditPurchase = 1,
  Adjustment = 2,
  Trial = 3,
}

export const QUOTA_GRANT_ORIGIN_LABELS: Record<QuotaGrantOrigin, string> = {
  [QuotaGrantOrigin.PlanAllocation]: 'Included in plan',
  [QuotaGrantOrigin.CreditPurchase]: 'Purchased credits',
  [QuotaGrantOrigin.Adjustment]: 'Adjustment',
  [QuotaGrantOrigin.Trial]: 'Trial plan credits',
};

export enum QuotaEntryType {
  Allocation = 0,
  Purchase = 1,
  Consumption = 2,
  ConsumptionReversal = 3,
  AdjustmentCredit = 4,
  AdjustmentDebit = 5,
  Expiry = 6,
  RefundClawback = 7,
  RefundHold = 8,
  RefundRelease = 9,
}

/** The short value shown in the Credits column of a tenant's credit history: what happened to the credits. */
export const QUOTA_ENTRY_ACTION_LABELS: Record<QuotaEntryType, string> = {
  [QuotaEntryType.Allocation]: 'Plan credit',
  [QuotaEntryType.Purchase]: 'Purchased',
  [QuotaEntryType.Consumption]: 'Used',
  [QuotaEntryType.ConsumptionReversal]: 'Returned',
  [QuotaEntryType.AdjustmentCredit]: 'Added (adjustment)',
  [QuotaEntryType.AdjustmentDebit]: 'Removed (adjustment)',
  [QuotaEntryType.Expiry]: 'Expired',
  [QuotaEntryType.RefundClawback]: 'Refunded',
  [QuotaEntryType.RefundHold]: 'Refund held',
  [QuotaEntryType.RefundRelease]: 'Hold released',
};

export const QUOTA_ENTRY_LABELS: Record<QuotaEntryType, string> = {
  [QuotaEntryType.Allocation]: 'Renew Plan allocation',
  [QuotaEntryType.Purchase]: 'Credits purchased',
  [QuotaEntryType.Consumption]: 'Used',
  [QuotaEntryType.ConsumptionReversal]: 'Returned (failed send)',
  [QuotaEntryType.AdjustmentCredit]: 'Adjustment (added)',
  [QuotaEntryType.AdjustmentDebit]: 'Adjustment (removed)',
  [QuotaEntryType.Expiry]: 'Expired',
  [QuotaEntryType.RefundClawback]: 'Refund',
  [QuotaEntryType.RefundHold]: 'Held for refund',
  [QuotaEntryType.RefundRelease]: 'Refund hold released',
};

/** Renders a unit count — WhatsApp weights make quarter-units possible, so up to two decimals, none when whole. */
export function formatUnits(units: number): string {
  return units.toLocaleString(undefined, { maximumFractionDigits: 2 });
}

export interface QuotaGrant {
  id: string;
  origin: QuotaGrantOrigin;
  unitsGranted: number;
  unitsRemaining: number;
  expiresAtUtc: string;
}

export interface QuotaBalance {
  quotaType: QuotaType;
  balance: number;
  /** Everything the live grants started with, including ones already used up — so "used it all" (balance 0,
   * capacity above 0) reads differently from "never had any" (both 0). `grants` lists only those with units left. */
  capacity: number;
  grants: QuotaGrant[];
}

export interface QuotaLedgerEntry {
  id: string;
  quotaType: QuotaType;
  /** The feature the entry was for (a spend, or a give-back), or null for an allocation, purchase or expiry. */
  feature?: PlatformFeature | null;
  entryType: QuotaEntryType;
  unitsDelta: number;
  balanceAfter: number;
  grantId: string | null;
  referenceType: string | null;
  referenceId: string | null;
  note: string | null;
  occurredAtUtc: string;
  /** For an AI reply, the start of the customer's message it answered (the workspace's own history only). */
  customerText?: string | null;
}

/** The whole credit history at a glance (GET /platform/tenants/{id}/quota/ledger/summary). Units on ByEntryType are signed; UnitsUsed is positive. */
export interface QuotaLedgerSummary {
  totalEntries: number;
  byEntryType: { entryType: QuotaEntryType; count: number; units: number }[];
  byFeature: { feature: PlatformFeature; count: number; unitsUsed: number }[];
  /** One point per calendar day (UTC), oldest first; date is yyyy-MM-dd. */
  daily: { date: string; purchased: number; used: number }[];
  /** Test chat replies in the range: free, so not among the entries or the credits above. */
  testChatReplies?: number;
}

/** One reply the AI gave in the tenant's Test chat (GET /billing/quota/test-chat). It reached the AI provider but took no credits. */
export interface TestChatCall {
  id: string;
  occurredAtUtc: string;
  model: string | null;
  /** The start of what was typed in the test. */
  text?: string | null;
}

export interface QuotaLedgerQuery {
  page?: number;
  pageSize?: number;
  sortBy?: string;
  sortDir?: 'asc' | 'desc';
  quotaType?: QuotaType;
  feature?: PlatformFeature;
  /** Only movements of this kind (e.g. Purchase, Consumption). */
  entryType?: QuotaEntryType;
  /** First and last day to include, as yyyy-MM-dd (UTC days). */
  from?: string;
  to?: string;
}

/** Where the credit an AI request spent came from. A trial allowance is never purchased credit. */
export enum AiUsageSource {
  Trial = 0,
  Paid = 1,
}

export enum AiTransactionStatus {
  /** Credit spent, provider call under way. */
  Authorized = 0,
  Completed = 1,
  /** The platform or provider failed and the credit was given back. */
  Failed = 2,
  /** Refused before anything was spent. */
  Blocked = 3,
}

export enum AiDenialReason {
  None = 0,
  TrialLimitReached = 1,
  TrialExpired = 2,
  InsufficientCredits = 3,
  SubscriptionExpired = 4,
  SubscriptionCancelled = 5,
  AccountInactive = 6,
}

export const AI_TRANSACTION_STATUS_LABELS: Record<AiTransactionStatus, string> = {
  [AiTransactionStatus.Authorized]: 'In progress',
  [AiTransactionStatus.Completed]: 'Completed',
  [AiTransactionStatus.Failed]: 'Failed — credit returned',
  [AiTransactionStatus.Blocked]: 'Not run',
};

export const AI_USAGE_SOURCE_LABELS: Record<AiUsageSource, string> = {
  [AiUsageSource.Trial]: 'Free trial',
  [AiUsageSource.Paid]: 'Credits',
};

/** The sentence shown wherever an AI request was refused for want of credit. */
export const INSUFFICIENT_AI_CREDITS_MESSAGE =
  'Insufficient AI credits. Please purchase additional credits to continue using this feature.';

/** AiTransactionDto — one metered AI request: what it cost, what happened, and why it was refused if it was. */
export interface AiTransaction {
  id: string;
  operation: string;
  source: AiUsageSource;
  status: AiTransactionStatus;
  denialReason: AiDenialReason;
  provider: string;
  model: string;
  creditsBefore: number;
  creditsConsumed: number;
  creditsAfter: number;
  creditsRefunded: number;
  failureReason: string | null;
  requestedAtUtc: string;
  completedAtUtc: string | null;
}

/** CreditPackDto — priced in the tenant's own currency; priceCents stays the base USD price. */
export interface CreditPack {
  id: string;
  quotaType: QuotaType;
  name: string;
  units: number;
  priceCents: number;
  currencyCode: string;
  currencySymbol: string;
  localPriceAmount: number;
  taxLines: TaxLine[];
  taxLocal: number;
  totalLocal: number;
}

export interface BillingCapabilities {
  /** Whether the platform operator has switched refund requests on for this tenant. */
  refundRequestsEnabled: boolean;
}

export interface BillingAlertSettings {
  email: string | null;
  phoneE164: string | null;
  whatsAppEnabled: boolean;
}

export enum DeliveryStatus {
  NotAttempted = 0,
  Sent = 1,
  Failed = 2,
  Skipped = 3,
}

export enum TenantNotificationKind {
  QuotaLow20 = 0,
  QuotaLow5 = 1,
  QuotaExhausted = 2,
  CreditsExpiring14 = 3,
  CreditsExpiring3 = 4,
  RefundApproved = 5,
  RefundRejected = 6,
  RefundExpired = 7,
  /** The plan's billing period ends in a week: it renews (and is charged), or cannot renew. */
  PlanExpiring7 = 8,
  /** ...and the day before. */
  PlanExpiring1 = 9,
  /** A self-service background job (campaign sending, lead discovery) has started running. */
  JobStarted = 10,
  /** ...and finished. */
  JobCompleted = 11,
  /** A platform operator added units to one of your quotas. */
  CreditsAdded = 12,
  /** Meta approved one of your message templates - campaigns can use it. */
  TemplateApproved = 13,
  /** Meta rejected, paused or disabled one of your message templates - it can no longer be sent. */
  TemplateNeedsAttention = 14,
  /** Your plan's period ended but it could not renew, so no new quota was added. */
  PlanRenewalFailed = 15,
  /** Your WhatsApp access token could not be renewed, or is about to lapse with nothing able to renew it. */
  WhatsAppTokenFailing = 16,
  /** Someone's account was locked after repeated wrong passwords - a forgotten password, or someone guessing. */
  AccountLocked = 17,
  /** Customer discovery did not start: the WhatsApp Consent Page is incomplete, unpublished or switched off. Nothing was charged. */
  ConsentPageSetupRequired = 21,
  /** A customer agreed a demo, visit or similar with your AI assistant: be ready for it. */
  NextStepBooked = 22,
  /** The platform team attached the video you asked for in the Story studio. */
  StoryVideoReady = 23,
  /** The platform team could not make the video you asked for: the credits were refunded, and the notice says why. */
  StoryVideoRejected = 24,
}

export interface TenantNotification {
  id: string;
  kind: TenantNotificationKind;
  quotaType: QuotaType | null;
  title: string;
  body: string;
  emailStatus: DeliveryStatus;
  whatsAppStatus: DeliveryStatus;
  createdAt: string;
  acknowledged: boolean;
}

/** Body of POST /billing/notifications/test. quotaType is required for the three quota-threshold
 * kinds (QuotaLow20/QuotaLow5/QuotaExhausted) and ignored otherwise. */
export interface SendTestNotificationRequest {
  kind: TenantNotificationKind;
  quotaType: QuotaType | null;
}

/** Every kind a tenant Admin can trigger a real test of, for the Test notifications page. */
export const TEST_NOTIFICATION_KINDS = [
  TenantNotificationKind.QuotaLow20,
  TenantNotificationKind.QuotaLow5,
  TenantNotificationKind.QuotaExhausted,
  TenantNotificationKind.CreditsExpiring14,
  TenantNotificationKind.CreditsExpiring3,
  TenantNotificationKind.RefundApproved,
  TenantNotificationKind.RefundRejected,
  TenantNotificationKind.RefundExpired,
  TenantNotificationKind.PlanExpiring7,
  TenantNotificationKind.PlanExpiring1,
] as const;

/** True for the three kinds SendTestNotificationRequest.quotaType is required for. */
export function notificationKindNeedsQuotaType(kind: TenantNotificationKind): boolean {
  return kind === TenantNotificationKind.QuotaLow20 || kind === TenantNotificationKind.QuotaLow5 || kind === TenantNotificationKind.QuotaExhausted;
}

/** A short label for each kind, for the Test notifications page's list. */
export const NOTIFICATION_KIND_LABELS: Record<TenantNotificationKind, string> = {
  [TenantNotificationKind.QuotaLow20]: 'Quota running low (under 20%)',
  [TenantNotificationKind.QuotaLow5]: 'Quota almost gone (under 5%)',
  [TenantNotificationKind.QuotaExhausted]: 'Quota exhausted',
  [TenantNotificationKind.CreditsExpiring14]: 'Purchased credits expiring in 14 days',
  [TenantNotificationKind.CreditsExpiring3]: 'Purchased credits expiring in 3 days',
  [TenantNotificationKind.RefundApproved]: 'Refund approved',
  [TenantNotificationKind.RefundRejected]: 'Refund declined',
  [TenantNotificationKind.RefundExpired]: 'Refund request expired',
  [TenantNotificationKind.PlanExpiring7]: 'Plan renews in 7 days',
  [TenantNotificationKind.PlanExpiring1]: 'Plan renews tomorrow',
  [TenantNotificationKind.JobStarted]: 'Background job started',
  [TenantNotificationKind.JobCompleted]: 'Background job completed',
  [TenantNotificationKind.CreditsAdded]: 'Credits added',
  [TenantNotificationKind.TemplateApproved]: 'Message template approved',
  [TenantNotificationKind.TemplateNeedsAttention]: 'Message template rejected or paused',
  [TenantNotificationKind.PlanRenewalFailed]: 'Plan could not renew',
  [TenantNotificationKind.WhatsAppTokenFailing]: 'WhatsApp access token failing',
  [TenantNotificationKind.AccountLocked]: 'Account locked after wrong passwords',
  [TenantNotificationKind.ConsentPageSetupRequired]: 'WhatsApp Consent Page setup required',
  [TenantNotificationKind.NextStepBooked]: 'Customer booked a demo or visit',
  [TenantNotificationKind.StoryVideoReady]: 'Your requested video is ready',
  [TenantNotificationKind.StoryVideoRejected]: 'Your credits were refunded for a video',
};

/** True for the alerts that mean something has stopped or is about to — drawn in a warning colour. */
export function isUrgentNotification(kind: TenantNotificationKind): boolean {
  return (
    kind === TenantNotificationKind.QuotaExhausted ||
    kind === TenantNotificationKind.QuotaLow5 ||
    kind === TenantNotificationKind.CreditsExpiring3 ||
    kind === TenantNotificationKind.PlanExpiring1 ||
    kind === TenantNotificationKind.TemplateNeedsAttention ||
    kind === TenantNotificationKind.PlanRenewalFailed ||
    kind === TenantNotificationKind.WhatsAppTokenFailing ||
    kind === TenantNotificationKind.AccountLocked ||
    kind === TenantNotificationKind.ConsentPageSetupRequired
  );
}

/** Where opening a notification should go - the screen where the thing it is about can be dealt with. */
export function tenantNotificationRoute(kind: TenantNotificationKind): string {
  switch (kind) {
    case TenantNotificationKind.TemplateApproved:
    case TenantNotificationKind.TemplateNeedsAttention:
      return '/message-templates';
    case TenantNotificationKind.WhatsAppTokenFailing:
      return '/tenant-settings';
    case TenantNotificationKind.AccountLocked:
      return '/audit-log';
    case TenantNotificationKind.ConsentPageSetupRequired:
      return '/consent-page-settings';
    case TenantNotificationKind.NextStepBooked:
      return '/conversations';
    case TenantNotificationKind.StoryVideoReady:
    case TenantNotificationKind.StoryVideoRejected:
      return '/content-studio/stories';
    case TenantNotificationKind.JobStarted:
    case TenantNotificationKind.JobCompleted:
      return '/tenant-settings/jobs';
    case TenantNotificationKind.PlanRenewalFailed:
    case TenantNotificationKind.PlanExpiring7:
    case TenantNotificationKind.PlanExpiring1:
      return '/billing';
    default:
      return '/billing/wallet';
  }
}

/** The label of the button on a notification that asks the tenant to do something, or null when opening it is all there is to do. */
export function tenantNotificationActionLabel(kind: TenantNotificationKind): string | null {
  return kind === TenantNotificationKind.ConsentPageSetupRequired ? 'Complete Setup' : null;
}

export enum RefundStatus {
  Requested = 0,
  Refunded = 1,
  Rejected = 2,
  Failed = 3,
  Cancelled = 4,
  Expired = 5,
}

export const REFUND_STATUS_LABELS: Record<RefundStatus, string> = {
  [RefundStatus.Requested]: 'Waiting for review',
  [RefundStatus.Refunded]: 'Refunded',
  [RefundStatus.Rejected]: 'Declined',
  [RefundStatus.Failed]: 'Payout failed',
  [RefundStatus.Cancelled]: 'Withdrawn',
  [RefundStatus.Expired]: 'Closed (no answer)',
};

export interface RefundEligibility {
  paymentId: string;
  eligible: boolean;
  reason: string | null;
  amountCents: number;
  localAmount: number;
  currencyCode: string;
  currencySymbol: string;
  windowEndsAtUtc: string | null;
}

export interface RefundRequest {
  id: string;
  tenantId: string;
  tenantName: string;
  paymentId: string;
  paymentDescription: string;
  status: RefundStatus;
  reason: string;
  eligibleAmountCents: number;
  eligibleLocalAmount: number;
  currencyCode: string;
  currencySymbol: string;
  refundedAmountCents: number | null;
  refundedLocalAmount: number | null;
  reviewNote: string | null;
  failureReason: string | null;
  createdAt: string;
  reviewedAtUtc: string | null;
}

// ---------------------------------------------------------------------------
// UPI AutoPay: paying for a plan automatically each month through a Razorpay mandate.
// Every status here comes from the server, which takes it from Razorpay - never from the browser.
// ---------------------------------------------------------------------------

/** Whether this tenant pays for plans through AutoPay, and if not, why. */
export interface AutoPayAvailability {
  available: boolean;
  reason: string | null;
  /** "test" or "live" - which Razorpay keys the platform is using. */
  mode: string | null;
}

/** What the screen shows for a mandate. */
export type AutoPayStatus =
  | 'PendingAuthorization'
  | 'PaymentPending'
  | 'Active'
  | 'PastDue'
  | 'Halted'
  | 'Paused'
  | 'CancellationScheduled'
  | 'Cancelled'
  | 'Expired';

export const AUTOPAY_STATUS_LABELS: Record<AutoPayStatus, string> = {
  PendingAuthorization: 'Pending authorization',
  PaymentPending: 'Payment pending',
  Active: 'Active',
  PastDue: 'Past due',
  Halted: 'Halted',
  Paused: 'Paused',
  CancellationScheduled: 'Cancellation scheduled',
  Cancelled: 'Cancelled',
  Expired: 'Expired',
};

/** What a checkout returns: where the tenant authorises the mandate. Getting this back is not a payment. */
export interface AutoPayCheckout {
  id: string;
  subscriptionId: string;
  status: AutoPayStatus;
  authorizationUrl: string;
  keyId: string;
  mode: string;
  /** The monthly debit in paise, tax included. */
  amountMinor: number;
  currency: string;
  planName: string;
}

/** One mandate as the tenant sees it. */
export interface AutoPaySubscription {
  id: string;
  subscriptionId: string;
  planId: string;
  planName: string;
  status: AutoPayStatus;
  /** Razorpay's own state, for support. */
  gatewayStatus: string;
  /** The monthly debit in rupees, tax included. */
  amount: number;
  currencyCode: string;
  billingFrequency: string;
  currentPeriodStartUtc: string | null;
  currentPeriodEndUtc: string | null;
  /** When Razorpay next debits; null when it will not renew. */
  nextRenewalUtc: string | null;
  autoRenew: boolean;
  cancelAtCycleEnd: boolean;
  cancelledAtUtc: string | null;
  paymentMethod: string | null;
  /** Where to authorise it - set only while it waits for that. */
  authorizationUrl: string | null;
  mode: string;
  createdAt: string;
}

/** One invoice Razorpay raised for a billing cycle. */
export interface AutoPayInvoice {
  invoiceId: string;
  invoiceNumber: string | null;
  /** Razorpay's own: draft, issued, partially_paid, paid, expired, cancelled. */
  status: string;
  amount: number;
  amountPaid: number;
  currencyCode: string;
  issuedAtUtc: string | null;
  paidAtUtc: string | null;
  periodStartUtc: string | null;
  periodEndUtc: string | null;
  transactionId: string | null;
  url: string | null;
}

/** The mandate is still on its way to being confirmed: worth asking the server again. */
export function autoPayIsWaiting(status: AutoPayStatus): boolean {
  return status === 'PendingAuthorization' || status === 'PaymentPending';
}

/** The mandate is authorised and not finished - another one cannot be started beside it. */
export function autoPayIsRunning(status: AutoPayStatus): boolean {
  return status !== 'PendingAuthorization' && status !== 'Cancelled' && status !== 'Expired';
}
