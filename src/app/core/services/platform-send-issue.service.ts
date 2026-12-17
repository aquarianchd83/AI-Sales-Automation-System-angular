import { HttpClient } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';

import { environment } from '../../../environments/environment';
import { PagedResult } from '../models/paged-result.model';

/** SendIssueDto - one thing that is stopping a message from going out. */
export interface SendIssue {
  id: string;
  tenantId: string;
  tenantName: string;
  campaignId: string | null;
  campaignName: string | null;
  customerName: string | null;
  maskedPhone: string | null;
  stepNumber: number | null;
  jobType: string | null;
  code: string;
  reason: string;
  fix: string;
  detail: string | null;
  firstSeenUtc: string;
  lastSeenUtc: string;
  occurrences: number;
  resolvedAtUtc: string | null;
}

export interface SendIssueSummary {
  open: number;
  tenantsAffected: number;
  byCode: { code: string; count: number }[];
}

export interface SendIssueQuery {
  /** The column the user clicked to sort by and its direction. */
  sortBy?: string;
  sortDir?: 'asc' | 'desc';
  tenantId?: string;
  code?: string;
  state: 'open' | 'resolved' | 'all';
  search?: string;
  page: number;
  pageSize: number;
}

/** The Send Issues screen's data: messages that are not going out although nothing crashed. PlatformSuperAdmin only. */
@Injectable({ providedIn: 'root' })
export class PlatformSendIssueService {
  private readonly baseUrl = `${environment.apiBaseUrl}/platform/send-issues`;

  constructor(private readonly http: HttpClient) {}

  getPaged(query: SendIssueQuery): Observable<PagedResult<SendIssue>> {
    const params: Record<string, string> = {
      state: query.state,
      page: String(query.page),
      pageSize: String(query.pageSize),
      ...(query.tenantId ? { tenantId: query.tenantId } : {}),
      ...(query.code ? { code: query.code } : {}),
      ...(query.search ? { search: query.search } : {}),
      ...(query.sortBy && query.sortDir ? { sortBy: query.sortBy, sortDir: query.sortDir } : {}),
    };
    return this.http.get<PagedResult<SendIssue>>(this.baseUrl, { params });
  }

  getSummary(tenantId?: string): Observable<SendIssueSummary> {
    const params: Record<string, string> = tenantId ? { tenantId } : {};
    return this.http.get<SendIssueSummary>(`${this.baseUrl}/summary`, { params });
  }

  /** Marks these open issues as resolved; returns how many were still open. */
  resolve(ids: string[]): Observable<{ resolved: number }> {
    return this.http.post<{ resolved: number }>(`${this.baseUrl}/resolve`, { ids });
  }

  /** Runs the check now instead of waiting for its 10-minute schedule. Sends nothing. */
  scan(): Observable<{ reported: number; resolved: number }> {
    return this.http.post<{ reported: number; resolved: number }>(`${this.baseUrl}/scan`, null);
  }
}
