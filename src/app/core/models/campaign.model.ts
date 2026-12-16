import { parseUtc } from '../utils/utc-date';

/** Campaign.Status. */
export enum CampaignStatus {
  Draft = 'Draft',
  Scheduled = 'Scheduled',
  Running = 'Running',
  Paused = 'Paused',
  Stopped = 'Stopped',
  Completed = 'Completed',
}

/** Display order for the campaign status legend — lifecycle order, not alphabetical. */
export const CAMPAIGN_STATUS_ORDER: CampaignStatus[] = [
  CampaignStatus.Draft,
  CampaignStatus.Scheduled,
  CampaignStatus.Running,
  CampaignStatus.Paused,
  CampaignStatus.Stopped,
  CampaignStatus.Completed,
];

/** One-line description for each status, shown as the legend chip's tooltip. */
export const CAMPAIGN_STATUS_DESCRIPTIONS: Record<CampaignStatus, string> = {
  [CampaignStatus.Draft]: 'Not started yet. Name, description, steps and audience can all still be edited freely, and it can be deleted.',
  [CampaignStatus.Scheduled]: 'Has a future scheduled start date/time and will begin sending automatically once that time arrives.',
  [CampaignStatus.Running]: 'Actively sending Initial messages and follow-ups to its audience right now.',
  [CampaignStatus.Paused]: 'Temporarily halted — sending stops, but steps stay editable and it can be resumed from where it left off.',
  [CampaignStatus.Stopped]: 'Manually stopped. Everyone still awaiting a follow-up was force-completed. Can be resumed or deleted (deleting also erases its message history).',
  [CampaignStatus.Completed]: 'Closed automatically — everyone in the audience finished, or the end date passed. View only; history stays available and it can be deleted.',
};

/**
 * A campaign step's display name is derived from its position, not a fixed set of
 * members — CampaignStepTypeName on the backend replaced what used to be a closed
 * CampaignStepType enum (Initial + FollowUp1-4 only) specifically so a campaign can
 * carry any number of follow-ups. 0 is always "Initial"; every StepNumber above 0 is
 * "FollowUp{N}". Mirror these two functions exactly, or the two sides part ways on what
 * a given step is called.
 */
export function formatStepTypeName(stepNumber: number): string {
  return stepNumber <= 0 ? 'Initial' : `FollowUp${stepNumber}`;
}

const FOLLOW_UP_PATTERN = /^FollowUp(\d+)$/i;

/** Inverse of formatStepTypeName. Returns null for anything that isn't "Initial" or
 * "FollowUp" followed by a positive integer. */
export function parseStepTypeName(value: string): number | null {
  if (value.trim().toLowerCase() === 'initial') {
    return 0;
  }
  const match = FOLLOW_UP_PATTERN.exec(value.trim());
  if (!match) {
    return null;
  }
  const n = Number(match[1]);
  return n > 0 ? n : null;
}

/**
 * CampaignService.UpsertStepAsync requires every earlier position (Initial included) to
 * already exist before a step can be attached — the send pipeline walks the sequence one
 * position at a time and a true gap (no step there at all, not just an inactive one)
 * makes it give up and mark the customer Completed, silently dropping every follow-up
 * after the gap. So there is always exactly one addable position: one past whatever is
 * highest right now (0 — Initial — if the campaign has no steps yet). There is no upper
 * bound, unlike the fixed FollowUp1-4 set this replaced.
 */
export function nextStepNumber(steps: { stepNumber: number }[]): number {
  return steps.length === 0 ? 0 : Math.max(...steps.map((s) => s.stepNumber)) + 1;
}

/**
 * Mirrors RemoveStepAsync's matching rule: a step can only be removed if it is the last
 * one in the sequence — removing one out from under a later step would open the same
 * unfillable gap nextStepNumber exists to prevent on the way in.
 */
export function isLastStep(stepNumber: number, allStepNumbers: number[]): boolean {
  return !allStepNumbers.some((n) => n > stepNumber);
}

/**
 * CampaignCustomerStatus — the keys of CampaignProgressDto.byStatus. Which step a customer is
 * on is not part of this enum (it lives in CurrentStepNumber, not exposed here) — collapsing
 * "InitialSent", "FollowUp1Sent" etc. into AwaitingResponse keeps this small.
 */
export enum CampaignCustomerStatus {
  Pending = 'Pending',
  AwaitingResponse = 'AwaitingResponse',
  Responded = 'Responded',
  OptedOut = 'OptedOut',
  HandedOff = 'HandedOff',
  Completed = 'Completed',
  Failed = 'Failed',
  /** Consent is on record and the campaign is running, but the first message has no approved content yet. Resumes by itself. */
  WaitingForContent = 'WaitingForContent',
}

/** Display order for the progress breakdown — active states first, terminal states after. */
export const CAMPAIGN_CUSTOMER_STATUS_ORDER: CampaignCustomerStatus[] = [
  CampaignCustomerStatus.Pending,
  CampaignCustomerStatus.WaitingForContent,
  CampaignCustomerStatus.AwaitingResponse,
  CampaignCustomerStatus.Responded,
  CampaignCustomerStatus.HandedOff,
  CampaignCustomerStatus.Completed,
  CampaignCustomerStatus.OptedOut,
  CampaignCustomerStatus.Failed,
];

/** One-line description for each customer status, mirroring CampaignCustomerStatus's own doc
 * comments on the backend enum — shown as the audience legend chip's tooltip. */
export const CAMPAIGN_CUSTOMER_STATUS_DESCRIPTIONS: Record<CampaignCustomerStatus, string> = {
  [CampaignCustomerStatus.Pending]: 'Attached to the campaign — the Initial message has not gone out yet.',
  [CampaignCustomerStatus.AwaitingResponse]: 'A message has gone out; waiting for a reply or the next scheduled follow-up.',
  [CampaignCustomerStatus.Responded]: 'The customer replied. Automation for this campaign stops here.',
  [CampaignCustomerStatus.OptedOut]: 'Opted out during this campaign — no further messages will be sent. Terminal.',
  [CampaignCustomerStatus.HandedOff]: 'Escalated to a human agent — automation for this campaign stops here. Terminal.',
  [CampaignCustomerStatus.Completed]: 'Every configured step was sent with no reply. Terminal.',
  [CampaignCustomerStatus.Failed]: 'Every send attempt for the current step exhausted its retries. Terminal.',
  [CampaignCustomerStatus.WaitingForContent]:
    'Consent is recorded but the first message has no approved content yet. It goes out once, as soon as the content is ready.',
};

/**
 * Server defaults from CampaignOptions ("Campaigns" config section) — configurable there, so
 * these are a fast-fail hint for the form, not the authority. The server re-validates regardless.
 */
export const DEFAULT_MIN_STEP_MEDIA = 2;
export const DEFAULT_MAX_STEP_MEDIA = 5;

export interface CampaignStep {
  id: string;
  /** "Initial" or "FollowUp{N}" — see formatStepTypeName/parseStepTypeName. */
  stepType: string;
  stepNumber: number;
  delayDaysAfterPrevious: number;
  messageText: string | null;
  messageTemplateId: string | null;
  messageTemplateName: string | null;
  isActive: boolean;
  mediaAssetIds: string[];
}

/** CampaignDto. Steps arrive embedded — there is no separate steps list endpoint. */
export interface Campaign {
  id: string;
  name: string;
  description: string | null;
  status: CampaignStatus | string;
  scheduledStartAt: string | null;
  createdBy: string;
  startedAt: string | null;
  stoppedAt: string | null;
  audienceCount: number;
  steps: CampaignStep[];
  createdAt: string;
  /** Set when the tenant retired the campaign (kept as a record, closed to change). */
  retiredAt?: string | null;
  retiredReason?: string | null;
}

export interface CreateCampaignRequest {
  name: string;
  description?: string | null;
  scheduledStartAt?: string | null;
}

export type UpdateCampaignRequest = CreateCampaignRequest;

export interface UpsertCampaignStepRequest {
  stepType: string;
  delayDaysAfterPrevious: number;
  /** No longer sent by the step form: customers see the approved Meta template body, and the API fills the
   * template's variables from that template's own body. Still accepted (and optional) for older callers. */
  messageText?: string;
  messageTemplateId?: string | null;
  mediaAssetIds: string[];
  isActive: boolean;
}

/**
 * SetCampaignAudienceRequest. There is no endpoint to list or remove a campaign's attached
 * customers — only to add more by tag or id — so the UI can show a count but not a roster.
 */
export interface SetCampaignAudienceRequest {
  tagNames?: string[];
  customerIds?: string[];
}

export interface SetCampaignAudienceResult {
  totalMatched: number;
  addedCount: number;
  alreadyAttachedCount: number;
  notOptedInCount: number;
}

/**
 * CampaignAudienceMemberDto — one row of the roster behind SetCampaignAudienceResult's
 * counts. `currentStepNumber` is -1 until the first message actually sends.
 */
export interface CampaignAudienceMember {
  customerId: string;
  phoneNumberE164: string;
  firstName: string | null;
  lastName: string | null;
  status: CampaignCustomerStatus | string;
  currentStepNumber: number;
  lastMessageSentAt: string | null;
  nextFollowUpDueAt: string | null;
  stoppedReason: string | null;
  /** The customer's own opt-in status - not the campaign status above. */
  optInStatus?: string;
}

export interface CampaignProgress {
  campaignId: string;
  totalCustomers: number;
  byStatus: Record<string, number>;
}

/** Message.Status for a campaign-originated send. */
export enum CampaignMessageStatus {
  Queued = 'Queued',
  Sent = 'Sent',
  Delivered = 'Delivered',
  Read = 'Read',
  Failed = 'Failed',
}

/** CampaignMessageHistoryDto — one message this campaign has sent, newest first. */
export interface CampaignMessageHistoryEntry {
  messageId: string;
  customerId: string;
  phoneNumberE164: string;
  firstName: string | null;
  lastName: string | null;
  stepNumber: number | null;
  templateName: string | null;
  text: string | null;
  status: CampaignMessageStatus | string;
  failureReason: string | null;
  sentAt: string | null;
  deliveredAt: string | null;
  readAt: string | null;
  createdAt: string;
}

/** CampaignHistoryFilter — optional column filters for getHistory, additive with its Search
 * (which matches the customer's name/phone, same as the audience roster's own Search). */
export interface CampaignHistoryFilter {
  status?: string;
  stepNumber?: number;
  templateName?: string;
  /** "YYYY-MM-DD" — inclusive lower bound on when the message was created. */
  from?: string;
  /** "YYYY-MM-DD" — inclusive upper bound on when the message was created. */
  to?: string;
}

/** RetryMessageResult — the outcome of manually retrying one failed message. */
export interface RetryMessageResult {
  sent: boolean;
  status: CampaignMessageStatus | string;
  failureReason: string | null;
}

export function campaignMessageStatusChipClass(status: string): string {
  switch (status) {
    case CampaignMessageStatus.Delivered:
    case CampaignMessageStatus.Read:
    case CampaignMessageStatus.Sent:
      return 'status-chip status-chip--running';
    case CampaignMessageStatus.Failed:
      return 'status-chip status-chip--stopped';
    default:
      return 'status-chip status-chip--draft';
  }
}

/**
 * CampaignService.RequireStatus rules, mirrored so the UI never offers an action the API
 * refuses. Edit is Draft, Scheduled, or Paused — a Scheduled campaign hasn't sent anything
 * yet, so its name/description/date are still safe to change; Running is excluded since a
 * live campaign's schedule should not shift under it. Clearing the date on a Scheduled
 * campaign falls it back to Draft server-side (nothing would ever promote it out of
 * Scheduled again with no date to promote on).
 */
export function canEditCampaign(status: string): boolean {
  return (
    status === CampaignStatus.Draft ||
    status === CampaignStatus.Scheduled ||
    status === CampaignStatus.Paused
  );
}

/**
 * CampaignService.DeleteAsync: Draft, Stopped or Completed only, hard delete. A Draft campaign never
 * has Messages (nothing sends before Start), so there's nothing to lose; a Stopped one
 * usually does, and DeleteAsync removes those right along with it — there is no way to
 * keep a record of what was sent once the campaign itself is gone. Anything still live
 * (Scheduled/Running/Paused) must be Stopped first.
 */
export function canDeleteCampaign(status: string): boolean {
  return (
    status === CampaignStatus.Draft ||
    status === CampaignStatus.Stopped ||
    status === CampaignStatus.Completed
  );
}

export function canEditSteps(status: string): boolean {
  return status === CampaignStatus.Draft || status === CampaignStatus.Paused;
}

export function canSetAudience(status: string): boolean {
  return status !== CampaignStatus.Stopped && status !== CampaignStatus.Completed;
}

export function canStartCampaign(status: string): boolean {
  return status === CampaignStatus.Draft;
}

export function canResumeCampaign(status: string): boolean {
  return status === CampaignStatus.Paused || status === CampaignStatus.Stopped;
}

/** POST /campaigns/{id}/force-next-step is refused unless the campaign is Running. */
export function canForceNextStep(status: string): boolean {
  return status === CampaignStatus.Running;
}

/** Who force-next-step acts on: customers not yet sent the Initial step, or awaiting a follow-up. Anyone
 * who replied, opted out, was handed off or finished has nothing left to send. */
export function isAwaitingNextStep(customerStatus: string): boolean {
  return (
    customerStatus === CampaignCustomerStatus.Pending ||
    customerStatus === CampaignCustomerStatus.WaitingForContent ||
    customerStatus === CampaignCustomerStatus.AwaitingResponse
  );
}

export function canPauseCampaign(status: string): boolean {
  return status === CampaignStatus.Running || status === CampaignStatus.Scheduled;
}

export function canStopCampaign(status: string): boolean {
  return status !== CampaignStatus.Stopped && status !== CampaignStatus.Completed;
}

/**
 * Not a field the API returns — CampaignDto has no end-date concept server-side (see
 * CampaignDtos.cs). This projects one client-side:
 *  - A Stopped campaign's real end is StoppedAt — it actually stopped there, so this is
 *    exact, not an estimate.
 *  - Otherwise it's an estimate: the start date (StartedAt once running, else
 *    ScheduledStartAt) plus the total delay across every currently active step. This
 *    mirrors CampaignSendService.ProcessOneAsync, which schedules each active step's
 *    NextFollowUpDueAt as `now.AddDays(step.DelayDaysAfterPrevious)` off of whenever the
 *    previous one actually sent — summing every active step's own delay gives the same
 *    total regardless of send order, since it's a plain sum.
 *  - null when there isn't a start date yet at all (Draft with nothing scheduled), or when
 *    there isn't at least one active step yet — with no steps configured there is nothing
 *    to project a finish from, and start-date-plus-zero would silently read as "finishes
 *    the same day it starts" instead of "not calculable yet". Recomputes automatically as
 *    steps are added, since this reads straight off campaign.steps every time it's called.
 * Inactive steps contribute nothing: the send pipeline skips them entirely rather than
 * pausing on them (see isLastStep's remarks on gap-tolerance).
 */
export interface CampaignEndDate {
  date: Date;
  /** false only for a Stopped or Completed campaign's actual StoppedAt. */
  isEstimate: boolean;
}

export function campaignEndDate(campaign: {
  status: string;
  startedAt?: string | null;
  scheduledStartAt?: string | null;
  stoppedAt?: string | null;
  steps: { isActive: boolean; delayDaysAfterPrevious: number }[];
}): CampaignEndDate | null {
  // A Completed campaign closes itself and records when in StoppedAt, same as a manual Stop.
  if ((campaign.status === CampaignStatus.Stopped || campaign.status === CampaignStatus.Completed) && campaign.stoppedAt) {
    return { date: parseUtc(campaign.stoppedAt), isEstimate: false };
  }

  const startAt = campaign.startedAt ?? campaign.scheduledStartAt;
  if (!startAt) {
    return null;
  }

  const activeSteps = campaign.steps.filter((s) => s.isActive);
  if (activeSteps.length === 0) {
    return null;
  }

  const totalDelayDays = activeSteps.reduce((sum, s) => sum + s.delayDaysAfterPrevious, 0);

  // startedAt is a UTC instant; scheduledStartAt is the tenant's own wall-clock time and is read as written.
  const date = campaign.startedAt ? parseUtc(campaign.startedAt) : new Date(startAt);
  date.setDate(date.getDate() + totalDelayDays);
  return { date, isEstimate: true };
}

/**
 * Campaign.ScheduledStartAt is compared against IST, and the backend reads a request's
 * literal digits as IST — ignoring any 'Z'/offset suffix entirely (see
 * CreateCampaignRequest / Campaign.ScheduledStartAt's doc comments). `Date.toISOString()`
 * converts through UTC first, so for any timezone ahead of UTC (IST included) it silently
 * rolls a locally-picked midnight back onto the previous calendar day before the backend
 * ever sees it — the exact "picking the previous day" bug this exists to avoid. This
 * writes the Date's own local year/month/day/time fields (what the datepicker actually
 * set) out as literal digits instead, with no timezone conversion at all.
 *
 * `time`, if given, is an "HH:mm" string (a native `<input type="time">`'s value) that
 * overrides the date's own hour/minute — the datepicker's calendar UI only ever carries a
 * date, so the time-of-day has to come from a second, separate control.
 */
export function toScheduledStartAtRequest(date: Date, time?: string): string {
  const pad = (n: number) => n.toString().padStart(2, '0');
  let hours = date.getHours();
  let minutes = date.getMinutes();
  const seconds = time ? 0 : date.getSeconds();
  if (time) {
    const [h, m] = time.split(':').map(Number);
    hours = Number.isFinite(h) ? h : 0;
    minutes = Number.isFinite(m) ? m : 0;
  }
  return (
    `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}` +
    `T${pad(hours)}:${pad(minutes)}:${pad(seconds)}`
  );
}

/** "HH:mm" for a native `<input type="time">`, from the same Date the time is later
 * combined back onto via toScheduledStartAtRequest — round-trips a campaign's existing
 * ScheduledStartAt into the time field when opening the form to edit it. */
export function toTimeInputValue(date: Date): string {
  const pad = (n: number) => n.toString().padStart(2, '0');
  return `${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

export function campaignStatusChipClass(status: string): string {
  switch (status) {
    case CampaignStatus.Running:
      return 'status-chip status-chip--running';
    case CampaignStatus.Scheduled:
      return 'status-chip status-chip--scheduled';
    case CampaignStatus.Paused:
      return 'status-chip status-chip--paused';
    case CampaignStatus.Stopped:
      return 'status-chip status-chip--stopped';
    case CampaignStatus.Completed:
      return 'status-chip status-chip--completed';
    default:
      return 'status-chip status-chip--draft';
  }
}

/** Reuses the same status-chip palette as campaignStatusChipClass — OptedOut and Failed share
 * the "stopped" (red) look since both are terminal and unfavorable; everything else gets its
 * own color. */
export function campaignCustomerStatusChipClass(status: string): string {
  switch (status) {
    case CampaignCustomerStatus.AwaitingResponse:
      return 'status-chip status-chip--running';
    case CampaignCustomerStatus.Responded:
      return 'status-chip status-chip--scheduled';
    case CampaignCustomerStatus.HandedOff:
    case CampaignCustomerStatus.WaitingForContent:
      return 'status-chip status-chip--paused';
    case CampaignCustomerStatus.Completed:
      return 'status-chip status-chip--completed';
    case CampaignCustomerStatus.OptedOut:
    case CampaignCustomerStatus.Failed:
      return 'status-chip status-chip--stopped';
    default:
      return 'status-chip status-chip--draft';
  }
}

/** Safe lookup for a value that's typed CampaignCustomerStatus | string at the call site (e.g.
 * CampaignAudienceMember.status) — CAMPAIGN_CUSTOMER_STATUS_DESCRIPTIONS itself can't be indexed
 * by the wider string type under strictTemplates. */
export function campaignCustomerStatusDescription(status: string): string {
  return CAMPAIGN_CUSTOMER_STATUS_DESCRIPTIONS[status as CampaignCustomerStatus] ?? '';
}

/** CampaignStepOutcome — one audience member's delivery state for one step. Message statuses,
 * plus Upcoming (still due the step) and WillNotReceive (finished/stopped before it). */
export enum CampaignStepOutcome {
  Queued = 'Queued',
  Sent = 'Sent',
  Delivered = 'Delivered',
  Read = 'Read',
  Failed = 'Failed',
  Upcoming = 'Upcoming',
  /** Due now, but the consent check holds it back (e.g. service-only consent for a promotional template). */
  Blocked = 'Blocked',
  WillNotReceive = 'WillNotReceive',
}

export const CAMPAIGN_STEP_OUTCOME_LABELS: Record<CampaignStepOutcome, string> = {
  [CampaignStepOutcome.Queued]: 'Queued',
  [CampaignStepOutcome.Sent]: 'Sent',
  [CampaignStepOutcome.Delivered]: 'Delivered',
  [CampaignStepOutcome.Read]: 'Read',
  [CampaignStepOutcome.Failed]: 'Failed',
  [CampaignStepOutcome.Upcoming]: 'Will receive',
  [CampaignStepOutcome.Blocked]: 'Blocked: consent',
  [CampaignStepOutcome.WillNotReceive]: 'Will not receive',
};

/** One-line meaning of each step outcome, shown as the filter chips' tooltips and the line under them. */
export const CAMPAIGN_STEP_OUTCOME_DESCRIPTIONS: Record<CampaignStepOutcome, string> = {
  [CampaignStepOutcome.Queued]: 'Accepted for sending and waiting to go out to WhatsApp.',
  [CampaignStepOutcome.Sent]: 'Handed to WhatsApp, but not confirmed on the customer’s phone yet.',
  [CampaignStepOutcome.Delivered]: 'Reached the customer’s phone; not opened yet.',
  [CampaignStepOutcome.Read]: 'The customer opened the message.',
  [CampaignStepOutcome.Failed]: 'WhatsApp did not accept it or delivery failed. Can be resent while the campaign is Running.',
  [CampaignStepOutcome.Upcoming]: 'Not sent yet, but still due this step — it goes out when the earlier steps and delay are done.',
  [CampaignStepOutcome.Blocked]: 'Due now but held back because the customer’s consent does not cover this message (for example service-only consent for a promotional template). It goes out by itself once consent is updated.',
  [CampaignStepOutcome.WillNotReceive]: 'Will never get this step — they replied, opted out, were handed off or the campaign ended first.',
};

/** CampaignStepDeliverySummaryDto — a step's outcome counts across the whole audience. */
export interface CampaignStepDeliverySummary {
  stepNumber: number;
  stepType: string;
  templateName: string | null;
  isActive: boolean;
  recipients: number;
  queued: number;
  sent: number;
  delivered: number;
  read: number;
  failed: number;
  upcoming: number;
  willNotReceive: number;
  blocked?: number;
}

/** CampaignStepRecipientDto — one audience member's outcome for one step. */
export interface CampaignStepRecipient {
  customerId: string;
  phoneNumberE164: string;
  firstName: string | null;
  lastName: string | null;
  outcome: CampaignStepOutcome | string;
  /** Set once a message exists for the step; the id to resend when the outcome is Failed. */
  messageId: string | null;
  failureReason: string | null;
  sentAt: string | null;
  deliveredAt: string | null;
  readAt: string | null;
  /** When an Upcoming step becomes eligible; null means the next send run. */
  dueAt: string | null;
  /** Why a WillNotReceive recipient will not get the step. */
  note: string | null;
}

/** CampaignStartInfoDto — how a Scheduled campaign gets picked up. Times are UTC instants. */
export interface CampaignStartInfo {
  status: 'NotScheduled' | 'OnTime' | 'Slow' | 'Off';
  scheduledStartAt: string | null;
  checkEveryMinutes: number | null;
  nextCheckUtc: string | null;
  cronExpression: string | null;
}

/** The note shown on a Scheduled campaign: what will happen, in plain words. `severity` picks the colour. */
export interface StartNotice {
  severity: 'info' | 'warn' | 'error';
  title: string;
  text: string;
  /** Offer "Start now" and a link to the Jobs settings. */
  offerFix: boolean;
}

/** Plain-English explanation of how a Scheduled campaign will start. `formatTime` shows a UTC instant in the viewer's timezone. */
export function describeStartInfo(
  info: CampaignStartInfo | null,
  scheduledText: string,
  formatNext: (utc: string) => string
): StartNotice | null {
  if (!info || info.status === 'NotScheduled') {
    return null;
  }
  if (info.status === 'Off') {
    return {
      severity: 'error',
      title: 'This campaign will not start by itself',
      text:
        `The automatic scheduler "Campaign initial sends" is switched off for your account, so nothing will start at ${scheduledText}. ` +
        'Switch it on in Settings > Jobs, or press Start now to send right away.',
      offerFix: true,
    };
  }
  if (info.status === 'Slow') {
    const next = info.nextCheckUtc ? ` (next check: ${formatNext(info.nextCheckUtc)})` : '';
    return {
      severity: 'warn',
      title: 'This campaign may start much later than planned',
      text:
        `Your automatic scheduler checks for due campaigns only now and then${next}, so this campaign set for ${scheduledText} can start late. ` +
        'To start on time, set the scheduler to run every 5 minutes in Settings > Jobs, or press Start now.',
      offerFix: true,
    };
  }
  const every = info.checkEveryMinutes && info.checkEveryMinutes > 1 ? `every ${info.checkEveryMinutes} minutes` : 'every minute';
  return {
    severity: 'info',
    title: 'This campaign will start by itself',
    text:
      `It is set to start on ${scheduledText}. Our automatic scheduler checks for campaigns that are due ${every}, ` +
      `so it can start up to ${info.checkEveryMinutes ?? 5} minutes after that time. You do not need to do anything. ` +
      'You can leave this page; messages go out on their own.',
    offerFix: false,
  };
}

/** CampaignConsentCheckDto — who the first message cannot reach because of consent. Shown before Start. */
export interface CampaignConsentCheck {
  stepNumber: number;
  templateName: string | null;
  templateCategory: string | null;
  recipients: number;
  blocked: number;
  blockedRecipients: CampaignStepRecipient[];
}

/** SendRunResult — the outcome of a bulk resend. */
export interface ResendFailedResult {
  considered: number;
  sent: number;
  failed: number;
  skipped: number;
  /** One plain-language line per customer that was skipped or failed (force next step only). */
  reasons?: string[];
}

/** What a "send next step now" run did, in plain words for a non-technical user, and how loudly to say it. */
export function describeForceResult(result: ResendFailedResult): { kind: 'success' | 'info' | 'error'; message: string } {
  if (result.considered === 0) {
    return { kind: 'info', message: 'Nobody is waiting for their next message right now, so there was nothing to send.' };
  }
  const notSent = result.considered - result.sent;
  const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;
  if (notSent === 0) {
    return { kind: 'success', message: `Done! ${plural(result.sent, 'message')} sent.` };
  }

  const headline =
    result.sent === 0
      ? notSent === 1
        ? 'The message was not sent.'
        : `None of the ${notSent} messages were sent.`
      : `${plural(result.sent, 'message')} sent. ${plural(notSent, 'message')} could not be sent yet.`;

  // Same reason for many customers reads once, with how many it affects.
  const counts = new Map<string, number>();
  for (const reason of result.reasons ?? []) {
    counts.set(reason, (counts.get(reason) ?? 0) + 1);
  }
  const lines = [...counts.entries()].map(([reason, n]) => (n > 1 ? `• ${reason} (${n} customers)` : `• ${reason}`));
  const why = lines.length
    ? `Why:\n${lines.join('\n')}`
    : 'Please check that the customer has given permission, the step has an approved WhatsApp template, and you have message credits left.';

  return { kind: result.sent === 0 ? 'error' : 'info', message: `${headline}\n${why}` };
}

/** "Received" means the phone got it: Delivered or Read. Sent only means WhatsApp accepted it. */
export function stepOutcomeChipClass(outcome: string): string {
  switch (outcome) {
    case CampaignStepOutcome.Delivered:
    case CampaignStepOutcome.Read:
      return 'status-chip status-chip--running';
    case CampaignStepOutcome.Sent:
    case CampaignStepOutcome.Upcoming:
      return 'status-chip status-chip--scheduled';
    case CampaignStepOutcome.Failed:
    case CampaignStepOutcome.Blocked:
      return 'status-chip status-chip--stopped';
    case CampaignStepOutcome.Queued:
      return 'status-chip status-chip--paused';
    default:
      return 'status-chip status-chip--draft';
  }
}

export function stepOutcomeLabel(outcome: string): string {
  return CAMPAIGN_STEP_OUTCOME_LABELS[outcome as CampaignStepOutcome] ?? outcome;
}

/** Longest reason RetireCampaignRequest accepts. */
export const RETIRE_REASON_MAX_LENGTH = 500;

/** CampaignService.RetireAsync: Draft, Stopped or Completed, and not already retired. Retiring keeps the
 * campaign, its audience and its messages, but closes it to change; lead discovery then starts a new one. */
export function canRetireCampaign(campaign: Pick<Campaign, 'status' | 'retiredAt'>): boolean {
  return !campaign.retiredAt && canDeleteCampaign(campaign.status);
}

/** One labelled fact inside a journey step. */
export interface CampaignJourneyDetail {
  label: string;
  value: string;
}

/** CampaignJourneyStepDto. `dimension` says which of the three separate things moved: Consent (the customer's opt-in), Campaign
 * (their processing status in this campaign) or Message (a send). `state` is the status they moved to. */
export interface CampaignJourneyStep {
  key: string;
  title: string;
  dimension: 'Consent' | 'Campaign' | 'Message' | string;
  state: string;
  occurredAtUtc: string | null;
  summary: string;
  details: CampaignJourneyDetail[];
}

/** CampaignCustomerJourneyDto — consent, campaign status and every message for one customer in one campaign, first step first. */
export interface CampaignCustomerJourney {
  customerId: string;
  customerName: string;
  phoneNumberE164: string;
  optInStatus: string;
  campaignStatus: string;
  steps: CampaignJourneyStep[];
}
