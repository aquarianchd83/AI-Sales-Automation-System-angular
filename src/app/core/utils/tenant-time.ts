import { parseUtc } from './utc-date';

/** The timezone a business uses until it picks its own (matches the API's TimeZoneCatalog.DefaultId). */
export const DEFAULT_TENANT_TIMEZONE = 'Asia/Kolkata';

/** Short names people actually say, for the zones that never change their clocks. Others (US, Europe, ...) fall back to what
 * the browser's own data gives, such as "EST" or "GMT+1". */
const ABBREVIATIONS: Record<string, string> = {
  'Asia/Kolkata': 'IST',
  UTC: 'UTC',
  'Asia/Dubai': 'GST',
  'Asia/Singapore': 'SGT',
  'Asia/Tokyo': 'JST',
  'Asia/Bangkok': 'ICT',
  'Asia/Jakarta': 'WIB',
  'Asia/Hong_Kong': 'HKT',
  'Europe/Moscow': 'MSK',
  'Africa/Johannesburg': 'SAST',
  'Australia/Perth': 'AWST',
  'America/Sao_Paulo': 'BRT',
};

export interface WallClock {
  year: number;
  month: number; // 1-12
  day: number;
  hour: number;
  minute: number;
}

/** The label shown next to a time: "IST", "EST", "GMT+1" ... */
export function timezoneLabel(date: Date, timeZone: string): string {
  const fixed = ABBREVIATIONS[timeZone];
  if (fixed) {
    return fixed;
  }
  try {
    const part = new Intl.DateTimeFormat('en-US', { timeZone, timeZoneName: 'short' })
      .formatToParts(date)
      .find((p) => p.type === 'timeZoneName');
    return part?.value ?? timeZone;
  } catch {
    return timeZone;
  }
}

function wallClockParts(date: Date, timeZone: string): WallClock {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone,
    hourCycle: 'h23',
    year: 'numeric',
    month: 'numeric',
    day: 'numeric',
    hour: 'numeric',
    minute: 'numeric',
  }).formatToParts(date);
  const get = (type: string) => Number(parts.find((p) => p.type === type)?.value ?? 0);
  return { year: get('year'), month: get('month'), day: get('day'), hour: get('hour') % 24, minute: get('minute') };
}

/** What the clock on the wall of `timeZone` shows at this instant. */
export function utcToWallClock(date: Date, timeZone: string): WallClock {
  try {
    return wallClockParts(date, timeZone);
  } catch {
    return wallClockParts(date, DEFAULT_TENANT_TIMEZONE);
  }
}

/** How far `timeZone` is ahead of UTC at this instant, in minutes. */
function offsetMinutes(date: Date, timeZone: string): number {
  const w = utcToWallClock(date, timeZone);
  const asUtc = Date.UTC(w.year, w.month - 1, w.day, w.hour, w.minute);
  const truncated = Math.floor(date.getTime() / 60000) * 60000;
  return Math.round((asUtc - truncated) / 60000);
}

/**
 * The real instant for a time read off the wall clock of `timeZone` ("5:00 PM in Kolkata"). Done in two passes so a date
 * near a daylight-saving change still lands on the right side of it.
 */
export function wallClockToUtc(wall: WallClock, timeZone: string): Date {
  const naive = Date.UTC(wall.year, wall.month - 1, wall.day, wall.hour, wall.minute);
  let guess = new Date(naive - offsetMinutes(new Date(naive), timeZone) * 60000);
  guess = new Date(naive - offsetMinutes(guess, timeZone) * 60000);
  return guess;
}

/** "16 Dec 2026, 5:00 PM IST" - the time in the business's timezone, always with its label. */
export function formatTenantDateTime(value: string | Date | null | undefined, timeZone: string, dateOnly = false, short = false): string {
  if (!value) {
    return '';
  }
  const date = value instanceof Date ? value : parseUtc(value);
  if (Number.isNaN(date.getTime())) {
    return '';
  }

  const zone = safeZone(timeZone);
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: zone,
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  }).formatToParts(date);
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? '';
  const day = `${get('day')} ${get('month')} ${get('year')}`;
  if (dateOnly) {
    return day;
  }
  if (short) {
    // "16 Dec, 5:00 PM" - no zone label (it goes in the hover text) and no year unless it is not this year.
    const thisYear = new Intl.DateTimeFormat('en-US', { timeZone: zone, year: 'numeric' }).format(new Date());
    const shortDay = get('year') === thisYear ? `${get('day')} ${get('month')}` : day;
    return `${shortDay}, ${get('hour')}:${get('minute')} ${get('dayPeriod')}`;
  }
  return `${day}, ${get('hour')}:${get('minute')} ${get('dayPeriod')} ${timezoneLabel(date, zone)}`;
}

function safeZone(timeZone: string): string {
  try {
    new Intl.DateTimeFormat('en-US', { timeZone });
    return timeZone;
  } catch {
    return DEFAULT_TENANT_TIMEZONE;
  }
}
