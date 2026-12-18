import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';

import { environment } from '../../../environments/environment';
import {
  DeliveryHistory,
  DeliveryTrackingCampaignOption,
  DeliveryTrackingPage,
  DeliveryTrackingQuery,
  DeliveryTrackingSummary,
} from '../models/platform-delivery-tracking.model';

@Injectable({ providedIn: 'root' })
export class PlatformDeliveryTrackingService {
  private readonly baseUrl = `${environment.apiBaseUrl}/platform/delivery-tracking`;

  constructor(private readonly http: HttpClient) {}

  list(query: DeliveryTrackingQuery): Observable<DeliveryTrackingPage> {
    return this.http.get<DeliveryTrackingPage>(this.baseUrl, { params: toParams(query) });
  }

  summary(query: DeliveryTrackingQuery): Observable<DeliveryTrackingSummary> {
    return this.http.get<DeliveryTrackingSummary>(`${this.baseUrl}/summary`, { params: toParams({ ...query, status: undefined }) });
  }

  /** The Queued / Sent / Delivered / Read / Failed steps of one message. */
  history(messageId: string, platform: boolean): Observable<DeliveryHistory> {
    return this.http.get<DeliveryHistory>(`${this.baseUrl}/${messageId}/history`, { params: toParams({ source: platform ? 'platform' : undefined } as DeliveryTrackingQuery) });
  }

  /** Permanently removes one message record. `platform` is true for the platform-notices and test-message views. */
  delete(messageId: string, platform: boolean): Observable<void> {
    return this.http.delete<void>(`${this.baseUrl}/${messageId}`, { params: toParams({ source: platform ? 'platform' : undefined } as DeliveryTrackingQuery) });
  }

  campaigns(tenantId?: string): Observable<DeliveryTrackingCampaignOption[]> {
    return this.http.get<DeliveryTrackingCampaignOption[]>(`${this.baseUrl}/campaigns`, { params: toParams({ tenantId }) });
  }
}

function toParams(query: DeliveryTrackingQuery): HttpParams {
  let params = new HttpParams();
  for (const [key, value] of Object.entries(query)) {
    if (value !== undefined && value !== null && value !== '') {
      params = params.set(key, String(value));
    }
  }
  return params;
}
