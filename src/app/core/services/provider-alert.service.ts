import { HttpClient } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';

import { environment } from '../../../environments/environment';

/** ProviderAlertDto - a service we pay for (an AI provider, Meta WhatsApp) refused work because its account has no money or credit. */
export interface ProviderAlert {
  id: string;
  provider: string;
  kind: string;
  /** Set when the money is one tenant's own (its WhatsApp payment at Meta). */
  tenantId: string | null;
  tenantName: string | null;
  title: string;
  detail: string;
  providerMessage: string | null;
  firstSeenUtc: string;
  lastSeenUtc: string;
  occurrences: number;
  isOpen: boolean;
  resolvedAtUtc: string | null;
  deliveryNote: string | null;
  /** The provider's billing page, when it has one. */
  helpUrl: string | null;
}

export interface ProviderAlertSummary {
  openCount: number;
  open: ProviderAlert[];
}

/** Platform admin: what the dashboard banner and the Provider alerts page show. */
@Injectable({ providedIn: 'root' })
export class ProviderAlertService {
  private readonly platformUrl = `${environment.apiBaseUrl}/platform/provider-alerts`;
  private readonly tenantUrl = `${environment.apiBaseUrl}/provider-alerts`;

  constructor(private readonly http: HttpClient) {}

  getAll(openOnly = false): Observable<ProviderAlert[]> {
    return this.http.get<ProviderAlert[]>(this.platformUrl, { params: { openOnly: String(openOnly) } });
  }

  getOpen(): Observable<ProviderAlertSummary> {
    return this.http.get<ProviderAlertSummary>(`${this.platformUrl}/open`);
  }

  resolve(id: string): Observable<ProviderAlert> {
    return this.http.post<ProviderAlert>(`${this.platformUrl}/${id}/resolve`, null);
  }

  /** A tenant's own open account problems (tenant admin only). */
  getMine(): Observable<ProviderAlert[]> {
    return this.http.get<ProviderAlert[]>(`${this.tenantUrl}/mine`);
  }
}
