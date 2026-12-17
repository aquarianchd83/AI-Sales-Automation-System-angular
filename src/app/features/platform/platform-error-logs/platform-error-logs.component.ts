import { Sort } from '@angular/material/sort';
import { Component, OnDestroy, OnInit, ViewChild } from '@angular/core';
import { FormControl } from '@angular/forms';
import { MatAutocompleteSelectedEvent } from '@angular/material/autocomplete';
import { MatPaginator, PageEvent } from '@angular/material/paginator';
import { Observable, Subject, of } from 'rxjs';
import {
  catchError,
  debounceTime,
  distinctUntilChanged,
  filter,
  finalize,
  map,
  startWith,
  switchMap,
  takeUntil,
} from 'rxjs/operators';

import { DEFAULT_PAGE_SIZE, PAGE_SIZE_OPTIONS, PagedResult, emptyPage, withSort } from '../../../core/models/paged-result.model';
import {
  ErrorLogDetail,
  ErrorLogItem,
  ErrorLogQuery,
  ErrorLogSummary,
  PlatformTenantListItem,
} from '../../../core/models/platform.model';
import { NotificationService } from '../../../core/services/notification.service';
import { PlatformErrorLogService } from '../../../core/services/platform-error-log.service';
import { PlatformTenantService } from '../../../core/services/platform-tenant.service';

type TenantOption = Pick<PlatformTenantListItem, 'id' | 'name'>;

/** The "Date range" choices: how many hours back to look (0 = everything still kept). */
export const RANGE_OPTIONS: ReadonlyArray<{ label: string; hours: number }> = [
  { label: 'Last 24 hours', hours: 24 },
  { label: 'Last 7 days', hours: 24 * 7 },
  { label: 'Last 30 days', hours: 24 * 30 },
  { label: 'All time', hours: 0 },
];

@Component({
  selector: 'app-platform-error-logs',
  templateUrl: './platform-error-logs.component.html',
  styleUrls: ['./platform-error-logs.component.scss'],
})
export class PlatformErrorLogsComponent implements OnInit, OnDestroy {
  @ViewChild(MatPaginator) paginator?: MatPaginator;

  readonly displayedColumns = ['select', 'occurredAtUtc', 'errorCode', 'tenant', 'module', 'level', 'message', 'actions'];
  readonly pageSizeOptions = PAGE_SIZE_OPTIONS;
  readonly rangeOptions = RANGE_OPTIONS;
  readonly levels = ['Error', 'Fatal'];

  readonly tenantSearchControl = new FormControl<string | TenantOption>('', { nonNullable: true });
  readonly rangeControl = new FormControl<number>(24, { nonNullable: true });
  readonly levelControl = new FormControl<string>('', { nonNullable: true });
  readonly moduleControl = new FormControl<string>('', { nonNullable: true });
  readonly statusControl = new FormControl<'open' | 'resolved' | 'all'>('open', { nonNullable: true });
  readonly searchControl = new FormControl<string>('', { nonNullable: true });

  /** Typed text searches tenants; a picked option sets the control to the tenant object, which is filtered out here. */
  readonly tenantOptions$: Observable<PlatformTenantListItem[]> = this.tenantSearchControl.valueChanges.pipe(
    startWith(''),
    filter((value): value is string => typeof value === 'string'),
    debounceTime(250),
    distinctUntilChanged(),
    switchMap((search) =>
      this.tenants.getPaged({ search: search.trim() || undefined, pageSize: 10 }).pipe(
        map((page) => page.items),
        catchError(() => of<PlatformTenantListItem[]>([]))
      )
    )
  );

  modules: string[] = [];
  summary: ErrorLogSummary | null = null;
  selectedTenant: TenantOption | null = null;
  page: PagedResult<ErrorLogItem> = emptyPage<ErrorLogItem>();
  loading = true;
  exporting = false;
  resolving = false;

  /** Error IDs of the open errors ticked in the table. */
  readonly selectedCodes = new Set<string>();

  /** The error whose details are open in the side panel. */
  selected: ErrorLogItem | null = null;
  detail: ErrorLogDetail | null = null;
  detailLoading = false;

  private query: ErrorLogQuery = { status: 'open', page: 1, pageSize: DEFAULT_PAGE_SIZE };
  private readonly reload$ = new Subject<void>();
  private readonly detail$ = new Subject<string>();
  private readonly destroy$ = new Subject<void>();

  constructor(
    private readonly errorLogs: PlatformErrorLogService,
    private readonly tenants: PlatformTenantService,
    private readonly notify: NotificationService
  ) {}

  ngOnInit(): void {
    this.query = { ...this.query, from: this.fromIso(this.rangeControl.value) };

    this.reload$
      .pipe(
        startWith(undefined),
        switchMap(() => {
          this.loading = true;
          return this.errorLogs.getPaged(this.query).pipe(
            catchError(() => of(emptyPage<ErrorLogItem>(this.query.pageSize))),
            finalize(() => (this.loading = false))
          );
        }),
        takeUntil(this.destroy$)
      )
      .subscribe((page) => (this.page = page));

    this.detail$
      .pipe(
        switchMap((code) => {
          this.detailLoading = true;
          return this.errorLogs.getByCode(code).pipe(
            catchError(() => of<ErrorLogDetail | null>(null)),
            finalize(() => (this.detailLoading = false))
          );
        }),
        takeUntil(this.destroy$)
      )
      .subscribe((detail) => (this.detail = detail));

    this.errorLogs
      .getModules()
      .pipe(catchError(() => of<string[]>([])), takeUntil(this.destroy$))
      .subscribe((modules) => (this.modules = modules));

    this.errorLogs
      .getSummary()
      .pipe(catchError(() => of(null)), takeUntil(this.destroy$))
      .subscribe((summary) => (this.summary = summary));

    this.rangeControl.valueChanges.pipe(takeUntil(this.destroy$)).subscribe((hours) => this.apply({ from: this.fromIso(hours) }));
    this.statusControl.valueChanges.pipe(takeUntil(this.destroy$)).subscribe((status) => this.apply({ status }));
    this.levelControl.valueChanges.pipe(takeUntil(this.destroy$)).subscribe((level) => this.apply({ level: level || undefined }));
    this.moduleControl.valueChanges.pipe(takeUntil(this.destroy$)).subscribe((module) => this.apply({ module: module || undefined }));
    this.searchControl.valueChanges
      .pipe(debounceTime(300), distinctUntilChanged(), takeUntil(this.destroy$))
      .subscribe((search) => this.apply({ search: search.trim() || undefined }));
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }

  /** "Errors in the last 24 hours" box: look at the last 24 hours; click again to look at all time. */
  toggleLast24Hours(): void {
    this.rangeControl.setValue(this.rangeControl.value === 24 ? 0 : 24);
  }

  /** "Most frequent source" box: show only errors from that source (within the last 24 hours); click again to clear. */
  toggleTopModule(): void {
    const top = this.summary?.topModuleLast24Hours;
    if (!top) {
      return;
    }
    if (this.moduleControl.value === top) {
      this.moduleControl.setValue('');
      return;
    }
    this.rangeControl.setValue(24, { emitEvent: false });
    this.query = { ...this.query, from: this.fromIso(24) };
    this.moduleControl.setValue(top);
  }

  tenantDisplay = (value: string | TenantOption | null): string => (value && typeof value === 'object' ? value.name : '');

  onTenantSelected(event: MatAutocompleteSelectedEvent): void {
    const tenant = event.option.value as TenantOption;
    this.selectedTenant = { id: tenant.id, name: tenant.name };
    this.apply({ tenantId: tenant.id });
  }

  clearTenant(): void {
    this.selectedTenant = null;
    this.tenantSearchControl.setValue('');
    this.apply({ tenantId: undefined });
  }

  onSort(sort: Sort): void {
    this.selectedCodes.clear();
    this.query = withSort(this.query, sort);
    this.reload$.next();
  }

  onPage(event: PageEvent): void {
    this.selectedCodes.clear();
    this.query = { ...this.query, page: event.pageIndex + 1, pageSize: event.pageSize };
    this.reload$.next();
  }

  refresh(): void {
    this.selectedCodes.clear();
    this.reload$.next();
    this.errorLogs
      .getSummary()
      .pipe(catchError(() => of(null)), takeUntil(this.destroy$))
      .subscribe((summary) => (this.summary = summary));
  }

  get openOnPage(): ErrorLogItem[] {
    return this.page.items.filter((e) => !e.resolvedAtUtc);
  }

  get allSelected(): boolean {
    return this.openOnPage.length > 0 && this.openOnPage.every((e) => this.selectedCodes.has(e.errorCode));
  }

  get someSelected(): boolean {
    return this.selectedCodes.size > 0 && !this.allSelected;
  }

  toggle(entry: ErrorLogItem, checked: boolean): void {
    if (checked) {
      this.selectedCodes.add(entry.errorCode);
    } else {
      this.selectedCodes.delete(entry.errorCode);
    }
  }

  toggleAll(checked: boolean): void {
    this.openOnPage.forEach((e) => this.toggle(e, checked));
  }

  resolveSelected(): void {
    this.resolve([...this.selectedCodes]);
  }

  resolve(codes: string[]): void {
    if (!codes.length) {
      return;
    }
    this.resolving = true;
    this.errorLogs
      .resolve(codes)
      .pipe(
        finalize(() => (this.resolving = false)),
        takeUntil(this.destroy$)
      )
      .subscribe({
        next: (result) => {
          this.notify.success(result.resolved === 1 ? 'Marked as resolved.' : `${result.resolved} errors marked as resolved.`);
          if (this.selected && codes.includes(this.selected.errorCode)) {
            this.closeDetail();
          }
          this.refresh();
        },
        error: () => this.notify.error('Could not mark these as resolved. Please try again.'),
      });
  }

  open(row: ErrorLogItem): void {
    this.selected = row;
    this.detail = null;
    this.detail$.next(row.errorCode);
  }

  closeDetail(): void {
    this.selected = null;
    this.detail = null;
  }

  /** The class name without its namespace, e.g. "CampaignSendService". */
  shortModule(module: string | null): string {
    if (!module) {
      return '';
    }
    const parts = module.split('.');
    return parts[parts.length - 1];
  }

  /** Puts the error's full details on the clipboard as plain text, ready to paste to Claude or support. */
  copyReport(): void {
    if (!this.detail) {
      return;
    }
    this.copy(this.detail.reportText, 'Error details copied. Paste them to Claude or support.');
  }

  copyCode(code: string): void {
    this.copy(code, 'Error ID copied.');
  }

  /** Downloads the errors matching the current filters as a text file. */
  exportFile(): void {
    this.exporting = true;
    this.errorLogs
      .exportText(this.query)
      .pipe(
        finalize(() => (this.exporting = false)),
        takeUntil(this.destroy$)
      )
      .subscribe({
        next: (blob) => {
          const url = URL.createObjectURL(blob);
          const link = document.createElement('a');
          link.href = url;
          link.download = `error-logs-${new Date().toISOString().slice(0, 10)}.txt`;
          link.click();
          URL.revokeObjectURL(url);
        },
        error: () => this.notify.error('Could not export the error logs. Please try again.'),
      });
  }

  private apply(change: Partial<ErrorLogQuery>): void {
    this.selectedCodes.clear();
    this.query = { ...this.query, ...change, page: 1 };
    this.paginator?.firstPage();
    this.reload$.next();
  }

  private fromIso(hours: number): string | undefined {
    return hours > 0 ? new Date(Date.now() - hours * 3600 * 1000).toISOString() : undefined;
  }

  private copy(text: string, doneMessage: string): void {
    if (navigator.clipboard?.writeText) {
      navigator.clipboard.writeText(text).then(
        () => this.notify.success(doneMessage),
        () => this.notify.error('Could not copy. Select the text and copy it by hand.')
      );
    } else {
      this.notify.error('Could not copy. Select the text and copy it by hand.');
    }
  }
}
