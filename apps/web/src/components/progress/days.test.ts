import { describe, expect, it } from 'vitest';
import { addDays, dayOf, daysBetween, monthsBetween, monthsFrom, onDay } from './days';

describe('exam days', () => {
  it('reads the day in the exam’s own zone', () => {
    const late = Date.UTC(2026, 5, 1, 23, 30);
    expect(dayOf(late, 'Europe/London')).toBe('2026-06-02');
    expect(dayOf(late, 'America/New_York')).toBe('2026-06-01');
  });

  it('counts whole days and months across a clock change and a year end', () => {
    expect(daysBetween('2026-03-28', '2026-03-30')).toBe(2);
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(monthsBetween('2026-12-22', '2027-02-01')).toBe(2);
  });

  it('keeps an exam’s time on a new day, and uses the end of today once that time has passed', () => {
    const now = Date.UTC(2026, 11, 22, 12);
    const nine = Date.UTC(2026, 11, 30, 9);
    expect(onDay('2027-01-04', now, 'Europe/London', nine)).toBe(Date.UTC(2027, 0, 4, 9));
    expect(onDay('2026-12-22', now, 'Europe/London', nine)).toBe(Date.UTC(2026, 11, 22, 23, 59));
  });

  it('lays months out from Monday', () => {
    const [december, january] = monthsFrom('2026-12-22', 0, 2);
    expect([december.name, december.shift, december.days.length]).toEqual(['December', 1, 31]);
    expect([january.name, january.days[0]]).toEqual(['January 2027', '2027-01-01']);
  });
});
