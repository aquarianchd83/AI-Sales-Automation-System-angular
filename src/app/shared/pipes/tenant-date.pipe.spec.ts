import { TestBed } from '@angular/core/testing';
import { HttpClientTestingModule } from '@angular/common/http/testing';

import { TenantTimezoneService } from '../../core/services/tenant-timezone.service';
import { TenantDatePipe } from './tenant-date.pipe';

describe('TenantDatePipe', () => {
  let pipe: TenantDatePipe;
  let tenantTimezone: TenantTimezoneService;

  beforeEach(() => {
    TestBed.configureTestingModule({ imports: [HttpClientTestingModule] });
    tenantTimezone = TestBed.inject(TenantTimezoneService);
    tenantTimezone.set(null);
    pipe = new TenantDatePipe(tenantTimezone);
  });

  afterEach(() => tenantTimezone.set(null));

  it('shows a UTC instant on the India clock with its label by default', () => {
    expect(pipe.transform('2026-12-16T11:30:00Z')).toBe('16 Dec 2026, 5:00 PM IST');
    expect(pipe.transform('2026-12-16T09:30:00Z')).toBe('16 Dec 2026, 3:00 PM IST');
  });

  it('follows the business timezone once it is known', () => {
    tenantTimezone.set('America/New_York');
    expect(pipe.transform('2026-12-16T22:00:00Z')).toBe('16 Dec 2026, 5:00 PM EST');
  });

  it('can show the day alone and returns nothing for an empty value', () => {
    expect(pipe.transform('2026-12-16T11:30:00Z', 'date')).toBe('16 Dec 2026');
    expect(pipe.transform(null)).toBe('');
  });

  it('short mode drops the label, and the year when it is this year', () => {
    const now = new Date();
    const thisYear = new Date(Date.UTC(now.getUTCFullYear(), 5, 15, 11, 30)).toISOString();
    expect(pipe.transform(thisYear, 'short')).toBe('15 Jun, 5:00 PM');
    expect(pipe.transform('2020-12-16T11:30:00Z', 'short')).toBe('16 Dec 2020, 5:00 PM');
  });
});
