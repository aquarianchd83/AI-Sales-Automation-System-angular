import { HttpClient } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';

import { environment } from '../../../environments/environment';

/** Every count the home screen shows, from GET /dashboard/counts (cached on the server for 30 seconds per tenant). */
export interface DashboardCounts {
  customers: number;
  openConversations: number;
  escalatedConversations: number;
  pendingHandoffs: number;
  /** Null when the plan does not let the tenant see message templates. */
  templates: number | null;
  demosScheduled: number;
  totalLeads: number;
  /** Keyed by LeadStage ("New", "Won", ...). */
  leadStages: Record<string, number>;
  /** Keyed by LeadScoreBand ("Hot", "Warm", "Cold"). */
  leadBands: Record<string, number>;
}

@Injectable({ providedIn: 'root' })
export class DashboardService {
  private readonly baseUrl = `${environment.apiBaseUrl}/dashboard`;

  constructor(private readonly http: HttpClient) {}

  getCounts(): Observable<DashboardCounts> {
    return this.http.get<DashboardCounts>(`${this.baseUrl}/counts`);
  }
}
