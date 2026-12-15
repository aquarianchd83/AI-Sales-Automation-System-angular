import { HttpClient } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';

import { environment } from '../../../environments/environment';
import {
  CreateMessageTemplateRequest,
  MessageTemplate,
  MessageTemplateAccounts,
  MessageTemplateSyncOneResult,
  TemplateSyncResult,
  ReviewMessageTemplateRequest,
  UpdateMessageTemplateRequest,
} from '../models/message-template.model';
import { PagedQuery, PagedResult, toPagedParams } from '../models/paged-result.model';

@Injectable({ providedIn: 'root' })
export class MessageTemplateService {
  private readonly baseUrl = `${environment.apiBaseUrl}/message-templates`;

  constructor(private readonly http: HttpClient) {}

  /** Pass `account` ('current', 'unlinked' or a WhatsApp account id) to see only that account's templates; without it every template is returned. */
  getPaged(query: PagedQuery, account?: string): Observable<PagedResult<MessageTemplate>> {
    const params = toPagedParams(query);
    if (account) {
      params['account'] = account;
    }
    return this.http.get<PagedResult<MessageTemplate>>(this.baseUrl, { params });
  }

  /** The WhatsApp accounts the tenant has templates on, with the connected one marked. */
  getAccounts(): Observable<MessageTemplateAccounts> {
    return this.http.get<MessageTemplateAccounts>(`${this.baseUrl}/accounts`);
  }

  getById(id: string): Observable<MessageTemplate> {
    return this.http.get<MessageTemplate>(`${this.baseUrl}/${id}`);
  }

  /** New templates always start Pending — there is no way to create one pre-approved. */
  create(request: CreateMessageTemplateRequest): Observable<MessageTemplate> {
    return this.http.post<MessageTemplate>(this.baseUrl, request);
  }

  update(id: string, request: UpdateMessageTemplateRequest): Observable<MessageTemplate> {
    return this.http.put<MessageTemplate>(`${this.baseUrl}/${id}`, request);
  }

  /** Stands in for Meta's real review process. Admin only — the API 403s otherwise. */
  review(id: string, request: ReviewMessageTemplateRequest): Observable<MessageTemplate> {
    return this.http.post<MessageTemplate>(`${this.baseUrl}/${id}/review`, request);
  }

  /** Syncs every template with Meta in one go: pushes the ones not on Meta yet, then pulls every status back. Admin only. */
  syncAll(): Observable<TemplateSyncResult> {
    return this.http.post<TemplateSyncResult>(`${this.baseUrl}/sync`, null);
  }

  /** Pushes the template to Meta if needed, then pulls Meta's current review status back. `pushError` is set
   * when Meta rejected the push (the template is still returned, unchanged). */
  syncOne(id: string): Observable<MessageTemplateSyncOneResult> {
    return this.http.post<MessageTemplateSyncOneResult>(`${this.baseUrl}/${id}/sync`, null);
  }

  /** 409s if any campaign step still references this template — no force option. */
  delete(id: string): Observable<void> {
    return this.http.delete<void>(`${this.baseUrl}/${id}`);
  }
}
