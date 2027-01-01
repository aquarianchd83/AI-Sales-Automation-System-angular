import { Component, OnInit } from '@angular/core';
import { finalize } from 'rxjs/operators';

import { NotificationService } from '../../../core/services/notification.service';
import { ProviderAlert, ProviderAlertService } from '../../../core/services/provider-alert.service';

/** Platform > Monitoring > Provider alerts: services we pay for that have refused work for lack of money or credit. */
@Component({
  selector: 'app-platform-provider-alerts',
  templateUrl: './platform-provider-alerts.component.html',
  styleUrls: ['./platform-provider-alerts.component.scss'],
})
export class PlatformProviderAlertsComponent implements OnInit {
  alerts: ProviderAlert[] = [];
  loading = true;
  failed = false;
  resolvingId: string | null = null;
  /** The alert whose steps are shown under the table. */
  selected: ProviderAlert | null = null;

  constructor(
    private readonly service: ProviderAlertService,
    private readonly notify: NotificationService
  ) {}

  ngOnInit(): void {
    this.load();
  }

  load(): void {
    this.loading = true;
    this.failed = false;
    this.service
      .getAll(false)
      .pipe(finalize(() => (this.loading = false)))
      .subscribe({
        next: (alerts) => {
          this.alerts = alerts;
          this.selected = alerts.find((a) => a.id === this.selected?.id) ?? alerts.find((a) => a.isOpen) ?? alerts[0] ?? null;
        },
        error: () => (this.failed = true),
      });
  }

  select(alert: ProviderAlert): void {
    this.selected = alert;
  }

  /** Meta payment alerts belong to one tenant's own account. */
  isTenantOwned(alert: ProviderAlert): boolean {
    return !!alert.tenantId;
  }

  steps(alert: ProviderAlert): string[] {
    if (this.isTenantOwned(alert)) {
      return [
        'Tell the tenant: open Tenant conversations and send them a message (their dashboard already shows the problem).',
        'They open WhatsApp Manager at Meta, go to Payment settings, and add a payment method or top up credit.',
        'This alert closes by itself as soon as a message of theirs is delivered.',
      ];
    }
    return [
      `Open the ${alert.provider} billing page and go to Billing.`,
      'Add credit, or switch on automatic recharge.',
      'This alert closes by itself the next time the provider answers a request. You can also mark it resolved below.',
    ];
  }

  markResolved(alert: ProviderAlert): void {
    this.resolvingId = alert.id;
    this.service
      .resolve(alert.id)
      .pipe(finalize(() => (this.resolvingId = null)))
      .subscribe({
        next: () => {
          this.notify.success('The alert was marked as resolved. It comes back if the provider refuses again.');
          this.load();
        },
        error: () => this.notify.error('The alert could not be marked as resolved. Please try again.'),
      });
  }
}
