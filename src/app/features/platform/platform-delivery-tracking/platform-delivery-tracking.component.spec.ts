import { of } from 'rxjs';
import { PlatformDeliveryTrackingComponent } from './platform-delivery-tracking.component';
import { DeliveryTrackingRow } from '../../../core/models/platform-delivery-tracking.model';

describe('PlatformDeliveryTrackingComponent', () => {
  const component = new PlatformDeliveryTrackingComponent(null as never, null as never, null as never, null as never);
  const row = (status: string) => ({ status }) as DeliveryTrackingRow;

  it('labels each status in plain words', () => {
    expect(component.chip(row('Queued')).label).toBe('Waiting');
    expect(component.chip(row('Failed')).cls).toBe('failed');
    expect(component.chip(row('NotSent')).label).toBe('Not sent');
    expect(component.chip(row('Read')).label).toBe('Read');
  });

  it('toggles the expanded row', () => {
    const r = { id: '1' } as DeliveryTrackingRow;
    component.toggle(r);
    expect(component.expanded).toBe(r);
    component.toggle(r);
    expect(component.expanded).toBeNull();
  });

  it('opens the history of a message without expanding the row, but not for customers never sent anything', () => {
    const dialog = jasmine.createSpyObj('MatDialog', ['open']);
    const c = new PlatformDeliveryTrackingComponent(null as never, null as never, dialog, null as never);
    const stop = jasmine.createSpy('stop');
    c.openHistory({ id: 'm1' } as DeliveryTrackingRow, { stopPropagation: stop } as never);
    expect(stop).toHaveBeenCalled();
    expect(dialog.open.calls.mostRecent().args[1]?.data).toEqual({ row: { id: 'm1' } as DeliveryTrackingRow, platform: false });
    expect(c.hasHistory(row('Sent'))).toBeTrue();
    expect(c.hasHistory(row('NotSent'))).toBeFalse();
  });

  it('shows the platform view without the campaign-only choices', () => {
    const c = new PlatformDeliveryTrackingComponent(null as never, null as never, null as never, null as never);
    expect(c.visibleStatusOptions.some((o) => o.value === 'notsent')).toBeTrue();
    c.view = 'platform';
    expect(c.isPlatform).toBeTrue();
    expect(c.visibleStatusOptions.some((o) => o.value === 'notsent')).toBeFalse();
  });

  it('lists only test messages on the Test Message tab and asks the API for them', () => {
    const c = new PlatformDeliveryTrackingComponent(null as never, null as never, null as never, null as never);
    c.view = 'test';
    expect(c.isPlatform).toBeTrue();
    expect(c.visibleStatusOptions.some((o) => o.value === 'notsent')).toBeFalse();
    expect((c as unknown as { buildQuery: () => { source?: string; campaignId?: string } }).buildQuery().source).toBe('test');
    c.view = 'campaign';
    expect((c as unknown as { buildQuery: () => { source?: string } }).buildQuery().source).toBeUndefined();
  });

  it('filters by a summary card and clears when the same card is clicked again or Total is clicked', () => {
    const c = new PlatformDeliveryTrackingComponent(null as never, null as never, null as never, null as never);
    spyOn(c, 'filtersChanged');
    c.showOnly('delivered');
    expect(c.status).toBe('delivered');
    expect(c.isCardActive('delivered')).toBeTrue();
    expect(c.isCardActive('')).toBeFalse();
    c.showOnly('failed');
    expect(c.status).toBe('failed');
    c.showOnly('failed');
    expect(c.status).toBe('');
    expect(c.isCardActive('')).toBeTrue();
    c.showOnly('read');
    c.showOnly('');
    expect(c.status).toBe('');
  });

  it('works out the badge percentage as a whole share of all messages, 0 when there are none', () => {
    const c = new PlatformDeliveryTrackingComponent(null as never, null as never, null as never, null as never);
    expect(c.pct(690, 1240)).toBe(56);
    expect(c.pct(18, 1240)).toBe(1);
    expect(c.pct(5, 0)).toBe(0);
  });

  it('deletes a record only after the user confirms, then reloads', () => {
    const tracking = jasmine.createSpyObj('PlatformDeliveryTrackingService', ['delete']);
    tracking.delete.and.returnValue(of(void 0));
    const notify = jasmine.createSpyObj('NotificationService', ['success']);
    const answers = [false, true];
    const dialog = { open: () => ({ afterClosed: () => of(answers.shift()) }) };
    const c = new PlatformDeliveryTrackingComponent(tracking, null as never, dialog as never, notify);
    const r = { id: 'm1', customerName: 'Rahul', maskedPhone: '+91••4521', status: 'Failed' } as DeliveryTrackingRow;
    c.deleteRecord(r);
    expect(tracking.delete).not.toHaveBeenCalled();
    c.deleteRecord(r);
    expect(tracking.delete).toHaveBeenCalledWith('m1', false);
    expect(notify.success).toHaveBeenCalledWith('Record deleted.');
  });
});
