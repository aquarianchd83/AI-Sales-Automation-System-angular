import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { tap } from 'rxjs/operators';

import { environment } from '../../../environments/environment';
import { WhatsAppStatusChangedService } from './whatsapp-status-changed.service';
import { DeliveryTestResult } from '../models/platform.model';
import { PlatformWhatsAppSettings, SecretHealth, UpdatePlatformWhatsAppSettingsRequest, WhatsAppMode } from '../models/platform-whatsapp.model';

@Injectable({ providedIn: 'root' })
export class PlatformWhatsAppSettingsService {
  private readonly baseUrl = `${environment.apiBaseUrl}/platform/whatsapp-settings`;

  private readonly statusChanged = inject(WhatsAppStatusChangedService);

  constructor(private readonly http: HttpClient) {}

  /** Saved secrets the server can no longer read (its encryption key folder was lost). */
  getSecretHealth(): Observable<SecretHealth> {
    return this.http.get<SecretHealth>(`${environment.apiBaseUrl}/platform/secret-health`);
  }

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

  /** Sends Meta's sample template from the SAVED number. Always answers 200; the result says whether it worked. */
  test(to: string): Observable<DeliveryTestResult> {
    return this.http.post<DeliveryTestResult>(`${this.baseUrl}/test`, { to });
  }
}
