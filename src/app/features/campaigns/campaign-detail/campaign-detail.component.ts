import { DatePipe } from '@angular/common';
import { ActivatedRoute, Router } from '@angular/router';
import { Component, OnDestroy, OnInit, ViewChild } from '@angular/core';
import { FormControl } from '@angular/forms';
import { MatDialog } from '@angular/material/dialog';
import { MatPaginator, PageEvent } from '@angular/material/paginator';
import { Observable, Subject, of } from 'rxjs';
import { catchError, debounceTime, distinctUntilChanged, finalize, switchMap, takeUntil } from 'rxjs/operators';

import {
  CAMPAIGN_CUSTOMER_STATUS_DESCRIPTIONS,
  CAMPAIGN_CUSTOMER_STATUS_ORDER,
  Campaign,
  CampaignAudienceMember,
  CampaignProgress,
  CampaignStartInfo,
  StartNotice,
  describeStartInfo,
  CampaignStep,
  campaignCustomerStatusChipClass,
  campaignCustomerStatusDescription,
  campaignEndDate,
  campaignStatusChipClass,
  canDeleteCampaign,
  canEditCampaign,
  canForceNextStep,
  canEditSteps,
  canPauseCampaign,
  canResumeCampaign,
  canSetAudience,
  canStartCampaign,
  canStopCampaign,
  formatStepTypeName,
  isAwaitingNextStep,
  describeForceResult,
  isLastStep,
  nextStepNumber,
} from '../../../core/models/campaign.model';
import { CampaignAudienceDialogComponent } from '../campaign-audience-dialog/campaign-audience-dialog.component';
import { CampaignFormDialogComponent } from '../campaign-form-dialog/campaign-form-dialog.component';
import { CampaignService } from '../../../core/services/campaign.service';
import { CampaignStepDialogComponent, CampaignStepDialogData } from '../campaign-step-dialog/campaign-step-dialog.component';
import { CampaignCustomerJourneyDialogComponent } from '../campaign-customer-journey-dialog/campaign-customer-journey-dialog.component';
import { ConfirmDialogComponent, ConfirmDialogData } from '../../../shared/components/confirm-dialog/confirm-dialog.component';
import { DEFAULT_PAGE_SIZE, PAGE_SIZE_OPTIONS, PagedQuery, PagedResult, emptyPage } from '../../../core/models/paged-result.model';
import { optInStatusChipClass, optInStatusLabel } from '../../../core/models/customer.model';
import { CAMPAIGN_JOB_TYPES } from '../../../core/models/tenant-job.model';
import { NotificationHubService } from '../../../core/services/notification-hub.service';
import { UserPreferencesService } from '../../../core/services/user-preferences.service';
import { ZonedDatePipe } from '../../../shared/pipes/zoned-date.pipe';
import { NotificationService } from '../../../core/services/notification.service';

/** Which audience layout the page shows. */
export type CampaignDetailView = 'classic' | 'pipeline';

/** The "Campaign completion" job closes finished campaigns twice a day, at 06:00 and 18:00 UTC (TenantJobCatalog in the API). */
const COMPLETION_CHECK_HOURS_UTC = [6, 18];

/** The next time the completion check runs after `now`. */
export function nextCompletionCheck(now: Date): Date {
  for (let dayOffset = 0; dayOffset <= 1; dayOffset++) {
    for (const hour of COMPLETION_CHECK_HOURS_UTC) {
      const candidate = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + dayOffset, hour));
      if (candidate.getTime() > now.getTime()) {
        return candidate;
      }
    }
  }
  return now;
}

/** Busy key for the whole-campaign "send next step now" call. */
const ALL_FORCING = '*';

@Component({
  selector: 'app-campaign-detail',
  templateUrl: './campaign-detail.component.html',
  styleUrls: ['./campaign-detail.component.scss'],
})
export class CampaignDetailComponent implements OnInit, OnDestroy {
  @ViewChild(MatPaginator) audiencePaginator?: MatPaginator;

  readonly customerStatusOrder = CAMPAIGN_CUSTOMER_STATUS_ORDER;
  readonly customerStatusDescription = CAMPAIGN_CUSTOMER_STATUS_DESCRIPTIONS;
  readonly customerStatusClass = campaignCustomerStatusChipClass;
  readonly optInChip = optInStatusChipClass;
  readonly optInText = optInStatusLabel;
  readonly customerStatusDescriptionFor = campaignCustomerStatusDescription;
  readonly statusClass = campaignStatusChipClass;
  readonly audiencePageSizeOptions = PAGE_SIZE_OPTIONS;
  readonly audienceSearchControl = new FormControl<string>('', { nonNullable: true });

  /** When the automatic completion check next runs, shown under the expected end. */
  readonly nextCompletionCheck = nextCompletionCheck(new Date());

  /** Pipeline is the default; `?view=classic` opens the classic audience list directly. */
  view: CampaignDetailView = 'pipeline';
  campaign: Campaign | null = null;
  progress: CampaignProgress | null = null;
  loading = true;
  loadingProgress = false;
  actionInFlight = false;
  /** Bumped whenever progress reloads, so the step-delivery card refetches with it. */
  deliveryRefresh = 0;

  audiencePage: PagedResult<CampaignAudienceMember> = emptyPage<CampaignAudienceMember>();
  loadingAudience = true;

  private audienceQuery: PagedQuery = { page: 1, pageSize: DEFAULT_PAGE_SIZE };
  /** Customer ids (or ALL_FORCING) with a force-next-step call in flight, so one slow send only disables its own button. */
  readonly forcingIds = new Set<string>();
  private readonly reloadAudience$ = new Subject<void>();
  private readonly destroy$ = new Subject<void>();

  constructor(
    private readonly route: ActivatedRoute,
    private readonly router: Router,
    private readonly campaigns: CampaignService,
    private readonly dialog: MatDialog,
    private readonly notify: NotificationService,
    private readonly notificationHub: NotificationHubService,
    private readonly preferences: UserPreferencesService
  ) {}

  /** How a Scheduled campaign gets started (scheduler on/off, how often it checks); null when not Scheduled. */
  startInfo: CampaignStartInfo | null = null;
  startNowInFlight = false;

  get startNotice(): StartNotice | null {
    const scheduled = this.campaign?.scheduledStartAt;
    return describeStartInfo(this.startInfo, this.scheduledText(scheduled), (utc) => this.nextCheckText(utc));
  }

  get nextCheckLabel(): string {
    return this.startInfo?.nextCheckUtc ? this.nextCheckText(this.startInfo.nextCheckUtc) : '';
  }

  private scheduledText(value: string | null | undefined): string {
    // scheduledStartAt is the tenant's own wall-clock time and is shown as written.
    return value ? (new DatePipe('en-US').transform(value, "EEEE, d MMMM y 'at' h:mm a") ?? '') : 'its start time';
  }

  private nextCheckText(utc: string): string {
    return new ZonedDatePipe(this.preferences).transform(utc, 'medium');
  }

  private loadStartInfo(): void {
    const c = this.campaign;
    if (!c || c.status !== 'Scheduled') {
      this.startInfo = null;
      return;
    }
    this.campaigns
      .getStartInfo(c.id)
      .pipe(catchError(() => of(null)))
      .subscribe((info) => (this.startInfo = info));
  }

  startNow(): void {
    if (!this.campaign) {
      return;
    }
    this.startNowInFlight = true;
    this.campaigns
      .startNow(this.campaign.id)
      .pipe(finalize(() => (this.startNowInFlight = false)))
      .subscribe((campaign) => {
        this.campaign = campaign;
        this.startInfo = null;
        this.notify.success('Campaign started. The first messages are going out now.');
        this.refreshProgress();
      });
  }

  ngOnInit(): void {
    this.view = this.route.snapshot.queryParamMap.get('view') === 'classic' ? 'classic' : 'pipeline';

    // A campaign job just ran: this campaign's status, audience and progress (and, through progress, the
    // step delivery card) may have moved, so refetch in place instead of making the user reload.
    this.notificationHub
      .jobFinished(CAMPAIGN_JOB_TYPES)
      .pipe(takeUntil(this.destroy$))
      .subscribe(() => {
        if (this.campaign) {
          this.reload();
          this.refreshProgress();
          this.reloadAudience$.next();
        }
      });

    this.route.paramMap
      .pipe(
        switchMap((params) => {
          this.loading = true;
          return this.campaigns
            .getById(params.get('id') ?? '')
            .pipe(finalize(() => (this.loading = false)));
        }),
        takeUntil(this.destroy$)
      )
      .subscribe({
        next: (campaign) => {
          this.campaign = campaign;
          this.loadStartInfo();
          this.loadProgress(campaign.id);
          this.reloadAudience$.next();
        },
        error: () => (this.campaign = null),
      });

    this.audienceSearchControl.valueChanges
      .pipe(debounceTime(300), distinctUntilChanged(), takeUntil(this.destroy$))
      .subscribe((search) => {
        this.audienceQuery = { ...this.audienceQuery, page: 1, search: search || undefined };
        this.audiencePaginator?.firstPage();
        this.reloadAudience$.next();
      });

    this.reloadAudience$
      .pipe(
        switchMap(() => {
          if (!this.campaign) {
            return of(emptyPage<CampaignAudienceMember>(this.audienceQuery.pageSize));
          }
          this.loadingAudience = true;
          return this.campaigns.getAudience(this.campaign.id, this.audienceQuery).pipe(
            catchError(() => of(emptyPage<CampaignAudienceMember>(this.audienceQuery.pageSize))),
            finalize(() => (this.loadingAudience = false))
          );
        }),
        takeUntil(this.destroy$)
      )
      .subscribe((page) => (this.audiencePage = page));
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }

  setView(view: CampaignDetailView): void {
    this.view = view;
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams: { view: view === 'classic' ? 'classic' : null },
      queryParamsHandling: 'merge',
      replaceUrl: true,
    });
  }

  onAudiencePage(event: PageEvent): void {
    this.audienceQuery = { ...this.audienceQuery, page: event.pageIndex + 1, pageSize: event.pageSize };
    this.reloadAudience$.next();
  }

  /** One audience member's journey through this campaign: consent, campaign status and every message, step by step. */
  showCustomerHistory(member: CampaignAudienceMember): void {
    if (!this.campaign) {
      return;
    }
    this.dialog.open(CampaignCustomerJourneyDialogComponent, {
      data: { campaignId: this.campaign.id, customerId: member.customerId, displayName: this.audienceDisplayName(member) },
      width: '640px',
    });
  }

  audienceDisplayName(member: CampaignAudienceMember): string {
    const name = [member.firstName, member.lastName].filter(Boolean).join(' ').trim();
    return name || member.phoneNumberE164;
  }

  // ---- lifecycle guards, bound to the current campaign ----------------------------------

  get canEdit(): boolean {
    return !!this.campaign && canEditCampaign(this.campaign.status);
  }
  get canDelete(): boolean {
    return !!this.campaign && canDeleteCampaign(this.campaign.status);
  }
  get canEditStepsNow(): boolean {
    return !!this.campaign && canEditSteps(this.campaign.status);
  }
  get canSetAudienceNow(): boolean {
    return !!this.campaign && canSetAudience(this.campaign.status);
  }
  get canStart(): boolean {
    return !!this.campaign && canStartCampaign(this.campaign.status);
  }
  get canResume(): boolean {
    return !!this.campaign && canResumeCampaign(this.campaign.status);
  }
  get canPause(): boolean {
    return !!this.campaign && canPauseCampaign(this.campaign.status);
  }
  get canStop(): boolean {
    return !!this.campaign && canStopCampaign(this.campaign.status);
  }

  /** See campaignEndDate — null (renders as "—") until there's a start date to project from. */
  get endDate(): ReturnType<typeof campaignEndDate> {
    return this.campaign ? campaignEndDate(this.campaign) : null;
  }

  /** Steps in send order — the API already returns them sorted, this just guards against
   * relying on that implicitly if it ever doesn't. */
  get stepsInOrder(): CampaignStep[] {
    return [...(this.campaign?.steps ?? [])].sort((a, b) => a.stepNumber - b.stepNumber);
  }

  /**
   * The label for the one step addable right now — there is no upper bound on follow-ups,
   * so unlike a fixed set of slots this is never unavailable, only ever the next number in
   * sequence (Initial, then FollowUp1, FollowUp2, …). Steps must be attached in order — the
   * API 400s otherwise — so there is never more than one valid choice.
   */
  get nextStepLabel(): string {
    return formatStepTypeName(nextStepNumber(this.campaign?.steps ?? []));
  }

  /** A step can only be removed from the end of the sequence — the API 409s otherwise. */
  canRemoveStep(step: CampaignStep): boolean {
    if (!this.campaign) {
      return false;
    }
    return isLastStep(step.stepNumber, this.campaign.steps.map((s) => s.stepNumber));
  }

  progressCount(status: string): number {
    return this.progress?.byStatus[status] ?? 0;
  }

  // ---- actions ----------------------------------------------------------------------------

  edit(): void {
    if (!this.campaign) {
      return;
    }
    this.dialog
      .open(CampaignFormDialogComponent, {
        data: { mode: 'edit', campaign: this.campaign },
        width: '560px',
        disableClose: true,
      })
      .afterClosed()
      .subscribe((saved) => {
        if (saved) {
          this.reload();
        }
      });
  }

  delete(): void {
    if (!this.campaign) {
      return;
    }
    const data: ConfirmDialogData = {
      title: `Delete "${this.campaign.name}"?`,
      message:
        'This cannot be undone. Deleting a Stopped campaign also permanently deletes its message history.',
      confirmLabel: 'Delete',
      destructive: true,
    };
    this.dialog
      .open(ConfirmDialogComponent, { data, width: '440px' })
      .afterClosed()
      .subscribe((confirmed) => {
        if (confirmed && this.campaign) {
          this.campaigns.delete(this.campaign.id).subscribe(() => {
            this.notify.success('Campaign deleted.');
            void this.router.navigate(['/campaigns']);
          });
        }
      });
  }

  addStep(): void {
    if (!this.campaign || !this.canEditStepsNow) {
      return;
    }
    this.openStepDialog({ campaignId: this.campaign.id, existingSteps: this.campaign.steps });
  }

  editStep(step: CampaignStep): void {
    if (!this.campaign) {
      return;
    }
    this.openStepDialog({ campaignId: this.campaign.id, existingSteps: this.campaign.steps, step });
  }

  removeStep(step: CampaignStep): void {
    if (!this.campaign || !this.canRemoveStep(step)) {
      return;
    }
    const data: ConfirmDialogData = {
      title: `Remove the ${step.stepType} step?`,
      message: 'This cannot be undone.',
      confirmLabel: 'Remove',
      destructive: true,
    };
    this.dialog
      .open(ConfirmDialogComponent, { data, width: '440px' })
      .afterClosed()
      .subscribe((confirmed) => {
        if (!confirmed || !this.campaign) {
          return;
        }
        this.campaigns.removeStep(this.campaign.id, step.stepType).subscribe((campaign) => {
          this.campaign = campaign;
          this.notify.success('Step removed.');
        });
      });
  }

  setAudience(): void {
    if (!this.campaign) {
      return;
    }
    this.dialog
      .open(CampaignAudienceDialogComponent, {
        data: { campaign: this.campaign },
        width: '560px',
        disableClose: true,
      })
      .afterClosed()
      .subscribe((changed) => {
        if (changed) {
          this.reload();
          this.reloadAudience$.next();
          // The pipeline view has no audience list, so refresh progress/delivery for it to show the new members.
          this.refreshProgress();
        }
      });
  }

  start(): void {
    if (!this.campaign) {
      return;
    }
    // Starting never fails on consent - the send job just holds those customers back - so say so up front instead of
    // leaving a campaign that looks started but sends nothing. If the check itself fails, start as before.
    this.campaigns
      .getConsentCheck(this.campaign.id)
      .pipe(catchError(() => of(null)))
      .subscribe((check) => {
        if (!check || check.blocked === 0) {
          this.doStart();
          return;
        }
        const names = check.blockedRecipients
          .slice(0, 5)
          .map((r) => [r.firstName, r.lastName].filter(Boolean).join(' ').trim() || r.phoneNumberE164)
          .join(', ');
        const more = check.blocked > 5 ? ` and ${check.blocked - 5} more` : '';
        const data: ConfirmDialogData = {
          title: 'Some customers will not get the first message',
          message:
            `${check.blocked} of ${check.recipients} customers will not get the first message: their consent does not ` +
            `cover this message${check.templateCategory === 'Marketing' ? ' (it is promotional and they agreed to service messages only)' : ''}. ` +
            `${names}${more}. You can start now; each of them gets the message by itself once you update their consent ` +
            'on the customer page (Update consent).',
          confirmLabel: 'Start anyway',
        };
        this.dialog
          .open(ConfirmDialogComponent, { data, width: '520px' })
          .afterClosed()
          .subscribe((confirmed) => {
            if (confirmed) {
              this.doStart();
            }
          });
      });
  }

  private doStart(): void {
    this.runAction(() => this.campaigns.start(this.campaign!.id), 'Campaign started.');
  }

  resume(): void {
    this.runAction(() => this.campaigns.resume(this.campaign!.id), 'Campaign resumed.');
  }

  pause(): void {
    this.runAction(() => this.campaigns.pause(this.campaign!.id), 'Campaign paused.');
  }

  stop(): void {
    const data: ConfirmDialogData = {
      title: 'Stop this campaign?',
      message:
        'Every customer currently awaiting a follow-up is marked complete for this campaign. The campaign itself can be resumed afterwards, but those customers will not pick back up automatically.',
      confirmLabel: 'Stop',
      destructive: true,
    };
    this.dialog
      .open(ConfirmDialogComponent, { data, width: '460px' })
      .afterClosed()
      .subscribe((confirmed) => {
        if (confirmed) {
          this.runAction(() => this.campaigns.stop(this.campaign!.id), 'Campaign stopped.');
        }
      });
  }

  refreshProgress(): void {
    if (this.campaign) {
      this.loadProgress(this.campaign.id);
    }
  }

  get canForceNext(): boolean {
    return !!this.campaign && canForceNextStep(this.campaign.status);
  }

  canForceMember(member: CampaignAudienceMember): boolean {
    return this.canForceNext && isAwaitingNextStep(member.status);
  }

  get isForcingAll(): boolean {
    return this.forcingIds.has(ALL_FORCING);
  }

  isForcing(customerId: string): boolean {
    return this.forcingIds.has(customerId);
  }

  /** Sends one customer their next step now, without waiting for its delay. */
  forceNextStepFor(member: CampaignAudienceMember): void {
    this.runForce([member.customerId], member.customerId);
  }

  /** Sends everyone still Pending or awaiting a follow-up their next step now. Asks first: it spends quota
   * on every eligible customer at once. */
  forceNextStepForAll(): void {
    if (!this.campaign) {
      return;
    }
    const data: ConfirmDialogData = {
      title: 'Send the next step to everyone now?',
      message:
        'Every customer who is still Pending or waiting on a follow-up gets their next message right away, ' +
        'without waiting for its delay. Each message uses your prepaid quota.',
      confirmLabel: 'Send now',
    };
    this.dialog
      .open(ConfirmDialogComponent, { data, width: '460px' })
      .afterClosed()
      .subscribe((confirmed) => {
        if (confirmed) {
          this.runForce(undefined, ALL_FORCING);
        }
      });
  }

  private runForce(customerIds: string[] | undefined, busyKey: string): void {
    if (!this.campaign) {
      return;
    }
    this.forcingIds.add(busyKey);
    this.campaigns
      .forceNextStep(this.campaign.id, customerIds)
      .pipe(finalize(() => this.forcingIds.delete(busyKey)))
      .subscribe({
        next: (result) => {
          const outcome = describeForceResult(result);
          this.notify[outcome.kind](outcome.message);
          // Sending a step moves progress, delivery and the audience rows, but not the campaign record itself,
          // so it is not refetched here.
          this.refreshProgress();
          this.reloadAudience$.next();
        },
        error: () => {
          // ErrorInterceptor toasts it.
        },
      });
  }

  private runAction(call: () => Observable<Campaign>, successMessage: string): void {
    this.actionInFlight = true;
    call()
      .pipe(finalize(() => (this.actionInFlight = false)))
      .subscribe({
        next: (campaign) => {
          this.campaign = campaign;
          this.loadStartInfo();
          this.notify.success(successMessage);
          this.refreshProgress();
          if (campaign.status === 'Scheduled' && successMessage === 'Campaign started.') {
            this.showScheduledNotice(campaign);
          }
        },
        error: () => {
          // ErrorInterceptor toasts the specifics (e.g. which step is missing a template).
        },
      });
  }

  private showScheduledNotice(campaign: Campaign): void {
    // Only when the scheduler is healthy: otherwise the warning on the page already says what is wrong.
    this.campaigns
      .getStartInfo(campaign.id)
      .pipe(catchError(() => of(null)))
      .subscribe((info) => {
        if (info?.status !== 'OnTime') {
          return;
        }
        const minutes = info.checkEveryMinutes ?? 5;
        const data: ConfirmDialogData = {
          title: 'Campaign scheduled',
          message:
            `"${campaign.name}" will start on ${this.scheduledText(campaign.scheduledStartAt)}. Our automatic scheduler checks for ` +
            `due campaigns ${minutes > 1 ? `every ${minutes} minutes` : 'every minute'}, so the first messages may go out up to ${minutes} ` +
            `${minutes > 1 ? 'minutes' : 'minute'} after that time. You do not need to keep this page open.`,
          confirmLabel: 'Got it',
          hideCancel: true,
        };
        this.dialog.open(ConfirmDialogComponent, { data, width: '520px' });
      });
  }

  private openStepDialog(data: CampaignStepDialogData): void {
    this.dialog
      .open(CampaignStepDialogComponent, { data, width: '680px', disableClose: true })
      .afterClosed()
      .subscribe((campaign) => {
        if (campaign) {
          this.campaign = campaign;
        }
      });
  }

  private reload(): void {
    if (!this.campaign) {
      return;
    }
    this.loading = true;
    this.campaigns
      .getById(this.campaign.id)
      .pipe(finalize(() => (this.loading = false)))
      .subscribe((campaign) => {
        this.campaign = campaign;
        this.loadStartInfo();
      });
  }

  private loadProgress(campaignId: string): void {
    this.loadingProgress = true;
    this.campaigns
      .getProgress(campaignId)
      .pipe(finalize(() => (this.loadingProgress = false)))
      .subscribe({
        next: (progress) => {
          this.progress = progress;
          // Whatever moved progress (a run, a status change, the refresh button) moved delivery too.
          this.deliveryRefresh++;
        },
        error: () => (this.progress = null),
      });
  }
}
