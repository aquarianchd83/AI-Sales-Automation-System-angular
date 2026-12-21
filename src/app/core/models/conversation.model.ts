import { parseUtc } from '../utils/utc-date';

/** Conversation.Mode. Human skips the AI entirely and notifies the assigned agent. AI replies on its
 * own and escalates when it should not. Hybrid answers plain questions itself, but where AI mode would
 * escalate — and while a handoff is open — it writes a draft reply for the agent instead of sending it
 * (see Conversation.suggestedReply). */
export enum ConversationMode {
  AI = 'AI',
  Human = 'Human',
  Hybrid = 'Hybrid',
}

/** Conversation.Status. */
export enum ConversationStatus {
  Open = 'Open',
  Escalated = 'Escalated',
  Closed = 'Closed',
}

/** Message.Direction. */
export enum MessageDirection {
  Outbound = 'Outbound',
  Inbound = 'Inbound',
}

/** Message.Status. Delivered/Read only ever arrive via WhatsApp status webhooks. */
export enum MessageStatus {
  Queued = 'Queued',
  Sent = 'Sent',
  Delivered = 'Delivered',
  Read = 'Read',
  Failed = 'Failed',
}

/** ConversationDto. Customer phone/name arrive denormalized — no separate Customer lookup
 * needed to render the inbox list. */
export interface Conversation {
  id: string;
  customerId: string;
  customerPhoneNumberE164: string;
  customerName: string;
  mode: ConversationMode | string;
  status: ConversationStatus | string;
  assignedAgentId: string | null;
  /** Most recent message in either direction — drives inbox sort order. */
  lastMessageAt: string | null;
  /** Most recent *inbound* message specifically — see canSendFreeText for why this, not
   * lastMessageAt, is what the customer service window is measured from. */
  lastInboundMessageAt: string | null;
  createdAt: string;
  closedAt: string | null;

  // ---- Phase 5 (ConversationOrchestrator) — null until the AI has taken at least one turn on
  // this conversation (Mode stayed Human throughout, or it predates Phase 5). Not a substitute
  // for the underlying AiInteraction rows — there is no endpoint exposing those yet. ----------

  /** 0.0–1.0, from the most recent AI turn — a quick-glance signal, not a full audit trail. */
  aiConfidenceLast: number | null;
  lastDetectedIntent: string | null;
  /** Denormalized copy of this conversation's Lead.Score (a LeadScoreBand value) — see
   * lead.model.ts's leadScoreChipClass for the matching chip styling. */
  lastLeadScore: string | null;
  /** AI-maintained running summary, regenerated (not appended) after each AI turn. */
  summary: string | null;
  /** Hybrid mode: the reply the AI wrote but held back for the agent to send, edit or discard. Only
   * present on the single-conversation read, and only until a message goes out after it. */
  suggestedReply?: string | null;
}

/** ConversationMessageDto — one row of a conversation's transcript. */
export interface ConversationMessage {
  id: string;
  direction: MessageDirection | string;
  messageType: string;
  text: string | null;
  templateName: string | null;
  status: MessageStatus | string;
  sentAt: string | null;
  deliveredAt: string | null;
  readAt: string | null;
  createdAt: string;
  /** Plain-words reason, set only on a Failed outbound message. */
  failureReason?: string | null;
}

export interface ChangeConversationModeRequest {
  mode: string;
}

export interface AssignConversationRequest {
  agentId: string;
}

/**
 * SendConversationMessageRequest. Exactly one of text/messageTemplateId — the backend 400s
 * otherwise. Free text only within the customer service window (see canSendFreeText); a
 * template works at any time.
 */
export interface SendConversationMessageRequest {
  text?: string | null;
  messageTemplateId?: string | null;
}

/** MessagingOptions.CustomerServiceWindowHours' default — there is no endpoint exposing the
 * server's actual configured value, so this is a UI hint only (whether to offer free text at
 * all); the backend is the real authority and 409s regardless if this guess is stale. */
export const DEFAULT_CUSTOMER_SERVICE_WINDOW_HOURS = 24;

export function conversationStatusChipClass(status: string): string {
  switch (status) {
    case ConversationStatus.Open:
      return 'status-chip status-chip--running';
    case ConversationStatus.Escalated:
      return 'status-chip status-chip--paused';
    case ConversationStatus.Closed:
      return 'status-chip status-chip--stopped';
    default:
      return 'status-chip status-chip--draft';
  }
}

/** A closed conversation cannot be replied to, assigned or re-moded — it is history. */
export function canActOnConversation(status: string): boolean {
  return status !== ConversationStatus.Closed;
}

/**
 * Mirrors IConversationService.SendMessageAsync's free-text rule: WhatsApp only allows a
 * business to send free-form text within `windowHours` (Meta's real rule is 24) of the
 * customer's last inbound message — MessagingOptions.CustomerServiceWindowHours on the
 * backend, passed in here rather than hardcoded since it's server-configurable. Outside the
 * window an Approved template is required instead; that path has no time restriction, so
 * there is no equivalent canSendTemplate guard. This is a client-side hint only — the
 * backend re-validates and 400s regardless, naming how many hours ago the window closed.
 */
export function canSendFreeText(lastInboundMessageAt: string | null, windowHours: number, now: Date = new Date()): boolean {
  if (!lastInboundMessageAt) {
    return false;
  }
  const elapsedHours = (now.getTime() - parseUtc(lastInboundMessageAt).getTime()) / (1000 * 60 * 60);
  return elapsedHours <= windowHours;
}
