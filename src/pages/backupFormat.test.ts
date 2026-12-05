// Times are built in local time, so the cases hold in any time zone.
import { describe, expect, it } from 'vitest';
import { calendarDaysBetween, daysAgo } from './backupFormat';
import { cloudStatusText } from './CloudPage';

const at = (y: number, m: number, d: number, h: number, min = 0) => new Date(y, m - 1, d, h, min).getTime();

describe('calendar days for "dzisiaj / wczoraj"', () => {
  it('yesterday 16:12 seen at 09:04 is yesterday, not today (owner report 2026-12-05)', () => {
    expect(calendarDaysBetween(at(2026, 12, 4, 16, 12), at(2026, 12, 5, 9, 4))).toBe(1);
    expect(daysAgo(at(2026, 12, 4, 16, 12), at(2026, 12, 5, 9, 4))).toBe('wczoraj');
    expect(cloudStatusText(at(2026, 12, 4, 16, 12), at(2026, 12, 5, 9, 4))).toMatch(/wczoraj 16:12/);
  });

  it('around midnight', () => {
    expect(calendarDaysBetween(at(2026, 12, 4, 23, 59), at(2026, 12, 5, 0, 1))).toBe(1);
    expect(calendarDaysBetween(at(2026, 12, 5, 0, 1), at(2026, 12, 5, 23, 59))).toBe(0);
    expect(daysAgo(at(2026, 12, 5, 0, 1), at(2026, 12, 5, 23, 59))).toBe('dzisiaj');
  });

  it('more days, month and year change, DST change', () => {
    expect(calendarDaysBetween(at(2026, 12, 3, 22, 0), at(2026, 12, 5, 1, 0))).toBe(2);
    expect(daysAgo(at(2026, 12, 3, 22, 0), at(2026, 12, 5, 1, 0))).toBe('2 dni temu');
    expect(calendarDaysBetween(at(2026, 12, 31, 23, 0), at(2027, 1, 1, 8, 0))).toBe(1);
    expect(calendarDaysBetween(at(2026, 3, 28, 12, 0), at(2026, 3, 30, 12, 0))).toBe(2); // spring forward
    expect(calendarDaysBetween(at(2026, 10, 24, 12, 0), at(2026, 10, 26, 12, 0))).toBe(2); // fall back
  });
});
