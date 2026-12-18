import { Component, OnInit, TemplateRef } from '@angular/core';
import { MatDialog } from '@angular/material/dialog';
import { Sort } from '@angular/material/sort';
import { Router } from '@angular/router';
import { finalize } from 'rxjs/operators';

import { formatUnits } from '../../../core/models/billing.model';
import { PlatformCreditPack, PlatformPlan } from '../../../core/models/platform.model';
import { PLATFORM_FEATURE_LABELS } from '../../../core/models/wallet.model';
import { NotificationService } from '../../../core/services/notification.service';
import { GridSortKeys } from '../../../shared/pipes/grid-sort.pipe';
import { PlatformBillingService } from '../../../core/services/platform-billing.service';
import { ConfirmDialogComponent, ConfirmDialogData } from '../../../shared/components/confirm-dialog/confirm-dialog.component';
import { PlatformCreditPackFormDialogComponent } from '../platform-credit-pack-form-dialog/platform-credit-pack-form-dialog.component';

@Component({
  selector: 'app-platform-billing',
  templateUrl: './platform-billing.component.html',
  styleUrls: ['./platform-billing.component.scss'],
})
export class PlatformBillingComponent implements OnInit {
  readonly packColumns = ['name', 'units', 'price', 'status', 'actions'];
  readonly formatUnits = formatUnits;
  readonly featureLabels = PLATFORM_FEATURE_LABELS;

  plans: PlatformPlan[] = [];
  loadingPlans = true;
  reactivatingId: string | null = null;

  packs: PlatformCreditPack[] = [];

  packSort: Sort | null = null;

  /** What each sortable column of the credit packs tables orders by. */
  readonly packSortKeys: GridSortKeys<PlatformCreditPack> = {
    name: (p) => p.name,
    units: (p) => p.units,
    price: (p) => p.priceLocal,
    status: (p) => (p.isActive ? 1 : 0),
  };
  loadingPacks = true;

  constructor(
    private readonly billing: PlatformBillingService,
    private readonly dialog: MatDialog,
    private readonly notify: NotificationService,
    private readonly router: Router
  ) {}

  ngOnInit(): void {
    this.loadPlans();
    this.loadPacks();
  }

  /** Shown in the operator's own currency (from their profile country); the catalog itself is still
   * authored in USD, which is what the add/edit dialog writes. */
  formatPrice(plan: PlatformPlan): string {
    if (!plan.priceMonthlyLocal) {
      return 'Not sold in India';
    }
    const whole = Number.isInteger(plan.priceMonthlyLocal);
    return `${plan.currencySymbol}${plan.priceMonthlyLocal.toFixed(whole ? 0 : 2)}/mo`;
  }

  /** The authored figure, for the card's secondary line — so an operator editing the plan knows what the
   * dialog will show them. Omitted when the operator is already on USD. */
  formatBasePrice(plan: PlatformPlan): string | null {
    if (plan.currencyCode === 'USD') {
      return null;
    }
    const usd = plan.priceMonthlyCents / 100;
    return `$${usd.toFixed(usd % 1 === 0 ? 0 : 2)} USD`;
  }

  formatPackPrice(pack: PlatformCreditPack): string {
    if (!pack.priceLocal) {
      return 'Not sold in India';
    }
    return `${pack.currencySymbol}${pack.priceLocal.toFixed(Number.isInteger(pack.priceLocal) ? 0 : 2)}`;
  }

  get activePacks(): PlatformCreditPack[] {
    return this.packs.filter((p) => p.isActive);
  }

  get retiredPacks(): PlatformCreditPack[] {
    return this.packs.filter((p) => !p.isActive);
  }

  /** Retired packs stay out of the table; this opens them in a popup. */
  showRetiredPacks(template: TemplateRef<unknown>): void {
    this.dialog.open(template, { width: '900px', maxWidth: '95vw' });
  }

  /** Puts a retired pack back on sale; its country prices stay as they are. */
  reactivatePack(pack: PlatformCreditPack): void {
    this.reactivatingId = pack.id;
    this.billing
      .updateCreditPack(pack.id, { name: pack.name, units: pack.units, priceCents: pack.priceCents, isActive: true })
      .pipe(finalize(() => (this.reactivatingId = null)))
      .subscribe({
        next: () => {
          this.notify.success('Credit pack reactivated.');
          this.loadPacks();
          if (this.retiredPacks.every((p) => p.id === pack.id)) {
            this.dialog.closeAll();
          }
        },
      });
  }

  addPack(): void {
    this.openPackDialog(null);
  }

  editPack(pack: PlatformCreditPack): void {
    this.openPackDialog(pack);
  }

  retirePack(pack: PlatformCreditPack): void {
    const data: ConfirmDialogData = {
      title: 'Retire this credit pack?',
      message: `${pack.name} will stop being offered. Credits tenants already bought from it are unaffected.`,
      confirmLabel: 'Retire',
      destructive: true,
    };
    this.dialog
      .open(ConfirmDialogComponent, { data, width: '460px' })
      .afterClosed()
      .subscribe((confirmed) => {
        if (!confirmed) {
          return;
        }
        this.billing.deleteCreditPack(pack.id).subscribe({
          next: () => {
            this.notify.success('Credit pack retired.');
            this.loadPacks();
          },
        });
      });
  }

  /** Plans are created and edited on their own page, which shows what the plan will cost to serve. */
  addPlan(): void {
    this.router.navigate(['/platform/billing/plans/new']);
  }

  get activePlans(): PlatformPlan[] {
    return this.plans.filter((p) => p.isActive);
  }

  get retiredPlans(): PlatformPlan[] {
    return this.plans.filter((p) => !p.isActive);
  }

  /** Retired plans stay out of the catalog; this opens them in a popup. */
  showRetired(template: TemplateRef<unknown>): void {
    this.dialog.open(template, { width: '980px', maxWidth: '95vw' });
  }

  editPlan(plan: PlatformPlan): void {
    this.dialog.closeAll();
    this.router.navigate(['/platform/billing/plans', plan.id]);
  }

  retirePlan(plan: PlatformPlan): void {
    const data: ConfirmDialogData = {
      title: 'Retire this plan?',
      message: `${plan.name} will no longer be offered to new or upgrading tenants. Existing subscribers keep their current limits — this never deletes the plan outright.`,
      confirmLabel: 'Retire',
      destructive: true,
    };
    this.dialog
      .open(ConfirmDialogComponent, { data, width: '460px' })
      .afterClosed()
      .subscribe((confirmed) => {
        if (!confirmed) {
          return;
        }
        this.billing.deletePlan(plan.id).subscribe({
          next: () => {
            this.notify.success('Plan retired.');
            this.loadPlans();
          },
        });
      });
  }

  /** Puts a retired plan back on sale. Only the identifying fields are sent - credits, features and country prices stay as they are. */
  reactivatePlan(plan: PlatformPlan): void {
    this.reactivatingId = plan.id;
    this.billing
      .updatePlan(plan.id, {
        name: plan.name,
        maxUsers: plan.maxUsers,
        maxMessagesPerMonth: plan.maxMessagesPerMonth,
        maxCampaigns: plan.maxCampaigns,
        maxKnowledgeBaseArticles: plan.maxKnowledgeBaseArticles,
        priceMonthlyCents: plan.priceMonthlyCents,
        isActive: true,
      })
      .pipe(finalize(() => (this.reactivatingId = null)))
      .subscribe({
        next: () => {
          this.notify.success('Plan reactivated.');
          this.loadPlans();
          if (!this.retiredPlans.length || this.retiredPlans.every((p) => p.id === plan.id)) {
            this.dialog.closeAll();
          }
        },
      });
  }

  private openPackDialog(pack: PlatformCreditPack | null): void {
    this.dialog
      .open(PlatformCreditPackFormDialogComponent, { data: { pack }, width: '720px', maxWidth: '95vw', disableClose: true })
      .afterClosed()
      .subscribe((saved) => {
        if (saved) {
          this.loadPacks();
        }
      });
  }

  private loadPacks(): void {
    this.loadingPacks = true;
    this.billing.getCreditPacks().subscribe({
      next: (packs) => {
        this.packs = packs;
        this.loadingPacks = false;
      },
      error: () => (this.loadingPacks = false),
    });
  }

  private loadPlans(): void {
    this.loadingPlans = true;
    this.billing.getPlans().subscribe({
      next: (plans) => {
        this.plans = plans;
        this.loadingPlans = false;
      },
      error: () => (this.loadingPlans = false),
    });
  }
}
