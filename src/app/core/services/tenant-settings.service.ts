import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { WhatsAppDisplayName } from '../models/tenant-settings.model';
import { tap } from 'rxjs/operators';

import { environment } from '../../../environments/environment';
import { WhatsAppStatusChangedService } from './whatsapp-status-changed.service';
import { DeliveryTestResult } from '../models/platform.model';
import {
  TenantCharges,
  TenantMessageUsage,
  TenantWhatsAppConfig,
  TenantWhatsAppNumber,
  WhatsAppPaymentStatus,
  UpdateTenantWhatsAppConfigRequest,
  WhatsAppConnectionMode,
} from '../models/tenant-settings.model';

/**
 * A tenant's own settings: its WhatsApp Business Account connection (owned jointly with the Platform Admin -
 * either side can save and verify it), a read-only view of the AI provider setup, and usage and charges.
 */
@Injectable({ providedIn: 'root' })
export class TenantSettingsService {
  private readonly baseUrl = `${environment.apiBaseUrl}/tenant-settings`;

  private readonly statusChanged = inject(WhatsAppStatusChangedService);

  constructor(private readonly http: HttpClient) {}

  /** Null when the tenant has never configured a WABA — a normal state for a new trial tenant,
   * not a missing resource. */
  getWhatsAppConfig(): Observable<TenantWhatsAppConfig | null> {
    return this.http.get<TenantWhatsAppConfig | null>(`${this.baseUrl}/whatsapp`);
  }

  /** The WhatsApp number the tenant gave for its customers to message. */
  getWhatsAppNumber(): Observable<TenantWhatsAppNumber> {
    return this.http.get<TenantWhatsAppNumber>(`${this.baseUrl}/whatsapp-number`);
  }

  /** Saves just the number (blank clears it). Connecting it to WhatsApp is separate (saveWhatsAppConfig). */
  saveWhatsAppNumber(whatsAppNumber: string | null): Observable<TenantWhatsAppNumber> {
    return this.http.put<TenantWhatsAppNumber>(`${this.baseUrl}/whatsapp-number`, { whatsAppNumber });
  }

  /** Records Automatic or Manual on the tenant's saved connection - nothing else changes. Fails (409) before anything is connected. */
  setWhatsAppConnectionMode(mode: WhatsAppConnectionMode): Observable<TenantWhatsAppConfig> {
    return this.http.put<TenantWhatsAppConfig>(`${this.baseUrl}/whatsapp/connection-mode`, { mode }).pipe(tap(() => this.statusChanged.notify()));
  }

  /** Saves the tenant's own WhatsApp credentials. Clears any earlier verification - verify again afterwards. */
  saveWhatsAppConfig(request: UpdateTenantWhatsAppConfigRequest): Observable<TenantWhatsAppConfig> {
    return this.http.put<TenantWhatsAppConfig>(`${this.baseUrl}/whatsapp`, request).pipe(tap(() => this.statusChanged.notify()));
  }

  /** Asks Meta whether the saved credentials reach the phone number; the answer comes back on the config. */
  verifyWhatsAppConfig(): Observable<TenantWhatsAppConfig> {
    return this.http.post<TenantWhatsAppConfig>(`${this.baseUrl}/whatsapp/verify`, {}).pipe(tap(() => this.statusChanged.notify()));
  }

  /** The business name customers see on WhatsApp and where Meta's approval stands. Always answers 200. */
  getWhatsAppDisplayName(): Observable<WhatsAppDisplayName> {
    return this.http.get<WhatsAppDisplayName>(`${this.baseUrl}/whatsapp/display-name`);
  }

  /** Asks Meta to change the display name; Meta reviews it. Always answers 200; the message says what happened. */
  requestWhatsAppDisplayName(displayName: string): Observable<WhatsAppDisplayName> {
    return this.http.post<WhatsAppDisplayName>(`${this.baseUrl}/whatsapp/display-name`, { displayName });
  }

  /** Asks Meta whether a payment method is attached to the WhatsApp Business Account (Meta refuses to send without one). */
  getWhatsAppPaymentStatus(): Observable<WhatsAppPaymentStatus> {
    return this.http.get<WhatsAppPaymentStatus>(`${this.baseUrl}/whatsapp/payment-status`);
  }

  /** Whether the platform admin has the test message panel switched on. */
  getWhatsAppTestAvailability(): Observable<{ enabled: boolean }> {
    return this.http.get<{ enabled: boolean }>(`${this.baseUrl}/whatsapp/test-availability`);
  }

  /** Sends WhatsApp's sample message (hello_world), or one of the tenant's approved templates when templateId is given, from the saved number to the given number. Always answers; the result says whether it worked. */
  sendWhatsAppTest(to: string, templateId: string | null = null): Observable<DeliveryTestResult> {
    return this.http.post<DeliveryTestResult>(`${this.baseUrl}/whatsapp/test`, { to, templateId });
  }

  /** How much of this calendar month's WhatsApp message quota the tenant has used. */
  getUsage(): Observable<TenantMessageUsage> {
    return this.http.get<TenantMessageUsage>(`${this.baseUrl}/usage`);
  }

  /** This calendar month's usage charges — WhatsApp sending plus lead discovery. Estimates from
   * hand-maintained rate tables, not a bill; see TenantCharges' own doc comment. */
  getCharges(): Observable<TenantCharges> {
    return this.http.get<TenantCharges>(`${this.baseUrl}/charges`);
  }
}
