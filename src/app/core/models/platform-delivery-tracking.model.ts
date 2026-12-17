/** WhatsApp Delivery Tracking (`/platform/delivery-tracking`). Dates are UTC as the API sends them - show them with `zonedDate`. */
export type DeliveryStage =
  | 'Done'
  | 'OurQueue'
  | 'WaitingForReceipt'
  | 'RejectedByWhatsApp'
  | 'FailedOnOurSide'
  | 'NotSentYet';

export interface DeliveryTrackingRow {
  id: string;
  tenantId: string;
  tenantName: string;
  campaignId: string | null;
  campaignName: string | null;
  customerName: string;
  maskedPhone: string;
  stepNumber: number | null;
  templateName: string | null;
  /** Queued, Sent, Delivered, Read, Failed, or NotSent. */
  status: string;
  stage: DeliveryStage;
  reason: string | null;
  where: string | null;
  providerCode: string | null;
  rawReason: string | null;
  attemptCount: number;
  createdAtUtc: string;
  sentAtUtc: string | null;
  deliveredAtUtc: string | null;
  readAtUtc: string | null;
  /** 'Platform' for a message sent from the platform's own number; absent for a campaign message. */
  source?: string | null;
  /** Platform messages only: who sent it (a platform admin, or 'Automatic notice or test'). */
  sentBy?: string | null;
}

export interface DeliveryTrackingPage {
  items: DeliveryTrackingRow[];
  total: number;
  page: number;
  pageSize: number;
}

export interface DeliveryTrackingSummary {
  total: number;
  queued: number;
  sentNoReceipt: number;
  delivered: number;
  read: number;
  failed: number;
  notSentYet: number;
}

export interface DeliveryTrackingCampaignOption {
  id: string;
  name: string;
}

export interface DeliveryTrackingQuery {
  /** The column the user clicked to sort by (the grid's own column key) and its direction. */
  sortBy?: string;
  sortDir?: 'asc' | 'desc';
  tenantId?: string;
  campaignId?: string;
  /** queued | sent | delivered | read | failed | notdelivered | notsent */
  status?: string;
  from?: string;
  to?: string;
  search?: string;
  page?: number;
  pageSize?: number;
  /** 'platform' = the platform's own notices and chat messages; empty = campaign messages. */
  source?: 'platform' | 'test';
}

/** One step in a message's history (Queued, Sent, Delivered, Read or Failed). `atUtc` is UTC - show it with `zonedDate`. */
export interface DeliveryHistoryEvent {
  step: 'Queued' | 'Sent' | 'Delivered' | 'Read' | 'Failed';
  atUtc: string;
  note: string | null;
  isFailure: boolean;
}

export interface DeliveryHistory {
  status: string;
  events: DeliveryHistoryEvent[];
}
