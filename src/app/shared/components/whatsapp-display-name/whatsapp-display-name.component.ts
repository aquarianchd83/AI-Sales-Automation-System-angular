import { Component, Injector, Input, OnChanges, OnInit } from '@angular/core';

import { WhatsAppDisplayName } from '../../../core/models/tenant-settings.model';
import { NotificationService } from '../../../core/services/notification.service';
import { PlatformWhatsAppSettingsService } from '../../../core/services/platform-whatsapp-settings.service';
import { TenantSettingsService } from '../../../core/services/tenant-settings.service';

/**
 * The business name customers see on WhatsApp instead of the phone number, with where Meta's approval stands, and a way to ask Meta for a
 * different name. The same card serves a tenant's own number (scope "tenant") and the platform number (scope "platform").
 */
@Component({
  selector: 'app-whatsapp-display-name',
  templateUrl: './whatsapp-display-name.component.html',
  styleUrls: ['./whatsapp-display-name.component.scss'],
})
export class WhatsAppDisplayNameComponent implements OnInit, OnChanges {
  @Input() scope: 'tenant' | 'platform' = 'tenant';
  /** "Test" or "Live" on the platform page; shown beside the title. */
  @Input() modeLabel?: string;
  /** Changes when the saved number changes, so the card reads Meta again. */
  @Input() refreshKey: unknown;

  info: WhatsAppDisplayName | null = null;
  loading = true;
  requesting = false;
  newName = '';

  constructor(
    private readonly injector: Injector,
    private readonly notify: NotificationService,
  ) {}

  // Only the service for this card's scope is created, so a page that never shows the other scope needs no provider for it.
  private get tenantSettings(): TenantSettingsService {
    return this.injector.get(TenantSettingsService);
  }

  private get platformSettings(): PlatformWhatsAppSettingsService {
    return this.injector.get(PlatformWhatsAppSettingsService);
  }

  ngOnInit(): void {
    this.load();
  }

  ngOnChanges(changes: { [key: string]: unknown }): void {
    if ((changes['refreshKey'] || changes['modeLabel']) && !this.loading) this.load();
  }

  /** null = not chosen yet: open unless the name is already approved. */
  private openChoice: boolean | null = null;

  get isOpen(): boolean {
    return this.openChoice ?? this.info?.state !== 'Approved';
  }

  toggleOpen(): void {
    this.openChoice = !this.isOpen;
  }

  get chipText(): string {
    switch (this.info?.state) {
      case 'Approved':
        return 'Approved';
      case 'Pending':
        return 'Waiting for Meta approval';
      case 'Declined':
        return 'Meta did not approve';
      case 'NotSet':
        return 'Not set yet';
      default:
        return 'Not available';
    }
  }

  get canSend(): boolean {
    return !this.requesting && !!this.info?.canRequest && this.newName.trim().length >= 3;
  }

  load(): void {
    this.loading = true;
    const call = this.scope === 'platform' ? this.platformSettings.getDisplayName() : this.tenantSettings.getWhatsAppDisplayName();
    call.subscribe({
      next: (info) => {
        this.info = info;
        this.loading = false;
      },
      error: () => {
        this.info = null;
        this.loading = false;
      },
    });
  }

  request(): void {
    if (!this.canSend) return;
    this.requesting = true;
    const name = this.newName.trim();
    const call = this.scope === 'platform' ? this.platformSettings.requestDisplayName(name) : this.tenantSettings.requestWhatsAppDisplayName(name);
    call.subscribe({
      next: (info) => {
        this.info = info;
        this.requesting = false;
        if (info.state === 'Pending' && info.requestedName === name) {
          this.notify.success('Display name request sent to Meta.');
          this.newName = '';
        }
      },
      error: () => {
        this.requesting = false;
        this.notify.error('The display name request could not be sent. Please try again.');
      },
    });
  }
}
