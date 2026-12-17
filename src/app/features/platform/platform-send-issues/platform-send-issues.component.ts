import { Sort } from '@angular/material/sort';
import { Component, OnDestroy, OnInit, ViewChild } from '@angular/core';
import { FormControl } from '@angular/forms';
import { MatPaginator, PageEvent } from '@angular/material/paginator';
import { Observable, Subject, of } from 'rxjs';
import { catchError, debounceTime, distinctUntilChanged, finalize, map, startWith, switchMap, takeUntil } from 'rxjs/operators';

import { DEFAULT_PAGE_SIZE, PAGE_SIZE_OPTIONS, PagedResult, emptyPage, withSort } from '../../../core/models/paged-result.model';
import { PlatformTenantListItem } from '../../../core/models/platform.model';
import { NotificationService } from '../../../core/services/notification.service';
import {
  PlatformSendIssueService,
  SendIssue,
  SendIssueQuery,
  SendIssueSummary,
} from '../../../core/services/platform-send-issue.service';
import { PlatformTenantService } from '../../../core/services/platform-tenant.service';

/** The API's issue codes in the words the admin reads. */
export const SEND_ISSUE_LABELS: Readonly<Record<string, string>> = {
  JobSwitchedOff: 'Background job off',
  RetryJobOff: 'Failed, retry off',
  SendFailed: 'Send failed',
  WaitingForRetry: 'Waiting for retry',
  GivenUp: 'Given up',
  OutcomeUnknown: 'Outcome unknown',
  StuckInQueue: 'Stuck in queue',
  ConsentMissing: 'Consent missing',
  TemplateNotReady: 'Template not ready',
  SendLimit: 'Sending limit',
  NoCredits: 'No credits',
};

@Component({
  selector: 'app-platform-send-issues',
  templateUrl: './platform-send-issues.component.html',
  styleUrls: ['./platform-send-issues.component.scss'],
})
export class PlatformSendIssuesComponent implements OnInit, OnDestroy {
  @ViewChild(MatPaginator) paginator?: MatPaginator;

  readonly displayedColumns = ['select', 'lastSeen', 'tenant', 'customer', 'problem', 'fix', 'state', 'actions'];
  readonly pageSizeOptions = PAGE_SIZE_OPTIONS;
  readonly codes = Object.keys(SEND_ISSUE_LABELS);

  readonly tenantControl = new FormControl<string>('', { nonNullable: true });
  readonly codeControl = new FormControl<string>('', { nonNullable: true });
  readonly stateControl = new FormControl<SendIssueQuery['state']>('open', { nonNullable: true });
  readonly searchControl = new FormControl<string>('', { nonNullable: true });

  readonly tenants$: Observable<PlatformTenantListItem[]> = this.tenantService.getPaged({ pageSize: 100 }).pipe(
    map((page) => page.items),
    catchError(() => of<PlatformTenantListItem[]>([]))
  );

  summary: SendIssueSummary | null = null;
  page: PagedResult<SendIssue> = emptyPage<SendIssue>();
  loading = true;
  scanning = false;
  resolving = false;

  /** Ids of the open issues ticked in the table. */
  readonly selectedIds = new Set<string>();

  private query: SendIssueQuery = { state: 'open', page: 1, pageSize: DEFAULT_PAGE_SIZE };
  private readonly reload$ = new Subject<void>();
  private readonly summary$ = new Subject<void>();
  private readonly destroy$ = new Subject<void>();

  constructor(
    private readonly issues: PlatformSendIssueService,
    private readonly tenantService: PlatformTenantService,
    private readonly notify: NotificationService
  ) {}

  ngOnInit(): void {
    this.reload$
      .pipe(
        startWith(undefined),
        switchMap(() => {
          this.loading = true;
          return this.issues.getPaged(this.query).pipe(
            catchError(() => of(emptyPage<SendIssue>(this.query.pageSize))),
            finalize(() => (this.loading = false))
          );
        }),
        takeUntil(this.destroy$)
      )
      .subscribe((page) => (this.page = page));

    this.summary$
      .pipe(
        startWith(undefined),
        switchMap(() => this.issues.getSummary(this.query.tenantId).pipe(catchError(() => of(null)))),
        takeUntil(this.destroy$)
      )
      .subscribe((summary) => (this.summary = summary));

    this.tenantControl.valueChanges.pipe(takeUntil(this.destroy$)).subscribe((tenantId) => {
      this.apply({ tenantId: tenantId || undefined });
      this.summary$.next();
    });
    this.codeControl.valueChanges.pipe(takeUntil(this.destroy$)).subscribe((code) => this.apply({ code: code || undefined }));
    this.stateControl.valueChanges.pipe(takeUntil(this.destroy$)).subscribe((state) => this.apply({ state }));
    this.searchControl.valueChanges
      .pipe(debounceTime(300), distinctUntilChanged(), takeUntil(this.destroy$))
      .subscribe((search) => this.apply({ search: search.trim() || undefined }));
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }

  /** True when the list shows every open issue (no single problem picked). */
  get isOpenIssuesActive(): boolean {
    return this.stateControl.value === 'open' && !this.codeControl.value;
  }

  /** "Open issues" box: back to all open issues. */
  showOpenIssues(): void {
    this.stateControl.setValue('open');
    this.codeControl.setValue('');
  }

  /** A problem box: show only that problem among open issues; click it again to clear. */
  toggleCode(code: string): void {
    if (this.codeControl.value === code) {
      this.codeControl.setValue('');
      return;
    }
    this.stateControl.setValue('open', { emitEvent: false });
    this.query = { ...this.query, state: 'open' };
    this.codeControl.setValue(code);
  }

  get openOnPage(): SendIssue[] {
    return this.page.items.filter((i) => !i.resolvedAtUtc);
  }

  get allSelected(): boolean {
    return this.openOnPage.length > 0 && this.openOnPage.every((i) => this.selectedIds.has(i.id));
  }

  get someSelected(): boolean {
    return this.selectedIds.size > 0 && !this.allSelected;
  }

  toggle(issue: SendIssue, checked: boolean): void {
    if (checked) {
      this.selectedIds.add(issue.id);
    } else {
      this.selectedIds.delete(issue.id);
    }
  }

  toggleAll(checked: boolean): void {
    this.openOnPage.forEach((i) => this.toggle(i, checked));
  }

  resolveOne(issue: SendIssue): void {
    this.resolve([issue.id]);
  }

  resolveSelected(): void {
    this.resolve([...this.selectedIds]);
  }

  private resolve(ids: string[]): void {
    if (!ids.length) {
      return;
    }
    this.resolving = true;
    this.issues
      .resolve(ids)
      .pipe(
        finalize(() => (this.resolving = false)),
        takeUntil(this.destroy$)
      )
      .subscribe({
        next: (result) => {
          this.selectedIds.clear();
          this.notify.success(
            result.resolved === 1
              ? 'Marked as resolved. It will come back only if the problem clears and then happens again.'
              : `${result.resolved} issues marked as resolved. They will come back only if the problem clears and then happens again.`
          );
          this.refresh();
        },
        error: () => this.notify.error('Could not mark these as resolved. Please try again.'),
      });
  }

  label(code: string): string {
    return SEND_ISSUE_LABELS[code] ?? code;
  }

  onSort(sort: Sort): void {
    this.selectedIds.clear();
    this.query = withSort(this.query, sort);
    this.reload$.next();
  }

  onPage(event: PageEvent): void {
    this.selectedIds.clear();
    this.query = { ...this.query, page: event.pageIndex + 1, pageSize: event.pageSize };
    this.reload$.next();
  }

  refresh(): void {
    this.selectedIds.clear();
    this.reload$.next();
    this.summary$.next();
  }

  checkNow(): void {
    this.scanning = true;
    this.issues
      .scan()
      .pipe(
        finalize(() => (this.scanning = false)),
        takeUntil(this.destroy$)
      )
      .subscribe({
        next: (result) => {
          this.notify.success(`Check finished: ${result.reported} problem(s) found, ${result.resolved} cleared.`);
          this.refresh();
        },
        error: () => this.notify.error('Could not run the check. Please try again.'),
      });
  }

  private apply(change: Partial<SendIssueQuery>): void {
    this.selectedIds.clear();
    this.query = { ...this.query, ...change, page: 1 };
    this.paginator?.firstPage();
    this.reload$.next();
  }
}
