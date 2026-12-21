import { HttpClient } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';

import { environment } from '../../../environments/environment';
import {
  Campaign,
  CampaignAudienceMember,
  CampaignConsentCheck,
  CampaignCustomerJourney,
  CampaignHistoryFilter,
  CampaignMessageHistoryEntry,
  CampaignProgress,
  CampaignReadiness,
  CampaignStepDeliverySummary,
  CampaignStepRecipient,
  CreateCampaignRequest,
  ResendFailedResult,
  RetryMessageResult,
  SetCampaignAudienceRequest,
  SetCampaignAudienceResult,
  UpdateCampaignRequest,
  UpsertCampaignStepRequest,
} from '../models/campaign.model';
import { PagedQuery, PagedResult, toPagedParams } from '../models/paged-result.model';

@Injectable({ providedIn: 'root' })
export class CampaignService {
  private readonly baseUrl = `${environment.apiBaseUrl}/campaigns`;

  constructor(private readonly http: HttpClient) {}

  getPaged(query: PagedQuery): Observable<PagedResult<Campaign>> {
    return this.http.get<PagedResult<Campaign>>(this.baseUrl, {
      params: toPagedParams(query),
    });
  }

  getById(id: string): Observable<Campaign> {
    return this.http.get<Campaign>(`${this.baseUrl}/${id}`);
  }

  /** Allowed only while the campaign is Draft. */
  create(request: CreateCampaignRequest): Observable<Campaign> {
    return this.http.post<Campaign>(this.baseUrl, request);
  }

  /** Allowed only while the campaign is Draft. */
  update(id: string, request: UpdateCampaignRequest): Observable<Campaign> {
    return this.http.put<Campaign>(`${this.baseUrl}/${id}`, request);
  }

  /** Allowed only while the campaign is Draft. */
  delete(id: string): Observable<void> {
    return this.http.delete<void>(`${this.baseUrl}/${id}`);
  }

  /** One attached customer's journey through this campaign: consent, campaign status and every message, first step first. */
  getCustomerJourney(campaignId: string, customerId: string): Observable<CampaignCustomerJourney> {
    return this.http.get<CampaignCustomerJourney>(`${this.baseUrl}/${campaignId}/audience/${customerId}/journey`);
  }

  /** Any campaign: creates a new Draft with the same steps and (opted-in) audience, no schedule or results. */
  clone(id: string, name: string): Observable<Campaign> {
    return this.http.post<Campaign>(`${this.baseUrl}/${id}/clone`, { name });
  }

  /** Draft, Stopped or Completed only. Keeps the campaign as a record; the reason is required. */
  retire(id: string, reason: string): Observable<Campaign> {
    return this.http.post<Campaign>(`${this.baseUrl}/${id}/retire`, { reason });
  }

  /**
   * Adds the step at the request's StepType position, or replaces it if one already exists
   * there. Allowed only while the campaign is Draft or Paused.
   */
  upsertStep(campaignId: string, request: UpsertCampaignStepRequest): Observable<Campaign> {
    return this.http.post<Campaign>(`${this.baseUrl}/${campaignId}/steps`, request);
  }

  /** Allowed only while the campaign is Draft or Paused. */
  removeStep(campaignId: string, stepType: string): Observable<Campaign> {
    return this.http.delete<Campaign>(`${this.baseUrl}/${campaignId}/steps/${stepType}`);
  }

  /**
   * Adds customers matching any given tag name or id to the campaign. Additive only — there is
   * no endpoint to list or remove a campaign's audience once attached. Blocked once the
   * campaign is Stopped or Completed.
   */
  setAudience(
    campaignId: string,
    request: SetCampaignAudienceRequest
  ): Observable<SetCampaignAudienceResult> {
    return this.http.post<SetCampaignAudienceResult>(
      `${this.baseUrl}/${campaignId}/audience`,
      request
    );
  }

  /**
   * Allowed only from Draft. Requires an active Initial step where every active step has its
   * media count within the configured range and an Approved, active template assigned — the
   * API 409s with specifics otherwise.
   */
  start(campaignId: string): Observable<Campaign> {
    return this.http.post<Campaign>(`${this.baseUrl}/${campaignId}/start`, null);
  }

  /** Starts the campaign right now whatever its start time says - the confirmation for a missed start time. Harmless to repeat. */
  startNow(campaignId: string): Observable<Campaign> {
    return this.http.post<Campaign>(`${this.baseUrl}/${campaignId}/start-now`, null);
  }

  /** Whether the campaign can start and send right now, and if not, why and what to do about it. */
  getReadiness(campaignId: string): Observable<CampaignReadiness> {
    return this.http.get<CampaignReadiness>(`${this.baseUrl}/${campaignId}/readiness`);
  }

  /** Who the first message cannot reach because of consent; call before start() to warn the user. */
  getConsentCheck(campaignId: string): Observable<CampaignConsentCheck> {
    return this.http.get<CampaignConsentCheck>(`${this.baseUrl}/${campaignId}/consent-check`);
  }

  /** Allowed only from Running or Scheduled. */
  pause(campaignId: string): Observable<Campaign> {
    return this.http.post<Campaign>(`${this.baseUrl}/${campaignId}/pause`, null);
  }

  /** Allowed only from Paused. Re-runs the same sendability check as start(). */
  resume(campaignId: string): Observable<Campaign> {
    return this.http.post<Campaign>(`${this.baseUrl}/${campaignId}/resume`, null);
  }

  /**
   * Allowed from anything except Stopped or Completed. Every customer awaiting a follow-up is
   * marked Completed so a paused-then-stopped campaign cannot resume sending later.
   */
  stop(campaignId: string): Observable<Campaign> {
    return this.http.post<Campaign>(`${this.baseUrl}/${campaignId}/stop`, null);
  }

  getProgress(campaignId: string): Observable<CampaignProgress> {
    return this.http.get<CampaignProgress>(`${this.baseUrl}/${campaignId}/progress`);
  }

  /** The roster behind SetCampaignAudienceResult's counts — who is actually attached. */
  getAudience(campaignId: string, query: PagedQuery): Observable<PagedResult<CampaignAudienceMember>> {
    return this.http.get<PagedResult<CampaignAudienceMember>>(`${this.baseUrl}/${campaignId}/audience`, {
      params: toPagedParams(query),
    });
  }

  /** Every message this campaign has sent — the per-send detail behind getAudience's roster.
   * `query.search` matches the customer's name/phone; `filter` narrows by status/step/template/date. */
  getHistory(
    campaignId: string,
    query: PagedQuery,
    filter?: CampaignHistoryFilter
  ): Observable<PagedResult<CampaignMessageHistoryEntry>> {
    const params: Record<string, string> = { ...toPagedParams(query) };
    if (filter?.status) {
      params['Status'] = filter.status;
    }
    if (filter?.stepNumber != null) {
      params['StepNumber'] = String(filter.stepNumber);
    }
    if (filter?.templateName) {
      params['TemplateName'] = filter.templateName;
    }
    if (filter?.from) {
      params['From'] = filter.from;
    }
    if (filter?.to) {
      params['To'] = filter.to;
    }
    return this.http.get<PagedResult<CampaignMessageHistoryEntry>>(`${this.baseUrl}/${campaignId}/history`, {
      params,
    });
  }

  /** Manually retries one Failed message, regardless of how many times it already failed. */
  retryMessage(campaignId: string, messageId: string): Observable<RetryMessageResult> {
    return this.http.post<RetryMessageResult>(`${this.baseUrl}/${campaignId}/messages/${messageId}/retry`, null);
  }

  /** Per-step outcome counts across the audience. */
  getStepDelivery(campaignId: string): Observable<CampaignStepDeliverySummary[]> {
    return this.http.get<CampaignStepDeliverySummary[]>(`${this.baseUrl}/${campaignId}/steps/delivery`);
  }

  /** Every audience member's outcome for one step — received, failed, still to come, or never.
   * `outcome` narrows to one CampaignStepOutcome. */
  getStepRecipients(
    campaignId: string,
    stepNumber: number,
    query: PagedQuery,
    outcome?: string
  ): Observable<PagedResult<CampaignStepRecipient>> {
    const params: Record<string, string> = { ...toPagedParams(query) };
    if (outcome) {
      params['Outcome'] = outcome;
    }
    return this.http.get<PagedResult<CampaignStepRecipient>>(
      `${this.baseUrl}/${campaignId}/steps/${stepNumber}/recipients`,
      { params }
    );
  }

  /**
   * Sends the next step now, skipping the follow-up delay: the Initial step for a Pending customer, the
   * next follow-up for one awaiting it. `customerIds` limits it to those customers; omit for everyone
   * eligible. Same opt-in / template / quota checks as a scheduled send, so some may come back skipped.
   * The campaign must be Running (409 otherwise).
   */
  forceNextStep(campaignId: string, customerIds?: string[]): Observable<ResendFailedResult> {
    return this.http.post<ResendFailedResult>(`${this.baseUrl}/${campaignId}/force-next-step`, {
      customerIds: customerIds ?? null,
    });
  }

  /** Sends the message this customer last received once more, without moving them in the pipeline. The campaign must be Running (409 otherwise). */
  resendLastMessage(campaignId: string, customerId: string): Observable<ResendFailedResult> {
    return this.http.post<ResendFailedResult>(`${this.baseUrl}/${campaignId}/customers/${customerId}/resend-last-message`, null);
  }

  /** Resends every Failed message of one step. The campaign must be Running (409 otherwise). */
  resendFailedForStep(campaignId: string, stepNumber: number): Observable<ResendFailedResult> {
    return this.http.post<ResendFailedResult>(`${this.baseUrl}/${campaignId}/steps/${stepNumber}/resend-failed`, null);
  }
}
