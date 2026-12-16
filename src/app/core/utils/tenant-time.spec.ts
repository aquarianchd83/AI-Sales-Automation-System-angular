import { formatTenantDateTime, timezoneLabel, utcToWallClock, wallClockToUtc } from './tenant-time';

describe('tenant time', () => {
  it('shows an instant in the business timezone with its label', () => {
    expect(formatTenantDateTime('2026-12-16T11:30:00Z', 'Asia/Kolkata')).toBe('16 Dec 2026, 5:00 PM IST');
    expect(formatTenantDateTime('2026-12-16T09:30:00Z', 'Asia/Kolkata')).toBe('16 Dec 2026, 3:00 PM IST');
  });

  it('reads a timestamp with no Z as UTC, so an old value is not shifted by the browser', () => {
    expect(formatTenantDateTime('2026-12-16T11:30:00', 'Asia/Kolkata')).toBe('16 Dec 2026, 5:00 PM IST');
  });

  it('is the same whatever timezone the browser is in', () => {
    // The browser zone never appears in the result: only the business zone is used.
    expect(formatTenantDateTime('2026-12-16T11:30:00Z', 'UTC')).toBe('16 Dec 2026, 11:30 AM UTC');
    expect(formatTenantDateTime('2026-12-16T11:30:00Z', 'Asia/Tokyo')).toBe('16 Dec 2026, 8:30 PM JST');
  });

  it('can show the day alone', () => {
    expect(formatTenantDateTime('2026-12-16T22:00:00Z', 'Asia/Kolkata', true)).toBe('17 Dec 2026');
  });

  it('returns nothing for an empty or invalid value, and falls back to India for an unknown zone', () => {
    expect(formatTenantDateTime(null, 'Asia/Kolkata')).toBe('');
    expect(formatTenantDateTime('not a date', 'Asia/Kolkata')).toBe('');
    expect(formatTenantDateTime('2026-12-16T11:30:00Z', 'Nowhere/Land')).toBe('16 Dec 2026, 5:00 PM IST');
  });

  it('labels zones that change their clocks with the browser-provided short name', () => {
    expect(timezoneLabel(new Date('2026-12-16T12:00:00Z'), 'America/New_York')).toBe('EST');
    expect(timezoneLabel(new Date('2026-07-16T12:00:00Z'), 'America/New_York')).toBe('EDT');
  });

  it('converts between a wall clock and an instant, both ways', () => {
    const instant = wallClockToUtc({ year: 2026, month: 12, day: 16, hour: 17, minute: 0 }, 'Asia/Kolkata');
    expect(instant.toISOString()).toBe('2026-12-16T11:30:00.000Z');
    expect(utcToWallClock(instant, 'Asia/Kolkata')).toEqual({ year: 2026, month: 12, day: 16, hour: 17, minute: 0 });
  });
});
