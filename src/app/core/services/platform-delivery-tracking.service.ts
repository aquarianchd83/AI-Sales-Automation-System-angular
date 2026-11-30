import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';

import { environment } from '../../../environments/environment';
import {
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
