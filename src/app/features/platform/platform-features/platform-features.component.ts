import { Component, OnInit } from '@angular/core';
import { forkJoin } from 'rxjs';
import { finalize } from 'rxjs/operators';

import { NotificationService } from '../../../core/services/notification.service';
import { PlatformFeatureSwitchService } from '../../../core/services/platform-feature-switch.service';
import { MetaAdsSwitch, PLATFORM_FEATURE_ICONS, PlatformFeature, PlatformFeatureSwitch, TestMessagePanelSwitch } from '../../../core/models/wallet.model';

/**
 * The Platform Admin Console's Features page: publish or unpublish each feature for the whole platform. An unpublished feature disappears from every
 * tenant's menu and is refused by the API, whatever the tenant's plan includes. Each switch saves on its own and applies from the next request.
 */
@Component({
  selector: 'app-platform-features',
  templateUrl: './platform-features.component.html',
  styleUrls: ['./platform-features.component.scss'],
})
export class PlatformFeaturesComponent implements OnInit {
  features: PlatformFeatureSwitch[] = [];
  loading = true;
  loadFailed = false;
  /** The Meta Ads switch: off unless the platform admin has turned it on. */
  metaAds: MetaAdsSwitch = { enabled: true, updatedAtUtc: null };
  savingMetaAds = false;
  /** The tenants' "Send a test message" panel switch: off unless the platform admin has turned it on. */
  testPanel: TestMessagePanelSwitch = { enabled: false, updatedAtUtc: null };
  savingTestPanel = false;
  /** The feature whose switch is being saved: its toggle is disabled meanwhile. */
  saving: PlatformFeature | null = null;

  readonly icons = PLATFORM_FEATURE_ICONS;

  constructor(
    private readonly switches: PlatformFeatureSwitchService,
    private readonly notify: NotificationService
  ) {}

  ngOnInit(): void {
    this.load();
  }

  get unpublishedCount(): number {
    return this.features.filter((f) => !f.published).length;
  }

  load(): void {
    this.loading = true;
    this.loadFailed = false;
    forkJoin({ features: this.switches.getAll(), metaAds: this.switches.getMetaAds(), testPanel: this.switches.getTestMessagePanel() })
      .pipe(finalize(() => (this.loading = false)))
      .subscribe({
        next: ({ features, metaAds, testPanel }) => {
          this.features = features;
          this.metaAds = metaAds;
          this.testPanel = testPanel;
        },
        error: () => (this.loadFailed = true),
      });
  }

  toggle(item: PlatformFeatureSwitch, published: boolean): void {
    this.saving = item.feature;
    this.switches
      .setPublished(item.feature, published)
      .pipe(finalize(() => (this.saving = null)))
      .subscribe({
        next: (updated) => {
          this.features = this.features.map((f) => (f.feature === updated.feature ? updated : f));
          this.notify.success(`${updated.label} ${updated.published ? 'published' : 'unpublished'} for all tenants.`);
        },
        // The toggle already moved on screen: put the list back to what the server still holds.
        error: () => {
          this.features = [...this.features];
          this.notify.error(`Could not ${published ? 'publish' : 'unpublish'} ${item.label}. Nothing was changed.`);
        },
      });
  }

  toggleMetaAds(enabled: boolean): void {
    this.savingMetaAds = true;
    this.switches
      .setMetaAds(enabled)
      .pipe(finalize(() => (this.savingMetaAds = false)))
      .subscribe({
        next: (updated) => {
          this.metaAds = updated;
          this.notify.success(`Meta Ads switched ${updated.enabled ? 'on' : 'off'} for all tenants.`);
        },
        // The toggle already moved on screen: put it back to what the server still holds.
        error: () => {
          this.metaAds = { ...this.metaAds };
          this.notify.error(`Could not switch Meta Ads ${enabled ? 'on' : 'off'}. Nothing was changed.`);
        },
      });
  }

  toggleTestPanel(enabled: boolean): void {
    this.savingTestPanel = true;
    this.switches
      .setTestMessagePanel(enabled)
      .pipe(finalize(() => (this.savingTestPanel = false)))
      .subscribe({
        next: (updated) => {
          this.testPanel = updated;
          this.notify.success(`Test message panel switched ${updated.enabled ? 'on' : 'off'} for all tenants.`);
        },
        // The toggle already moved on screen: put it back to what the server still holds.
        error: () => {
          this.testPanel = { ...this.testPanel };
          this.notify.error(`Could not switch the test message panel ${enabled ? 'on' : 'off'}. Nothing was changed.`);
        },
      });
  }
}
