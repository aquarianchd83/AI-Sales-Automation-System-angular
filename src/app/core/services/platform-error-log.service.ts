import { HttpClient } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';

import { environment } from '../../../environments/environment';
import { PagedResult, toPagedParams } from '../models/paged-result.model';
import { ErrorLogDetail, ErrorLogItem, ErrorLogQuery, ErrorLogSummary } from '../models/platform.model';

/** The Error Logs screen's data: every error the API logged, looked up by the Error ID the user saw. PlatformSuperAdmin only. */
@Injectable({ providedIn: 'root' })
export class PlatformErrorLogService {
  private readonly baseUrl = `${environment.apiBaseUrl}/platform/error-logs`;

  constructor(private readonly http: HttpClient) {}

  getPaged(query: ErrorLogQuery): Observable<PagedResult<ErrorLogItem>> {
    return this.http.get<PagedResult<ErrorLogItem>>(this.baseUrl, { params: this.params(query) });
  }

  getSummary(): Observable<ErrorLogSummary> {
    return this.http.get<ErrorLogSummary>(`${this.baseUrl}/summary`);
  }

  getModules(): Observable<string[]> {
    return this.http.get<string[]>(`${this.baseUrl}/modules`);
  }

  getByCode(errorCode: string): Observable<ErrorLogDetail> {
    return this.http.get<ErrorLogDetail>(`${this.baseUrl}/${encodeURIComponent(errorCode)}`);
  }

  /** Marks these errors as resolved; returns how many were still open. */
  resolve(errorCodes: string[]): Observable<{ resolved: number }> {
    return this.http.post<{ resolved: number }>(`${this.baseUrl}/resolve`, { errorCodes });
  }

  /** The errors matching the filters as one plain-text file. */
  exportText(query: ErrorLogQuery): Observable<Blob> {
    return this.http.get(`${this.baseUrl}/export`, { params: this.params(query), responseType: 'blob' });
  }

  private params(query: ErrorLogQuery): Record<string, string> {
    return {
      ...toPagedParams(query),
      ...(query.tenantId ? { TenantId: query.tenantId } : {}),
      ...(query.module ? { Module: query.module } : {}),
      ...(query.level ? { Level: query.level } : {}),
      ...(query.status ? { Status: query.status } : {}),
      ...(query.from ? { From: query.from } : {}),
    };
  }
}
