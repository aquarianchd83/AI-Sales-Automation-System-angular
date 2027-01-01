import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { WhatsAppDisplayName } from '../models/tenant-settings.model';
import { tap } from 'rxjs/operators';

import { environment } from '../../../environments/environment';
import { WhatsAppStatusChangedService } from './whatsapp-status-changed.service';
import { DeliveryTestResult } from '../models/platform.model';
import { MetaSetupChecklist, PlatformWhatsAppSettings, UpdatePlatformWhatsAppSettingsRequest, WhatsAppMode } from '../models/platform-whatsapp.model';

@Injectable({ providedIn: 'root' })
export class PlatformWhatsAppSettingsService {
  private readonly baseUrl = `${environment.apiBaseUrl}/platform/whatsapp-settings`;

  private readonly statusChanged = inject(WhatsAppStatusChangedService);

  constructor(private readonly http: HttpClient) {}

  get(): Observable<PlatformWhatsAppSettings> {
    return this.http.get<PlatformWhatsAppSettings>(this.baseUrl);
  }

  /** Takes effect on the next request, no restart. accessToken: null keeps, '' clears, text replaces. */
  save(request: UpdatePlatformWhatsAppSettingsRequest): Observable<PlatformWhatsAppSettings> {
    return this.http.put<PlatformWhatsAppSettings>(this.baseUrl, request).pipe(tap(() => this.statusChanged.notify()));
  }

  /** Switches between the Test and Live number. Both saved numbers stay exactly as they are. */
  setActiveMode(mode: WhatsAppMode): Observable<PlatformWhatsAppSettings> {
    return this.http.put<PlatformWhatsAppSettings>(`${this.baseUrl}/mode`, { mode }).pipe(tap(() => this.statusChanged.notify()));
  }

  /** Asks Meta about the SAVED number, token and Business Account id without sending any message. Always answers 200. */
  verify(): Observable<DeliveryTestResult> {
    return this.http.post<DeliveryTestResult>(`${this.baseUrl}/verify`, {}).pipe(tap(() => this.statusChanged.notify()));
  }

  /** The business name shown for the platform number and where Meta's approval stands. Always answers 200. */
  getDisplayName(): Observable<WhatsAppDisplayName> {
    return this.http.get<WhatsAppDisplayName>(`${this.baseUrl}/display-name`);
  }

  /** Asks Meta to change the platform number's display name. Always answers 200; the message says what happened. */
  requestDisplayName(displayName: string): Observable<WhatsAppDisplayName> {
    return this.http.post<WhatsAppDisplayName>(`${this.baseUrl}/display-name`, { displayName });
  }

  /** Sends Meta's sample template from the SAVED number. Always answers 200; the result says whether it worked. */
  test(to: string): Observable<DeliveryTestResult> {
    return this.http.post<DeliveryTestResult>(`${this.baseUrl}/test`, { to });
  }

  /** What the platform still needs before tenants can use "Connect with Meta", for one Meta app. Asks Meta whether the saved app id and secret work. */
  getMetaChecklist(mode: WhatsAppMode): Observable<MetaSetupChecklist> {
    return this.http.get<MetaSetupChecklist>(`${this.baseUrl}/meta-checklist`, { params: { mode } });
  }

  /** Ticks or unticks a step that is done inside Meta. */
  setMetaChecklistStep(mode: WhatsAppMode, step: string, done: boolean): Observable<MetaSetupChecklist> {
    return this.http.put<MetaSetupChecklist>(`${this.baseUrl}/meta-checklist/step`, { mode, step, done });
  }
}
