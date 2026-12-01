import { of, throwError } from 'rxjs';

import { PlatformDeliveryHistoryDialogComponent } from './platform-delivery-history-dialog.component';
import { DeliveryTrackingRow } from '../../../core/models/platform-delivery-tracking.model';

describe('PlatformDeliveryHistoryDialogComponent', () => {
  const data = { row: { id: 'm1' } as DeliveryTrackingRow, platform: true };

  it('loads the history of the message it was opened for', () => {
    const history = { status: 'Read', events: [{ step: 'Queued', atUtc: '2026-11-30T16:00:00', note: null, isFailure: false }] };
    const tracking = jasmine.createSpyObj('PlatformDeliveryTrackingService', ['history']);
    tracking.history.and.returnValue(of(history));
    const c = new PlatformDeliveryHistoryDialogComponent(data as never, tracking);
    c.ngOnInit();
    expect(tracking.history).toHaveBeenCalledWith('m1', true);
    expect(c.history).toEqual(history as never);
    expect(c.loading).toBeFalse();
  });

  it('shows an error when it cannot be loaded', () => {
    const tracking = jasmine.createSpyObj('PlatformDeliveryTrackingService', ['history']);
    tracking.history.and.returnValue(throwError(() => new Error('x')));
    const c = new PlatformDeliveryHistoryDialogComponent(data as never, tracking);
    c.ngOnInit();
    expect(c.error).toBeTrue();
    expect(c.loading).toBeFalse();
  });
});
