import { Sort } from '@angular/material/sort';
import { Component, OnDestroy, OnInit } from '@angular/core';
import { FormControl } from '@angular/forms';
import { MatDialog } from '@angular/material/dialog';
import { PageEvent } from '@angular/material/paginator';
import { Subject, of } from 'rxjs';
import { catchError, debounceTime, distinctUntilChanged, finalize, switchMap, takeUntil } from 'rxjs/operators';

import {
  DeliveryTrackingCampaignOption,
  DeliveryTrackingPage,
  DeliveryTrackingQuery,
  DeliveryTrackingRow,
  DeliveryTrackingSummary,
} from '../../../core/models/platform-delivery-tracking.model';
import { PlatformTenantListItem } from '../../../core/models/platform.model';
import { ConfirmDialogComponent, ConfirmDialogData } from '../../../shared/components/confirm-dialog/confirm-dialog.component';
import { NotificationService } from '../../../core/services/notification.service';
import { PlatformDeliveryTrackingService } from '../../../core/services/platform-delivery-tracking.service';
import { PlatformTenantService } from '../../../core/services/platform-tenant.service';
import { PlatformDeliveryHistoryDialogComponent } from '../platform-delivery-history-dialog/platform-delivery-history-dialog.component';

interface StatusChip {
  label: string;
  cls: string;
}

/** Platform admin: which campaign WhatsApp messages went out, whether they reached the customer, and if not why and where they are stuck. */
@Component({
  selector: 'app-platform-delivery-tracking',
  templateUrl: './platform-delivery-tracking.component.html',
  styleUrls: ['./platform-delivery-tracking.component.scss'],
})
export class PlatformDeliveryTrackingComponent implements OnInit, OnDestroy {
  readonly displayedColumns = ['time', 'campaign', 'customer', 'message', 'status', 'why', 'history'];
  readonly statusOptions = [
    { value: '', label: 'All' },
    { value: 'notdelivered', label: 'Not delivered (all kinds)' },
    { value: 'failed', label: 'Failed' },
    { value: 'sent', label: 'Sent, no receipt yet' },
    { value: 'queued', label: 'Waiting to be sent' },
    { value: 'notsent', label: 'Never sent (customers waiting)' },
    { value: 'delivered', label: 'Delivered' },
    { value: 'read', label: 'Read' },
  ];
  readonly rangeOptions = [
    { value: 1, label: 'Last 24 hours' },
    { value: 7, label: 'Last 7 days' },
    { value: 30, label: 'Last 30 days' },
    { value: 0, label: 'All time' },
  ];
  readonly pageSizeOptions = [25, 50, 100];

  readonly searchControl = new FormControl<string>('', { nonNullable: true });
  tenants: PlatformTenantListItem[] = [];
  campaigns: DeliveryTrackingCampaignOption[] = [];
  tenantId = '';
  campaignId = '';
  status = '';
  rangeDays = 7;
  /** 'campaign' = tenants' campaign messages, 'platform' = notices and chat messages the platform sent from its own number, 'test' = "send a test message" sends. */
  view: 'campaign' | 'platform' | 'test' = 'campaign';

  page: DeliveryTrackingPage = { items: [], total: 0, page: 1, pageSize: 50 };
  summary: DeliveryTrackingSummary | null = null;
  loading = true;
  expanded: DeliveryTrackingRow | null = null;

  private sortBy?: string;
  private sortDir?: 'asc' | 'desc';
  private pageIndex = 1;
  private pageSize = 50;
  private readonly reload$ = new Subject<void>();
  private readonly summaryQuery$ = new Subject<DeliveryTrackingQuery>();
  private readonly campaignsFor$ = new Subject<string>();
  private readonly destroy$ = new Subject<void>();

  constructor(
    private readonly tracking: PlatformDeliveryTrackingService,
    private readonly tenantService: PlatformTenantService,
    private readonly dialog: MatDialog,
    private readonly notify: NotificationService,
  ) {}

  ngOnInit(): void {
    this.tenantService
      .getPaged({ page: 1, pageSize: 200 })
      .pipe(catchError(() => of(null)), takeUntil(this.destroy$))
      .subscribe((result) => (this.tenants = result?.items ?? []));

    this.searchControl.valueChanges.pipe(debounceTime(300), distinctUntilChanged(), takeUntil(this.destroy$)).subscribe(() => this.filtersChanged());

    // switchMap drops an older summary/campaign response when a newer request starts, so cards and options never show stale data.
    this.summaryQuery$
      .pipe(
        switchMap((query) => this.tracking.summary(query).pipe(catchError(() => of(null)))),
        takeUntil(this.destroy$),
      )
      .subscribe((s) => (this.summary = s));
    this.campaignsFor$
      .pipe(
        switchMap((tenantId) => this.tracking.campaigns(tenantId || undefined).pipe(catchError(() => of([])))),
        takeUntil(this.destroy$),
      )
      .subscribe((c) => (this.campaigns = c));
    this.loadCampaigns();

    this.reload$
      .pipe(
        switchMap(() => {
          this.loading = true;
          const query = this.buildQuery();
          this.summaryQuery$.next(query);
          return this.tracking.list(query).pipe(
            catchError(() => of<DeliveryTrackingPage>({ items: [], total: 0, page: 1, pageSize: this.pageSize })),
            finalize(() => (this.loading = false)),
          );
        }),
        takeUntil(this.destroy$),
      )
      .subscribe((page) => (this.page = page));
    this.reload$.next();
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }

  onTenantChanged(): void {
    this.campaignId = '';
    this.loadCampaigns();
    this.filtersChanged();
  }

  filtersChanged(): void {
    this.pageIndex = 1;
    this.expanded = null;
    this.reload$.next();
  }

  onSort(sort: Sort): void {
    this.sortBy = sort.direction ? sort.active : undefined;
    this.sortDir = sort.direction || undefined;
    this.pageIndex = 1;
    this.expanded = null;
    this.reload$.next();
  }

  onPage(event: PageEvent): void {
    this.pageIndex = event.pageIndex + 1;
    this.pageSize = event.pageSize;
    this.reload$.next();
  }

  get isPlatform(): boolean {
    return this.view !== 'campaign';
  }

  /** Status choices; "never sent" is a campaign idea, so the platform view leaves it out. */
  get visibleStatusOptions(): { value: string; label: string }[] {
    return this.isPlatform ? this.statusOptions.filter((o) => o.value !== 'notsent') : this.statusOptions;
  }

  onViewChanged(): void {
    this.campaignId = '';
    if (this.isPlatform && this.status === 'notsent') {
      this.status = '';
    }
    this.filtersChanged();
  }

  /** Clicking a summary card shows just those messages; clicking the active card again (or Total) shows everything. */
  showOnly(status: string): void {
    this.status = this.status === status ? '' : status;
    this.filtersChanged();
  }

  /** The card to highlight: Total when no status is picked. A status with no card (e.g. "Never sent") highlights none. */
  isCardActive(status: string): boolean {
    return this.status === status;
  }

  /** Share of all messages, as a whole percent for the summary box badges (0 when there are no messages). */
  pct(count: number, total: number): number {
    return total > 0 ? Math.round((count / total) * 100) : 0;
  }

  toggle(row: DeliveryTrackingRow): void {
    this.expanded = this.expanded?.id === row.id ? null : row;
  }

  /** Opens the Queued / Sent / Delivered / Read / Failed steps of one message. A customer who was never sent anything has no message yet, so no history. */
  openHistory(row: DeliveryTrackingRow, event?: Event): void {
    event?.stopPropagation(); // do not also expand the row
    this.dialog.open(PlatformDeliveryHistoryDialogComponent, { width: '560px', data: { row, platform: this.isPlatform } });
  }

  /** Asks first, then removes one message record from Delivery Tracking and refreshes the list and summary boxes. */
  deleteRecord(row: DeliveryTrackingRow, event?: Event): void {
    event?.stopPropagation(); // do not also expand the row
    const data: ConfirmDialogData = {
      title: 'Delete this record?',
      message: `The message to ${row.customerName} (${row.maskedPhone}) and its delivery history will be removed from Delivery Tracking. This cannot be undone.`,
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
        this.tracking.delete(row.id, this.isPlatform).subscribe(() => {
          this.notify.success('Record deleted.');
          if (this.expanded?.id === row.id) {
            this.expanded = null;
          }
          this.reload$.next();
        });
      });
  }

  hasHistory(row: DeliveryTrackingRow): boolean {
    return row.status !== 'NotSent';
  }

  chip(row: DeliveryTrackingRow): StatusChip {
    switch (row.status) {
      case 'Read':
        return { label: 'Read', cls: 'read' };
      case 'Delivered':
        return { label: 'Delivered', cls: 'delivered' };
      case 'Sent':
        return { label: 'Sent', cls: 'sent' };
      case 'Queued':
        return { label: 'Waiting', cls: 'queued' };
      case 'Failed':
        return { label: 'Failed', cls: 'failed' };
      default:
        return { label: 'Not sent', cls: 'notsent' };
    }
  }

  private loadCampaigns(): void {
    this.campaignsFor$.next(this.tenantId);
  }

  private buildQuery(): DeliveryTrackingQuery {
    const from = this.rangeDays > 0 ? new Date(Date.now() - this.rangeDays * 86_400_000).toISOString() : undefined;
    return {
      tenantId: this.tenantId || undefined,
      campaignId: this.isPlatform ? undefined : this.campaignId || undefined,
      source: this.view === 'campaign' ? undefined : this.view,
      status: this.status || undefined,
      from,
      search: this.searchControl.value || undefined,
      page: this.pageIndex,
      pageSize: this.pageSize,
      sortBy: this.sortBy,
      sortDir: this.sortDir,
    };
  }
}
