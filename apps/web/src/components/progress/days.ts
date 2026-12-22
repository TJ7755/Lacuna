// Calendar days as YYYY-MM-DD, so choosing one never depends on the time or the clocks changing.
import { fromDateTimeLocalValue } from '@lacuna/core/utils/datetime';
import { toDateTimeLocalValue } from '../../utils/datetime';

const DAY = 86_400_000;
const utc = (day: string) => Date.parse(`${day}T00:00:00Z`);

export const dayOf = (ms: number, timeZone?: string) =>
  toDateTimeLocalValue(ms, timeZone).slice(0, 10);
export const addDays = (day: string, count: number) =>
  new Date(utc(day) + count * DAY).toISOString().slice(0, 10);
export const daysBetween = (from: string, to: string) => Math.round((utc(to) - utc(from)) / DAY);
export const monthsBetween = (from: string, to: string) => {
  const count = (day: string) => Number(day.slice(0, 4)) * 12 + Number(day.slice(5, 7));
  return count(to) - count(from);
};
export const dayText = (day: string, options: Intl.DateTimeFormatOptions) =>
  new Date(utc(day)).toLocaleDateString('en-GB', { ...options, timeZone: 'UTC' });

/** A day as an instant, keeping the time an exam already had unless that has passed or never happens. */
export function onDay(day: string, now: number, timeZone?: string, at?: number): number {
  const time = at === undefined ? '23:59' : toDateTimeLocalValue(at, timeZone).slice(11);
  const kept = fromDateTimeLocalValue(`${day}T${time}`, timeZone);
  return kept > now ? kept : fromDateTimeLocalValue(`${day}T23:59`, timeZone);
}

export interface Month {
  name: string;
  /** Columns before the first, counting from Monday. */
  shift: number;
  days: string[];
}
/** Months in a row, `from` months after the one holding `today`. */
export function monthsFrom(today: string, from: number, count: number): Month[] {
  const [year, month] = today.split('-').map(Number);
  return Array.from({ length: count }, (_, index) => {
    const first = new Date(Date.UTC(year, month - 1 + from + index, 1));
    const start = first.toISOString().slice(0, 10);
    const size = new Date(
      Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + 1, 0),
    ).getUTCDate();
    const name = dayText(start, { month: 'long' });
    return {
      name: first.getUTCFullYear() === year ? name : `${name} ${first.getUTCFullYear()}`,
      shift: (first.getUTCDay() + 6) % 7,
      days: Array.from({ length: size }, (_, day) => addDays(start, day)),
    };
  });
}
