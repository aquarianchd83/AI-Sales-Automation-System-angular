import { Injectable } from '@angular/core';
import { MatDialog } from '@angular/material/dialog';
import { Router } from '@angular/router';
import { Observable, of } from 'rxjs';
import { map, switchMap } from 'rxjs/operators';

import { CAMPAIGN_START_JOB_TYPE, Campaign } from '../../../core/models/campaign.model';
import { CAMPAIGN_JOB_TYPES } from '../../../core/models/tenant-job.model';
import { CampaignService } from '../../../core/services/campaign.service';
import { NotificationService } from '../../../core/services/notification.service';
import { TenantJobService } from '../../../core/services/tenant-job.service';
import { ConfirmDialogComponent, ConfirmDialogData } from '../../../shared/components/confirm-dialog/confirm-dialog.component';
import { TenantJobsDialogComponent, TenantJobsDialogData } from '../../../shared/components/tenant-jobs-dialog/tenant-jobs-dialog.component';
import { CampaignFormDialogComponent } from '../campaign-form-dialog/campaign-form-dialog.component';

/**
 * What the buttons next to a "not ready" reason do. Each returns whether something changed, so the screen knows to reload.
 * One place for the grid, the campaign page and the after-create dialog, so the same reason always offers the same fix.
 */
@Injectable({ providedIn: 'root' })
export class CampaignReadinessActions {
  constructor(
    private readonly campaigns: CampaignService,
    private readonly jobs: TenantJobService,
    private readonly dialog: MatDialog,
    private readonly router: Router,
    private readonly notify: NotificationService
  ) {}

  run(campaign: Campaign, code: string): Observable<boolean> {
    switch (code) {
      case 'TurnJobOn':
        return this.turnJobOn();
      case 'ChangeJobSchedule':
        return this.openJobs();
      case 'ChangeSchedule':
        return this.changeSchedule(campaign);
      case 'StartNow':
        return this.startNow(campaign);
      case 'KeepManual':
        return this.keepForManualStart(campaign);
      case 'OpenMessage':
      case 'AddCustomers':
        void this.router.navigate(['/campaigns', campaign.id]);
        return of(false);
      case 'AddCredits':
      case 'ReviewPlan':
        void this.router.navigate(['/billing']);
        return of(false);
      default:
        return of(false);
    }
  }

  /** Switches the campaign job on, keeping the schedule it already has. */
  turnJobOn(): Observable<boolean> {
    return this.jobs.getJobs().pipe(
      switchMap((all) => {
        const job = all.jobs.find((j) => j.jobType === CAMPAIGN_START_JOB_TYPE);
        if (!job) {
          this.notify.error('The campaign job could not be found. Open Jobs on the Campaigns page to switch it on.');
          return of(false);
        }
        return this.jobs
          .updateSchedule(job.jobType, { cronExpression: job.cronExpression, isEnabled: true })
          .pipe(
            map(() => {
              this.notify.success('The campaign job is on. Scheduled campaigns will now start at their time.');
              return true;
            })
          );
      })
    );
  }

  private openJobs(): Observable<boolean> {
    const data: TenantJobsDialogData = {
      title: 'Campaign jobs',
      description: 'The scheduled jobs that send, follow up, retry and close your campaigns.',
      jobTypes: CAMPAIGN_JOB_TYPES,
    };
    return this.dialog
      .open(TenantJobsDialogComponent, { ...TenantJobsDialogComponent.config, data })
      .afterClosed()
      .pipe(map(() => true));
  }

  private changeSchedule(campaign: Campaign): Observable<boolean> {
    return this.dialog
      .open(CampaignFormDialogComponent, { data: { mode: 'edit', campaign }, width: '560px', disableClose: true })
      .afterClosed()
      .pipe(map((saved) => !!saved));
  }

  /** Drops the start time so nothing starts by itself: the campaign goes back to Draft and waits for the person to press Start. */
  private keepForManualStart(campaign: Campaign): Observable<boolean> {
    return this.campaigns
      .update(campaign.id, { name: campaign.name, description: campaign.description, scheduledStartAt: null })
      .pipe(
        map(() => {
          this.notify.success('Kept as pending start. Nothing will be sent until you press Start on the campaign.');
          return true;
        })
      );
  }

  private startNow(campaign: Campaign): Observable<boolean> {
    const data: ConfirmDialogData = {
      title: `Start "${campaign.name}" now?`,
      message:
        `It will begin sending to ${campaign.audienceCount} customer${campaign.audienceCount === 1 ? '' : 's'} straight away, ` +
        'instead of waiting for the start time you chose.',
      confirmLabel: 'Start now',
    };
    return this.dialog
      .open(ConfirmDialogComponent, { data, width: '480px' })
      .afterClosed()
      .pipe(
        switchMap((confirmed) => {
          if (!confirmed) {
            return of(false);
          }
          return this.campaigns.startNow(campaign.id).pipe(
            map(() => {
              this.notify.success('Campaign started.');
              return true;
            })
          );
        })
      );
  }
}
