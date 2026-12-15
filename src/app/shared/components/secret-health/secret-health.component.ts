import { Component, Input, OnInit } from '@angular/core';

import { SecretHealth, SecretHealthItem } from '../../../core/models/platform-whatsapp.model';
import { SecretHealthService } from '../../../core/services/secret-health.service';

/** Where each module's keys are entered again. */
const ROUTES: Record<string, string> = {
  'platform-whatsapp': '/platform/whatsapp-settings',
  razorpay: '/platform/razorpay-test',
  email: '/platform/delivery-settings',
  sms: '/platform/delivery-settings',
  ai: '/platform/integration-settings',
  storage: '/platform/aws-settings',
  'meta-ads': '/platform/whatsapp-settings',
  tenants: '/platform/tenants',
};

/**
 * Tells a platform admin when saved keys can no longer be read (the server lost its encryption key folder).
 * With `module` it is a warning for that screen only; without it, it is the dashboard card listing every affected place.
 * Shows nothing when all keys are fine, or when the check can't be made.
 */
@Component({
  selector: 'app-secret-health',
  templateUrl: './secret-health.component.html',
  styleUrls: ['./secret-health.component.scss'],
})
export class SecretHealthComponent implements OnInit {
  /** Module id to show only that screen's keys; leave out for the full list. */
  @Input() module?: string;

  health: SecretHealth | null = null;
  items: SecretHealthItem[] = [];

  constructor(private readonly service: SecretHealthService) {}

  ngOnInit(): void {
    this.service.get().subscribe({
      next: (health) => {
        const all = health.items ?? [];
        this.items = this.module ? all.filter((i) => i.module === this.module) : all;
        this.health = this.items.length > 0 ? health : null;
      },
      error: () => (this.health = null),
    });
  }

  get total(): number {
    return this.items.reduce((sum, i) => sum + i.count, 0);
  }

  routeOf(item: SecretHealthItem): string {
    return ROUTES[item.module] ?? '/platform/dashboard';
  }

  linkLabel(item: SecretHealthItem): string {
    return item.module === 'tenants' ? 'View tenants' : 'Fix now';
  }
}
