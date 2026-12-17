import { Component, Inject } from '@angular/core';
import { FormBuilder, Validators } from '@angular/forms';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { finalize } from 'rxjs/operators';

import { Campaign } from '../../../core/models/campaign.model';
import { CampaignService } from '../../../core/services/campaign.service';
import { NotificationService } from '../../../core/services/notification.service';

export interface CampaignCloneDialogData {
  campaign: Campaign;
}

/** Longest campaign name the API accepts. */
const NAME_MAX_LENGTH = 200;

/** Name the copy "X (copy)" by default, then clone. Closes with the new campaign, or undefined if cancelled. */
@Component({
  selector: 'app-campaign-clone-dialog',
  templateUrl: './campaign-clone-dialog.component.html',
})
export class CampaignCloneDialogComponent {
  readonly maxLength = NAME_MAX_LENGTH;

  readonly form = this.fb.nonNullable.group({
    name: [this.defaultName(), [Validators.required, Validators.maxLength(NAME_MAX_LENGTH)]],
  });

  saving = false;

  constructor(
    @Inject(MAT_DIALOG_DATA) public readonly data: CampaignCloneDialogData,
    private readonly fb: FormBuilder,
    private readonly campaigns: CampaignService,
    private readonly notify: NotificationService,
    private readonly dialogRef: MatDialogRef<CampaignCloneDialogComponent, Campaign | undefined>
  ) {}

  private defaultName(): string {
    const suffix = ' (copy)';
    const name = this.data?.campaign?.name ?? '';
    return (name.length + suffix.length > NAME_MAX_LENGTH ? name.slice(0, NAME_MAX_LENGTH - suffix.length) : name) + suffix;
  }

  clone(): void {
    const name = this.form.controls.name.value.trim();
    if (!name || this.form.invalid || this.saving) {
      this.form.markAllAsTouched();
      return;
    }

    this.saving = true;
    this.campaigns
      .clone(this.data.campaign.id, name)
      .pipe(finalize(() => (this.saving = false)))
      .subscribe({
        next: (campaign) => {
          this.notify.success('Campaign cloned. Check it and press Start when you are ready.');
          this.dialogRef.close(campaign);
        },
        error: () => {
          /* ErrorInterceptor shows the reason (for example the plan's campaign limit); keep the dialog open */
        },
      });
  }

  cancel(): void {
    this.dialogRef.close(undefined);
  }
}
