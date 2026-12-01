import { Component, Inject, OnInit } from '@angular/core';
import { MAT_DIALOG_DATA } from '@angular/material/dialog';
import { finalize } from 'rxjs/operators';

import { DeliveryHistory, DeliveryTrackingRow } from '../../../core/models/platform-delivery-tracking.model';
import { PlatformDeliveryTrackingService } from '../../../core/services/platform-delivery-tracking.service';

export interface PlatformDeliveryHistoryDialogData {
  row: DeliveryTrackingRow;
  platform: boolean;
}

/** The steps one WhatsApp message went through (Queued, Sent, Delivered, Read or Failed) with the time of each, in the viewer's timezone. */
@Component({
  selector: 'app-platform-delivery-history-dialog',
  templateUrl: './platform-delivery-history-dialog.component.html',
  styleUrls: ['./platform-delivery-history-dialog.component.scss'],
})
export class PlatformDeliveryHistoryDialogComponent implements OnInit {
  history: DeliveryHistory | null = null;
  loading = true;
  error = false;

  constructor(
    @Inject(MAT_DIALOG_DATA) public readonly data: PlatformDeliveryHistoryDialogData,
    private readonly tracking: PlatformDeliveryTrackingService,
  ) {}

  ngOnInit(): void {
    this.tracking
      .history(this.data.row.id, this.data.platform)
      .pipe(finalize(() => (this.loading = false)))
      .subscribe({
        next: (h) => (this.history = h),
        error: () => (this.error = true),
      });
  }
}
