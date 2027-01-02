import { Location } from '@angular/common';
import { Component, OnInit } from '@angular/core';
import { MatDialog } from '@angular/material/dialog';
import { Router } from '@angular/router';

import { AI_MODEL_TYPES, AiModelRefreshResult, AiModelRefreshStatus, AiProviderModel } from '../../../core/models/platform.model';
import { AiProviderModelService } from '../../../core/services/ai-provider-model.service';
import { NotificationService } from '../../../core/services/notification.service';
import { ConfirmDialogComponent, ConfirmDialogData } from '../../../shared/components/confirm-dialog/confirm-dialog.component';
import { PlatformAiProviderModelFormDialogComponent } from '../platform-ai-provider-model-form-dialog/platform-ai-provider-model-form-dialog.component';
import { PlatformAiProviderModelCompareDialogComponent } from '../platform-ai-provider-model-compare-dialog/platform-ai-provider-model-compare-dialog.component';

@Component({
  selector: 'app-platform-ai-provider-models',
  templateUrl: './platform-ai-provider-models.component.html',
  styleUrls: ['./platform-ai-provider-models.component.scss'],
})
export class PlatformAiProviderModelsComponent implements OnInit {
  readonly modelTypes = AI_MODEL_TYPES;
  readonly columns = ['provider', 'model', 'modelId', 'type', 'tier', 'context', 'price', 'active', 'createdAt', 'actions'];

  models: AiProviderModel[] = [];
  loading = true;

  refreshing = false;
  /** What the last Refresh models click found; stays on the page until closed. */
  refreshResult: AiModelRefreshResult | null = null;
  refreshStatus: AiModelRefreshStatus | null = null;
  autoEnabled = true;
  everyDays = 7;
  savingAuto = false;

  search = '';
  providerFilter = '';
  typeFilter = '';
  statusFilter = '';

  constructor(
    private readonly modelService: AiProviderModelService,
    private readonly dialog: MatDialog,
    private readonly notify: NotificationService,
    private readonly location: Location,
    private readonly router: Router
  ) {}

  /** Whether there is a page to go back to (false when this page was the first one opened in the tab). */
  hasHistory(): boolean {
    return window.history.length > 1;
  }

  /** Back to the page the operator came from (AI Providers links here); opened directly, there is none, so it goes to AI Providers. */
  goBack(): void {
    if (this.hasHistory()) {
      this.location.back();
    } else {
      void this.router.navigateByUrl('/settings/ai-providers');
    }
  }

  ngOnInit(): void {
    this.load();
    this.loadRefreshStatus();
  }

  /** Asks for a confirmation first, then refreshes the list against what each provider still offers. */
  refresh(): void {
    const data: ConfirmDialogData = {
      title: 'Refresh models?',
      message:
        'We will ask each AI provider which models it still offers. Models a provider no longer lists will be removed from this page. ' +
        'A model that is still chosen in AI Providers or Model by task is replaced there by the closest available model, and we will tell you what changed.',
      confirmLabel: 'Refresh',
    };
    this.dialog
      .open(ConfirmDialogComponent, { data, width: '520px' })
      .afterClosed()
      .subscribe((confirmed) => {
        if (!confirmed) {
          return;
        }
        this.refreshing = true;
        this.modelService.refresh().subscribe({
          next: (result) => {
            this.refreshing = false;
            this.refreshResult = result;
            this.load();
            this.loadRefreshStatus();
          },
          error: () => (this.refreshing = false),
        });
      });
  }

  closeRefreshResult(): void {
    this.refreshResult = null;
  }

  /** Headline of the result box, in plain words. */
  get refreshHeadline(): string {
    const r = this.refreshResult;
    if (!r) {
      return '';
    }
    const removed = r.removed.length === 1 ? '1 model removed' : `${r.removed.length} models removed`;
    const moved = (r.replaced ?? []).reduce((n, x) => n + x.usedIn.length, 0);
    const movedText = moved ? `, ${moved} ${moved === 1 ? 'setting' : 'settings'} moved to a newer model` : '';
    const kept = r.kept.length ? `, ${r.kept.length} kept because no replacement was available` : '';
    return r.removed.length || r.kept.length ? `Refresh done: ${removed}${movedText}${kept}.` : 'Refresh done: every model is still offered, nothing was removed.';
  }

  /** Providers that could be asked and lost models, as "Google: removed a, b". */
  removedByProvider(): { provider: string; models: string[] }[] {
    const groups = new Map<string, string[]>();
    for (const m of this.refreshResult?.removed ?? []) {
      groups.set(m.provider, [...(groups.get(m.provider) ?? []), m.modelId]);
    }
    return Array.from(groups, ([provider, models]) => ({ provider, models }));
  }

  get notChecked() {
    return (this.refreshResult?.providers ?? []).filter((p) => !p.checked);
  }

  saveAuto(): void {
    const days = Math.round(Number(this.everyDays));
    if (!Number.isFinite(days) || days < 1 || days > 90) {
      this.notify.error('Choose between 1 and 90 days.');
      return;
    }
    this.savingAuto = true;
    this.modelService.saveRefreshSettings(this.autoEnabled, days).subscribe({
      next: (status) => {
        this.savingAuto = false;
        this.applyStatus(status);
        this.notify.success(status.autoEnabled ? `Automatic refresh is on, every ${status.everyDays} days.` : 'Automatic refresh is off.');
      },
      error: () => (this.savingAuto = false),
    });
  }

  private loadRefreshStatus(): void {
    this.modelService.getRefreshStatus().subscribe((status) => this.applyStatus(status));
  }

  private applyStatus(status: AiModelRefreshStatus): void {
    this.refreshStatus = status;
    this.autoEnabled = status.autoEnabled;
    this.everyDays = status.everyDays;
  }

  /** Providers present in the catalogue, for the filter dropdown. */
  get providers(): string[] {
    return Array.from(new Set(this.models.map((m) => m.provider))).sort();
  }

  /** Search, provider, type and status filters, applied to what the API returned. */
  get filtered(): AiProviderModel[] {
    const term = this.search.trim().toLowerCase();
    return this.models.filter(
      (m) =>
        (!this.providerFilter || m.provider === this.providerFilter) &&
        (!this.typeFilter || m.modelType === this.typeFilter) &&
        (!this.statusFilter || (this.statusFilter === 'active') === m.isActive) &&
        (!term || m.displayName.toLowerCase().includes(term) || m.modelId.toLowerCase().includes(term))
    );
  }

  compare(): void {
    this.dialog.open(PlatformAiProviderModelCompareDialogComponent, { data: { models: this.models }, width: '1000px', maxWidth: '96vw' });
  }

  create(): void {
    this.openForm();
  }

  edit(model: AiProviderModel): void {
    this.openForm(model);
  }

  formatTokens(value: number | null): string {
    if (value == null) {
      return '–';
    }
    return value >= 1_000_000 ? `${+(value / 1_000_000).toFixed(1)}M` : value >= 1000 ? `${Math.round(value / 1000)}K` : `${value}`;
  }

  toggleActive(model: AiProviderModel): void {
    const request = {
      provider: model.provider,
      displayName: model.displayName,
      modelId: model.modelId,
      modelType: model.modelType,
      contextWindowTokens: model.contextWindowTokens,
      maxOutputTokens: model.maxOutputTokens,
      inputPricePer1MUsd: model.inputPricePer1MUsd,
      outputPricePer1MUsd: model.outputPricePer1MUsd,
      costTier: model.costTier,
      bestFor: model.bestFor,
      description: model.description,
      isActive: !model.isActive,
      isDefault: model.isDefault,
    };
    this.modelService.update(model.id, request).subscribe({
      next: (saved) => {
        model.isActive = saved.isActive;
        this.notify.success(`${model.displayName} ${saved.isActive ? 'activated' : 'deactivated'}.`);
      },
      error: () => this.load(),
    });
  }

  delete(model: AiProviderModel): void {
    const data: ConfirmDialogData = {
      title: 'Delete model?',
      message: `"${model.displayName}" (${model.modelId}) will be removed from the catalogue. This cannot be undone.`,
      confirmLabel: 'Delete',
      destructive: true,
    };
    this.dialog
      .open(ConfirmDialogComponent, { data, width: '440px' })
      .afterClosed()
      .subscribe((confirmed) => {
        if (!confirmed) {
          return;
        }
        this.modelService.delete(model.id).subscribe(() => {
          this.notify.success('Model deleted.');
          this.load();
        });
      });
  }

  private openForm(model?: AiProviderModel): void {
    this.dialog
      .open(PlatformAiProviderModelFormDialogComponent, { data: { model, providers: this.providers }, width: '640px', disableClose: true })
      .afterClosed()
      .subscribe((saved) => {
        if (saved) {
          this.load();
        }
      });
  }

  private load(): void {
    this.loading = true;
    this.modelService.getAll().subscribe({
      next: (models) => {
        this.models = models;
        this.loading = false;
      },
      error: () => (this.loading = false),
    });
  }
}
