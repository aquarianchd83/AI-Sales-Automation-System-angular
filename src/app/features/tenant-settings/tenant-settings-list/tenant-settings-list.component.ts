import { Component, Inject, OnInit, Optional, ViewChild } from '@angular/core';
import { FormBuilder, Validators } from '@angular/forms';
import { MatButtonToggleGroup } from '@angular/material/button-toggle';
import { finalize } from 'rxjs/operators';

import { DeliveryTestResult } from '../../../core/models/platform.model';

import { MessageTemplate, TEMPLATE_ACCOUNT_CURRENT } from '../../../core/models/message-template.model';
import { MessageTemplateService } from '../../../core/services/message-template.service';
import { formatCharge } from '../../../core/models/billing.model';
import {
  DEFAULT_WHATSAPP_CONNECTION_MODE,
  TenantCharges,
  TenantMessageUsage,
  TenantWhatsAppConfig,
  WhatsAppPaymentStatus,
  UpdateTenantWhatsAppConfigRequest,
  WhatsAppConnectionMode,
} from '../../../core/models/tenant-settings.model';
import { NotificationService } from '../../../core/services/notification.service';
import { TenantSettingsService } from '../../../core/services/tenant-settings.service';
import { TenantWhatsAppBridgeService } from '../../../core/services/tenant-whatsapp-bridge.service';
import { EMBEDDED_IN_ONBOARDING } from '../../../core/tokens/embedded-in-onboarding';

/**
 * A tenant's own settings. The tenant's whole WhatsApp job is one button: "Connect with Meta". They type no number - Meta's own
 * window asks for it, and the number Meta confirms is saved on the tenant by the API. The WhatsApp Business connection is owned
 * jointly with the Platform Admin: the tenant's Admin can use "Connect with Meta" here (this page is also the onboarding wizard's
 * WhatsApp step), or fall back to entering the details by hand, and the Platform Admin Console edits the same connection.
 * Message usage (this month's send count vs. the plan's quota) is a read-only derived figure - TenantSettingsService.getUsage, backed
 * by the same count IPlanLimitsService.EnsureCanSendMessageAsync already enforces sends against.
 *
 * AI provider status is deliberately not shown here (by request) - which model/provider is in use
 * behind the scenes is not something a tenant needs or should see; this component never even calls
 * TenantSettingsService.getAiConfig(), so that detail never reaches the tenant's browser at all.
 *
 * Timezone and Country used to be edited here; they moved to the Business Profile page
 * (BusinessProfileComponent) alongside the tenant's other business details, and this page only links
 * there.
 */
@Component({
  selector: 'app-tenant-settings-list',
  templateUrl: './tenant-settings-list.component.html',
  styleUrls: ['./tenant-settings-list.component.scss'],
})
export class TenantSettingsListComponent implements OnInit {
  loadingWhatsApp = true;
  loadingUsage = true;
  loadingCharges = true;

  private config: TenantWhatsAppConfig | null = null;

  get whatsAppConfig(): TenantWhatsAppConfig | null {
    return this.config;
  }

  /** Every route that changes the connection ends here. Templates belong to one WhatsApp account, so a new account needs a new list. */
  set whatsAppConfig(config: TenantWhatsAppConfig | null) {
    const before = this.connectedAccountId;
    this.config = config;
    if (!this.loadingWhatsApp && !this.embedded && this.connectedAccountId !== before) {
      this.approvedTemplates = [];
      this.testTemplate.setValue(null);
      this.testResult = null;
      this.loadApprovedTemplates();
    }
  }

  private get connectedAccountId(): string {
    return this.config?.whatsAppBusinessAccountId ?? '';
  }

  usage: TenantMessageUsage | null = null;
  charges: TenantCharges | null = null;

  readonly formatCharge = formatCharge;

  /** 0–100, clamped so a tenant that's gone over quota still shows a full (not overflowing) bar.
   * Null when unlimited (no plan yet) — nothing to show a fraction of. */
  get usagePercent(): number | null {
    if (!this.usage?.maxMessagesPerMonth) {
      return null;
    }
    return Math.min(100, Math.round((this.usage.messagesSentThisMonth / this.usage.maxMessagesPerMonth) * 100));
  }

  readonly saveWhatsApp = (request: UpdateTenantWhatsAppConfigRequest) => this.tenantSettings.saveWhatsAppConfig(request);
  readonly verifyWhatsApp = () => this.tenantSettings.verifyWhatsAppConfig();

  /** Inside onboarding's "WhatsApp" step only "Connect with Meta" is shown: the manual connection form, usage and charges are left out. */
  readonly embedded: boolean;

  /** The one way the tenant connects: Connect with Meta, or details typed in. Exactly one at a time - the toggle group is single-select. */
  mode: WhatsAppConnectionMode = DEFAULT_WHATSAPP_CONNECTION_MODE;
  savingMode = false;
  @ViewChild('modeGroup') private modeGroup?: MatButtonToggleGroup;

  /**
   * How this tenant connects WhatsApp, decided by the Platform Admin (globally, or for this tenant): 'QrBridge' shows the QR-code
   * connection, anything else the Meta Cloud API setup. Until the answer arrives (or if it cannot be read) the Meta setup is
   * shown, as before this choice existed.
   */
  provider = 'Meta';

  get usesQr(): boolean {
    return this.provider === 'QrBridge';
  }

  // ---- Verify and test message --------------------------------------------------------------------------------------------

  readonly testTo = this.fb.control('', [Validators.required, Validators.pattern(/^\s*\+[0-9 ()-]{8,20}\s*$/)]);
  /** The id of the approved template to send. WhatsApp's hello_world sample is never offered: many accounts do not have it. */
  readonly testTemplate = this.fb.control<string | null>(null);
  approvedTemplates: MessageTemplate[] = [];
  /** What Meta shows for the payment method; null until asked (or when nothing is saved to ask about). */
  paymentStatus: WhatsAppPaymentStatus | null = null;
  readonly paymentFallback =
    'Meta will not send messages until a payment method is added to your WhatsApp Business Account. ' +
    'Open WhatsApp Manager at Meta, go to Payment settings, add a payment method, then try again.';
  /** True only when the platform admin has switched the test message panel on. */
  testPanelEnabled = false;
  verifying = false;
  testing = false;
  verifyResult: DeliveryTestResult | null = null;
  testResult: DeliveryTestResult | null = null;

  /** Something is saved that Meta can be asked about: a phone number id and an access token. */
  get canCheck(): boolean {
    return !!this.whatsAppConfig?.phoneNumberId && !!this.whatsAppConfig?.hasAccessToken;
  }

  get paymentConfirmed(): boolean {
    return this.paymentStatus?.status === 'Confirmed';
  }

  /** Asks Meta about the payment method. A failed call leaves the status unknown, which shows the same warning. */
  private loadPaymentStatus(): void {
    if (!this.canCheck) {
      this.paymentStatus = null;
      return;
    }
    this.tenantSettings.getWhatsAppPaymentStatus().subscribe({
      next: (status) => (this.paymentStatus = status),
      error: () => (this.paymentStatus = null),
    });
  }

  /** Only templates WhatsApp has approved can be sent. The first one is picked by default. */
  private loadApprovedTemplates(): void {
    const accountId = this.connectedAccountId;
    this.templates.getPaged({ page: 1, pageSize: 100 }, TEMPLATE_ACCOUNT_CURRENT).subscribe({
      next: (page) => {
        if (accountId !== this.connectedAccountId) {
          return; // the account changed while this was loading; a newer request is on its way
        }
        // Only a template recorded on the connected account counts: one never sent to WhatsApp has no account and cannot be sent.
        this.approvedTemplates = page.items.filter(
          (t) => t.whatsAppTemplateStatus === 'Approved' && t.isActive && !!t.whatsAppBusinessAccountId
        );
        const picked = this.testTemplate.value;
        if (!picked || !this.approvedTemplates.some((x) => x.id === picked)) {
          this.testTemplate.setValue(this.approvedTemplates[0]?.id ?? null);
        }
      },
      error: () => (this.approvedTemplates = []),
    });
  }

  /** Asks Meta whether the saved details work. Nothing is sent to anyone. The answer is also kept on the connection, so the cards above refresh. */
  verify(): void {
    if (this.verifying || !this.canCheck) {
      return;
    }
    this.verifying = true;
    this.verifyResult = null;
    this.tenantSettings
      .verifyWhatsAppConfig()
      .pipe(finalize(() => (this.verifying = false)))
      .subscribe({
        next: (config) => {
          this.whatsAppConfig = config;
          this.mode = config.connectionMode ?? this.mode;
          this.loadPaymentStatus();
          this.verifyResult = config.verifiedAtUtc
            ? {
                success: true,
                message: `Connection works. WhatsApp confirmed ${config.verifiedDisplayPhoneNumber ?? 'your number'}${config.verifiedName ? ' (' + config.verifiedName + ')' : ''}.`,
              }
            : {
                success: false,
                message: `The connection does not work yet. ${config.verificationError ?? 'WhatsApp did not confirm your details.'} Reconnect WhatsApp above, then verify again.`,
              };
        },
        // Not verified: the error interceptor already says why.
        error: () => undefined,
      });
  }

  /** Sends WhatsApp's own sample message from the saved number to the number typed. */
  sendTest(): void {
    const to = (this.testTo.value ?? '').trim();
    if (this.testing || !to || this.testTo.invalid) {
      this.testTo.markAsTouched();
      return;
    }
    this.testing = true;
    this.testResult = null;
    this.tenantSettings
      .sendWhatsAppTest(to, this.testTemplate.value)
      .pipe(finalize(() => (this.testing = false)))
      .subscribe({
        next: (result) => (this.testResult = result),
        error: () => undefined,
      });
  }

  constructor(
    private readonly fb: FormBuilder,
    private readonly tenantSettings: TenantSettingsService,
    private readonly bridge: TenantWhatsAppBridgeService,
    private readonly notify: NotificationService,
    private readonly templates: MessageTemplateService,
    @Optional() @Inject(EMBEDDED_IN_ONBOARDING) embedded: boolean | null
  ) {
    this.embedded = !!embedded;
  }

  /**
   * The tenant picked a mode. With a saved connection it is recorded on it first and only shown as chosen once the API confirms;
   * a failure puts the toggle back and says so. With nothing connected yet there is no record to hold it, so it only decides which
   * side is shown, and is saved together with the connection (the manual form sends it; Connect with Meta records Automatic).
   */
  selectMode(next: WhatsAppConnectionMode): void {
    if (next === this.mode || this.savingMode) {
      return;
    }
    if (!this.whatsAppConfig) {
      this.mode = next;
      return;
    }
    this.savingMode = true;
    this.tenantSettings
      .setWhatsAppConnectionMode(next)
      .pipe(finalize(() => (this.savingMode = false)))
      .subscribe({
        next: (config) => {
          this.whatsAppConfig = config;
          this.mode = config.connectionMode ?? next;
          this.notify.success(this.mode === 'Automatic' ? 'Connection mode: Automatic.' : 'Connection mode: Manual.');
        },
        error: () => {
          // Not saved: show the mode that is. (The error interceptor says why.)
          if (this.modeGroup) {
            this.modeGroup.value = this.mode;
          }
        },
      });
  }

  ngOnInit(): void {
    this.tenantSettings.getWhatsAppTestAvailability().subscribe({
      next: (a) => (this.testPanelEnabled = a.enabled),
      error: () => (this.testPanelEnabled = false),
    });
    this.bridge.getProvider().subscribe({
      next: (p) => (this.provider = p.effective),
      error: () => (this.provider = 'Meta'),
    });

    // Both here and inside onboarding's WhatsApp step: "Connect with Meta" needs to know what is already connected.
    this.tenantSettings.getWhatsAppConfig().subscribe({
      next: (config) => {
        this.whatsAppConfig = config;
        this.mode = config?.connectionMode ?? DEFAULT_WHATSAPP_CONNECTION_MODE;
        this.loadingWhatsApp = false;
        if (!this.embedded) {
          this.loadPaymentStatus();
          this.loadApprovedTemplates();
        }
      },
      error: () => (this.loadingWhatsApp = false),
    });

    if (this.embedded) {
      return; // the rest of the page is not part of this step
    }

    this.tenantSettings.getUsage().subscribe({
      next: (usage) => {
        this.usage = usage;
        this.loadingUsage = false;
      },
      error: () => (this.loadingUsage = false),
    });

    this.tenantSettings.getCharges().subscribe({
      next: (charges) => {
        this.charges = charges;
        this.loadingCharges = false;
      },
      error: () => (this.loadingCharges = false),
    });
  }
}
