import { Component, Inject } from '@angular/core';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { finalize } from 'rxjs/operators';

import { Campaign, CampaignReadinessIssue } from '../../../core/models/campaign.model';
import { CampaignReadinessActions } from '../campaign-readiness/campaign-readiness-actions.service';

export interface CampaignCreatedDialogData {
  campaign: Campaign;
  /** The campaign's start time, already formatted in the business's timezone ("16 Dec 2026, 5:00 PM IST"). */
  startLabel: string;
  /** The business's timezone id, for the footnote. */
  timezone: string;
}

/**
 * Shown right after a scheduled campaign is created while something will stop it starting by itself (usually the background job
 * being off), so the person finds out now rather than when 5 PM passes with nothing sent.
 */
@Component({
  selector: 'app-campaign-created-dialog',
  templateUrl: './campaign-created-dialog.component.html',
  styleUrls: ['./campaign-created-dialog.component.scss'],
})
export class CampaignCreatedDialogComponent {
  busy = false;

  constructor(
    @Inject(MAT_DIALOG_DATA) public readonly data: CampaignCreatedDialogData,
    private readonly dialogRef: MatDialogRef<CampaignCreatedDialogComponent, boolean>,
    private readonly actions: CampaignReadinessActions
  ) {}

  get issues(): CampaignReadinessIssue[] {
    return this.data.campaign.readiness?.issues ?? [];
  }

  /** The job is the reason it will not start by itself: then the three ways out are offered side by side. */
  get jobProblem(): boolean {
    return this.issues.some((i) => i.code === 'JobOff' || i.code === 'JobRunsTooLate');
  }

  get jobIsOff(): boolean {
    return this.issues.some((i) => i.code === 'JobOff');
  }

  get otherIssues(): CampaignReadinessIssue[] {
    return this.issues.filter((i) => i.code !== 'JobOff' && i.code !== 'JobRunsTooLate');
  }

  run(code: string): void {
    if (this.busy) {
      return;
    }
    this.busy = true;
    this.actions
      .run(this.data.campaign, code)
      .pipe(finalize(() => (this.busy = false)))
      .subscribe({
        next: (changed) => {
          // Fixed (or kept for manual start): done. Pressing "Change schedule" and cancelling leaves this open.
          if (changed) {
            this.dialogRef.close(true);
          }
        },
        error: () => {
          // The error interceptor shows why.
        },
      });
  }

  close(): void {
    this.dialogRef.close(false);
  }
}
