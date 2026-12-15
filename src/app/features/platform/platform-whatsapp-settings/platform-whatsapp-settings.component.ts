import { Component, OnInit } from '@angular/core';
import { NonNullableFormBuilder, Validators } from '@angular/forms';
import { MatDialog } from '@angular/material/dialog';
import { finalize } from 'rxjs/operators';

import { DeliveryTestResult } from '../../../core/models/platform.model';
import { PlatformWhatsAppSettings, SecretHealth, PlatformWhatsAppSlot, UpdatePlatformWhatsAppSettingsRequest, WhatsAppMode } from '../../../core/models/platform-whatsapp.model';
import { SettingCategory, SettingItem } from '../../../core/models/settings.model';
import { SettingsService } from '../../../core/services/settings.service';
import { NotificationService } from '../../../core/services/notification.service';
import { PlatformWhatsAppSettingsService } from '../../../core/services/platform-whatsapp-settings.service';
import { PlatformModeStore } from '../../../core/services/platform-mode.store';
import { environment } from '../../../../environments/environment';
import { ConfirmDialogComponent, ConfirmDialogData } from '../../../shared/components/confirm-dialog/confirm-dialog.component';

/** https://host[:port] with no page path (a lone trailing slash is fine). http only for a machine of your own, while developing. */
const SITE_ADDRESS = /^\s*(https:\/\/[^\s/?#]+|http:\/\/(localhost|127\.0\.0\.1)(:\d+)?)\/?\s*$/i;

/**
 * The Platform Admin Console's WhatsApp page, organised by Test and Live mode: each mode has its own Meta app (the one tenants connect through)
 * and its own platform number (plan expiring, credits running out) - never a tenant's own. Saved to the database only, the access token encrypted at rest and never shown again: a blank token field keeps the
 * stored one and "Remove" clears it. The test sends Meta's own sample message from the SAVED number, so save first.
 */
@Component({
  selector: 'app-platform-whatsapp-settings',
  templateUrl: './platform-whatsapp-settings.component.html',
  styleUrls: ['./platform-whatsapp-settings.component.scss'],
})
export class PlatformWhatsAppSettingsComponent implements OnInit {
  readonly form = this.fb.group({
    enabled: true,
    phoneNumberId: ['', [Validators.pattern(/^\d{5,30}$/)]],
    /** The number as tenants dial it - the wa.me link on Tenant Conversations opens it. Verify fills it in. */
    displayPhoneNumber: ['', [Validators.pattern(/^\s*\+?[0-9 ()-]{8,20}\s*$/)]],
    whatsAppBusinessAccountId: ['', [Validators.pattern(/^\d{5,30}$/)]],
    accessToken: '',
    removeAccessToken: false,
    /** The Meta App Secret of this number's webhooks (tenant replies on Tenant Conversations). Blank keeps the stored one. */
    appSecret: '',
    removeAppSecret: false,
    /** This mode's Meta app. The secret and verify token are never shown again: blank keeps what is stored. */
    metaAppId: ['', [Validators.pattern(/^\d{5,30}$/)]],
    metaAppSecret: '',
    embeddedSignupConfigId: ['', [Validators.pattern(/^\d{5,30}$/)]],
    webhookVerifyToken: '',
    embeddedSignupEnabled: true,
    apiVersion: ['v19.0', [Validators.required, Validators.pattern(/^v\d{1,2}\.\d{1,2}$/)]],
    apiBaseUrl: ['', [Validators.pattern(/^https:\/\/\S+$/i)]],
    /** Platform-wide web addresses (same for Test and Live): where users open the app, and this app's API. */
    frontendUrl: ['', [Validators.pattern(SITE_ADDRESS)]],
    backendUrl: ['', [Validators.pattern(SITE_ADDRESS)]],
  });

  /** The keys that are the same for Test and Live (the WhatsApp category of the System settings): which provider the platform runs and the
   * simulator's failure rate. Saved on their own. */
  readonly appForm = this.fb.group({
    provider: '',
    simulatedFailureRatePercent: '',
  });
  readonly appKeys: Record<string, string> = {
    provider: 'WhatsApp:Provider',
    simulatedFailureRatePercent: 'WhatsApp:SimulatedFailureRatePercent',
  };
  appItems: Record<string, SettingItem> = {};
  savingApp = false;

  /** Where the test goes. Not part of the settings, so outside the form (and its "unsaved changes" state). */
  readonly testTo = this.fb.control('', [Validators.pattern(/^\s*\+[0-9 ()-]{8,20}\s*$/)]);

  current: PlatformWhatsAppSettings | null = null;
  readonly modes: WhatsAppMode[] = ['test', 'live'];
  /** Which mode's number the form below is showing and saving. Starts on the active mode. */
  editingMode: WhatsAppMode = 'test';
  savingMode = false;
  loading = true;
  loadFailed = false;
  /** Set when saved secrets can't be read any more, so the page can say why they show as not saved. */
  secretHealth: SecretHealth | null = null;
  saving = false;
  testing = false;
  verifying = false;
  /** The outcome of the last Verify; cleared as soon as anything on the page changes. */
  verifyResult: DeliveryTestResult | null = null;
  /** The outcome of the last test; cleared as soon as the form changes, since it no longer describes what is on screen. */
  testResult: DeliveryTestResult | null = null;

  constructor(
    private readonly fb: NonNullableFormBuilder,
    private readonly settings: PlatformWhatsAppSettingsService,
    private readonly systemSettings: SettingsService,
    private readonly notify: NotificationService,
    private readonly dialog: MatDialog,
    private readonly modeStore: PlatformModeStore
  ) {}

  ngOnInit(): void {
    this.load();
    this.loadApp();
    this.settings.getSecretHealth().subscribe({
      next: (health) => (this.secretHealth = health.unreadableCount > 0 ? health : null),
      error: () => (this.secretHealth = null),
    });
    this.form.valueChanges.subscribe(() => {
      this.testResult = null;
      this.verifyResult = null;
    });
  }

  get activeMode(): WhatsAppMode {
    return this.current?.activeMode ?? 'test';
  }

  slot(mode: WhatsAppMode): PlatformWhatsAppSlot | undefined {
    const c = this.current;
    const saved = mode === 'live' ? c?.live : c?.test;
    if (saved || !c) {
      return saved;
    }
    // An older server answers without the two saved numbers: what it sends is the one number there is.
    return mode !== this.activeMode
      ? undefined
      : {
          mode,
          phoneNumberId: c.phoneNumberId,
          whatsAppBusinessAccountId: c.whatsAppBusinessAccountId,
          displayPhoneNumber: c.displayPhoneNumber ?? '',
          hasAccessToken: c.hasAccessToken,
          accessTokenHint: c.accessTokenHint,
          hasAppSecret: !!c.hasAppSecret,
          appSecretHint: c.appSecretHint ?? null,
          isSaved: !!c.phoneNumberId && c.hasAccessToken,
        };
  }

  /** The saved number the form is showing. */
  get editingSlot(): PlatformWhatsAppSlot | undefined {
    return this.slot(this.editingMode);
  }

  /** The last four characters of the stored token, never the value. */
  get storedTokenHint(): string | null {
    const slot = this.editingSlot;
    return slot?.hasAccessToken ? slot.accessTokenHint ?? 'set' : null;
  }

  /** What the editing mode already has stored for a secret: the last four characters, never the value. */
  get storedMetaSecretHint(): string | null {
    const k = this.editingSlot;
    return k?.hasMetaAppSecret ? k.metaAppSecretHint ?? 'set' : null;
  }

  get storedVerifyTokenHint(): string | null {
    const k = this.editingSlot;
    return k?.hasWebhookVerifyToken ? k.webhookVerifyTokenHint ?? 'set' : null;
  }

  /** Why a mode cannot be made active yet, or null. */
  modeBlocker(mode: WhatsAppMode): string | null {
    return this.slot(mode)?.isSaved ? null : `Save the ${this.label(mode)} phone number id and access token first.`;
  }

  label(mode: WhatsAppMode): string {
    return mode === 'live' ? 'Live' : 'Test';
  }

  /** Opens the other mode's number in the form. Unsaved typing is never thrown away silently. */
  selectEditing(mode: WhatsAppMode): void {
    if (mode === this.editingMode) {
      return;
    }
    if (!this.form.pristine) {
      this.notify.error(`Save or discard your changes to ${this.label(this.editingMode)} mode first, then open ${this.label(mode)} mode.`);
      return;
    }
    this.editingMode = mode;
    this.verifyResult = null;
    this.testResult = null;
    if (this.current) {
      this.apply(this.current);
    }
  }

  chooseActiveMode(mode: WhatsAppMode): void {
    if (this.savingMode || mode === this.activeMode || this.modeBlocker(mode)) {
      return;
    }
    if (mode === 'test') {
      this.applyActiveMode(mode);
      return;
    }
    const data: ConfirmDialogData = {
      title: 'Switch to Live mode?',
      message:
        'Tenants will now connect through your Live Meta app, and the platform will send tenant notices from the Live WhatsApp number, so real tenants get real messages. ' +
        'Everything saved for Test stays as it is and can be switched back to any time.',
      confirmLabel: 'Switch to Live',
      destructive: true,
    };
    this.dialog
      .open(ConfirmDialogComponent, { data, width: '460px' })
      .afterClosed()
      .subscribe((confirmed) => {
        if (confirmed) {
          this.applyActiveMode(mode);
        }
      });
  }

  private applyActiveMode(mode: WhatsAppMode): void {
    this.savingMode = true;
    this.settings
      .setActiveMode(mode)
      .pipe(finalize(() => (this.savingMode = false)))
      .subscribe({
        next: (settings) => {
          this.notify.success(`Now using the ${this.label(mode)} Meta app and number. Everything saved for the other mode is unchanged.`);
          this.verifyResult = null;
          this.testResult = null;
          this.applyKeepingEdits(settings);
        },
        error: () => {
          // ErrorInterceptor toasts it.
        },
      });
  }

  /** Takes in new server state without touching what is typed in the form. */
  private applyKeepingEdits(settings: PlatformWhatsAppSettings): void {
    this.modeStore.setWhatsApp(settings.activeMode ?? 'test');
    if (this.form.pristine) {
      this.apply(settings);
    } else {
      this.current = settings;
    }
  }

  load(): void {
    this.loading = true;
    this.loadFailed = false;
    this.settings
      .get()
      .pipe(finalize(() => (this.loading = false)))
      .subscribe({
        next: (settings) => this.apply(settings),
        error: () => (this.loadFailed = true),
      });
  }

  /** What "Connect with Meta" still needs in the mode in use, from the SAVED values (not what is typed but unsaved). */
  get signupMissing(): string[] {
    const k = this.slot(this.activeMode);
    return [
      [k?.metaAppId, 'App id'],
      [k?.hasMetaAppSecret, 'App secret'],
      [k?.embeddedSignupConfigId, 'Embedded Signup config id'],
    ]
      .filter(([value]) => !value)
      .map(([, label]) => label as string);
  }

  /** The saved on/off switch. On unless it was explicitly saved as off. */
  get signupSwitchedOn(): boolean {
    return this.current?.embeddedSignupEnabled !== false;
  }

  /** Tenants can use "Connect with Meta": switched on and the mode in use has everything it needs saved. */
  get signupAvailable(): boolean {
    return this.signupSwitchedOn && !this.signupMissing.length;
  }

  /** Where Meta sends WhatsApp events: the Backend URL typed above plus the API path. One address serves both the Test and the Live app.
   * Empty until a valid Backend URL is entered - the browser's own address is never used, since it is not the API's public address. */
  get webhookUrl(): string {
    const ctrl = this.form.controls.backendUrl;
    const backend = ctrl.value.trim().replace(/\/+$/, '');
    if (!backend || ctrl.invalid) {
      return '';
    }
    const base = environment.apiBaseUrl;
    const path = /^https?:\/\//i.test(base) ? new URL(base).pathname : base;
    return `${backend}${path.replace(/\/+$/, '')}/webhooks/whatsapp`;
  }

  copyWebhookUrl(): void {
    if (!this.webhookUrl) {
      return;
    }
    const done = () => this.notify.success('Webhook address copied.');
    if (navigator.clipboard?.writeText) {
      navigator.clipboard.writeText(this.webhookUrl).then(done, () => this.notify.error('Could not copy. Select the address and copy it by hand.'));
    } else {
      this.notify.error('Could not copy. Select the address and copy it by hand.');
    }
  }

  discard(): void {
    this.load();
    this.loadApp();
  }

  loadApp(): void {
    this.systemSettings.getCategory('WhatsApp').subscribe({ next: (category) => this.applyApp(category) });
  }

  private saveApp(): void {
    if (this.savingApp || this.appForm.pristine) {
      return;
    }
    const values: Record<string, string | null> = {};
    for (const [control, key] of Object.entries(this.appKeys)) {
      const c = this.appForm.get(control)!;
      if (c.dirty) {
        values[key] = String(c.value).trim();
      }
    }
    if (!Object.keys(values).length) {
      this.notify.info('No changes to save.');
      return;
    }
    this.savingApp = true;
    this.systemSettings
      .update('WhatsApp', values)
      .pipe(finalize(() => (this.savingApp = false)))
      .subscribe({
        next: () => {
          this.notify.success('WhatsApp app settings saved.');
          this.loadApp();
        },
      });
  }

  private applyApp(category: SettingCategory): void {
    const reset: Record<string, string> = {};
    this.appItems = {};
    for (const [control, key] of Object.entries(this.appKeys)) {
      const item = category.items.find((i) => i.key === key);
      if (item) {
        this.appItems[control] = item;
      }
      reset[control] = item && !item.isSecret ? item.value ?? '' : '';
    }
    this.appForm.reset(reset);
  }

  /** Nothing to save on either part of the page. */
  get pristine(): boolean {
    return this.form.pristine && this.appForm.pristine;
  }

  /** One Save for the whole page: the number and its settings, then the shared Meta app keys. */
  save(): void {
    if (this.saving || this.savingApp || this.pristine) {
      return;
    }
    if (this.form.pristine) {
      this.saveApp();
      return;
    }
    this.form.markAllAsTouched();
    if (this.form.invalid) {
      return;
    }

    const request = this.buildRequest();
    const hasToken = request.accessToken === null ? !!this.editingSlot?.hasAccessToken : request.accessToken !== '';
    // The server checks the other mode too; this is only the quick message for the number being edited.
    if (request.enabled && this.editingMode === this.activeMode && (!request.phoneNumberId || !hasToken)) {
      this.notify.error('Enter the phone number id and the access token before turning the platform WhatsApp number on.');
      return;
    }

    this.saving = true;
    this.settings
      .save(request)
      .pipe(finalize(() => (this.saving = false)))
      .subscribe({
        next: (settings) => {
          this.notify.success('Platform WhatsApp saved. It applies from the next request - no restart needed.');
          this.apply(settings);
          if (!this.appForm.pristine) {
            this.saveApp();
          }
        },
        error: () => {
          // ErrorInterceptor toasts it.
        },
      });
  }

  /** Asks Meta whether the saved number and token work, without sending any message. */
  verify(): void {
    if (this.verifying) {
      return;
    }
    if (!this.pristine) {
      this.notify.error('Save the settings first - Verify checks the saved number.');
      return;
    }

    this.verifying = true;
    this.verifyResult = null;
    this.settings
      .verify()
      .pipe(finalize(() => (this.verifying = false)))
      .subscribe({
        next: (result) => (this.verifyResult = result),
        error: () => {
          // ErrorInterceptor toasts it.
        },
      });
  }

  /** Sends Meta's sample message from the saved number to prove the credentials work end to end. */
  sendTest(): void {
    const to = this.testTo.value.trim();
    if (this.testing || !to || this.testTo.invalid) {
      this.testTo.markAsTouched();
      return;
    }
    if (!this.pristine) {
      this.notify.error('Save the settings first - the test uses the saved number.');
      return;
    }

    this.testing = true;
    this.testResult = null;
    this.settings
      .test(to)
      .pipe(finalize(() => (this.testing = false)))
      .subscribe({
        next: (result) => (this.testResult = result),
        error: () => {
          // ErrorInterceptor toasts it.
        },
      });
  }

  /** Token: blank = null = keep what is stored; "Remove" = '' = clear it. */
  private buildRequest(): UpdatePlatformWhatsAppSettingsRequest {
    const raw = this.form.getRawValue();
    return {
      enabled: raw.enabled,
      phoneNumberId: raw.phoneNumberId.trim(),
      // Only when edited: Verify may have filled it in since this page loaded.
      displayPhoneNumber: this.form.controls.displayPhoneNumber.dirty ? raw.displayPhoneNumber.trim() : null,
      whatsAppBusinessAccountId: raw.whatsAppBusinessAccountId.trim(),
      accessToken: raw.removeAccessToken ? '' : raw.accessToken.trim() || null,
      appSecret: raw.removeAppSecret ? '' : raw.appSecret.trim() || null,
      apiVersion: raw.apiVersion.trim(),
      apiBaseUrl: raw.apiBaseUrl.trim(),
      frontendUrl: raw.frontendUrl.trim().replace(/\/+$/, ''),
      backendUrl: raw.backendUrl.trim().replace(/\/+$/, ''),
      mode: this.editingMode,
      metaAppId: raw.metaAppId.trim(),
      metaAppSecret: raw.metaAppSecret.trim() || null,
      embeddedSignupConfigId: raw.embeddedSignupConfigId.trim(),
      webhookVerifyToken: raw.webhookVerifyToken.trim() || null,
      embeddedSignupEnabled: raw.embeddedSignupEnabled,
    };
  }

  private apply(settings: PlatformWhatsAppSettings): void {
    this.modeStore.setWhatsApp(settings.activeMode ?? 'test');
    const first = this.current === null;
    this.current = settings;
    if (first) {
      this.editingMode = this.activeMode;
    }
    const slot = this.editingSlot;
    this.form.reset({
      enabled: settings.enabled,
      phoneNumberId: slot?.phoneNumberId ?? settings.phoneNumberId,
      displayPhoneNumber: slot?.displayPhoneNumber ?? settings.displayPhoneNumber ?? '',
      whatsAppBusinessAccountId: slot?.whatsAppBusinessAccountId ?? settings.whatsAppBusinessAccountId,
      accessToken: '',
      removeAccessToken: false,
      appSecret: '',
      removeAppSecret: false,
      metaAppId: slot?.metaAppId ?? '',
      metaAppSecret: '',
      embeddedSignupConfigId: slot?.embeddedSignupConfigId ?? '',
      webhookVerifyToken: '',
      embeddedSignupEnabled: settings.embeddedSignupEnabled !== false,
      apiVersion: settings.apiVersion,
      apiBaseUrl: settings.apiBaseUrl,
      frontendUrl: settings.frontendUrl ?? '',
      backendUrl: settings.backendUrl ?? '',
    });
  }
}
