import { PlatformDeliveryTrackingComponent } from './platform-delivery-tracking.component';
import { DeliveryTrackingRow } from '../../../core/models/platform-delivery-tracking.model';

describe('PlatformDeliveryTrackingComponent', () => {
  const component = new PlatformDeliveryTrackingComponent(null as never, null as never);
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
});
