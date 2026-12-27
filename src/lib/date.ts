/**
 * Dates are local calendar dates as `YYYY-MM-DD` strings. All arithmetic runs in UTC on those
 * calendar parts, so a timezone or DST change can never move a transaction to another day.
 */
export type ISODate = string
export interface Range {
  start: ISODate
  end: ISODate
}

const pad = (n: number) => String(n).padStart(2, '0')

export const toISO = (d: Date): ISODate => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
export const todayISO = () => toISO(new Date())
export const nowTime = (d = new Date()) => `${pad(d.getHours())}:${pad(d.getMinutes())}`

function utc(iso: ISODate): Date {
  const [y = NaN, m = NaN, d = NaN] = iso.split('-').map(Number)
  return new Date(Date.UTC(y, m - 1, d))
}
const fromUTC = (d: Date): ISODate => d.toISOString().slice(0, 10)

export function isISODate(value: unknown): value is ISODate {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false
  const date = utc(value)
  return !Number.isNaN(date.getTime()) && fromUTC(date) === value && value >= '1970-01-01' && value < '2200'
}

export const isTime = (value: unknown): value is string =>
  typeof value === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(value)

export function addDays(iso: ISODate, n: number): ISODate {
  const d = utc(iso)
  d.setUTCDate(d.getUTCDate() + n)
  return fromUTC(d)
}

/** Adds months, clamping to the last day (31 Jan + 1 month = 28/29 Feb). */
export function addMonths(iso: ISODate, n: number): ISODate {
  const d = utc(iso)
  const target = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + n, 1))
  const lastDay = new Date(Date.UTC(target.getUTCFullYear(), target.getUTCMonth() + 1, 0)).getUTCDate()
  target.setUTCDate(Math.min(d.getUTCDate(), lastDay))
  return fromUTC(target)
}

export const daysBetween = (a: ISODate, b: ISODate) =>
  Math.round((utc(b).getTime() - utc(a).getTime()) / 86_400_000)

/** A financial month starting on `startDay` (1–28). Its key is the `YYYY-MM` of its first day. */
export function monthPeriod(date: ISODate, startDay = 1): Range & { key: string } {
  const d = utc(date)
  const shift = d.getUTCDate() < startDay ? -1 : 0
  const start = fromUTC(new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + shift, startDay)))
  return { key: start.slice(0, 7), start, end: addDays(addMonths(start, 1), -1) }
}

export type PeriodUnit = 'day' | 'week' | 'month' | 'year' | 'custom'

export function rangeFor(unit: Exclude<PeriodUnit, 'custom'>, date: ISODate, startDay = 1): Range {
  if (unit === 'day') return { start: date, end: date }
  if (unit === 'week') {
    const start = addDays(date, -((utc(date).getUTCDay() + 6) % 7)) // Monday first
    return { start, end: addDays(start, 6) }
  }
  if (unit === 'month') {
    const { start, end } = monthPeriod(date, startDay)
    return { start, end }
  }
  return { start: `${date.slice(0, 4)}-01-01`, end: `${date.slice(0, 4)}-12-31` }
}

/** The range of the same kind immediately before `range`. */
export function previousRange(range: Range, unit: PeriodUnit): Range {
  const end = addDays(range.start, -1)
  if (unit === 'month') return { start: addMonths(range.start, -1), end }
  if (unit === 'year') return { start: addMonths(range.start, -12), end }
  return { start: addDays(end, -daysBetween(range.start, range.end)), end }
}

/**
 * What `range` is compared with. A period still running is matched day for day, so a half-finished
 * month is not set against a whole one.
 */
export function comparisonRange(range: Range, unit: PeriodUnit, today: ISODate): Range {
  const previous = previousRange(range, unit)
  if (today < range.start || today >= range.end) return previous
  const sameDay = addDays(previous.start, daysBetween(range.start, today))
  return { start: previous.start, end: sameDay < previous.end ? sameDay : previous.end }
}

const formats = {
  short: { day: 'numeric', month: 'short' },
  medium: { day: 'numeric', month: 'short', year: 'numeric' },
  long: { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' },
  month: { month: 'long', year: 'numeric' },
  monthShort: { month: 'short', year: '2-digit' },
} satisfies Record<string, Intl.DateTimeFormatOptions>

const cache = new Map<string, Intl.DateTimeFormat>()

export function formatDate(iso: ISODate, style: keyof typeof formats = 'medium'): string {
  let formatter = cache.get(style)
  if (!formatter) {
    formatter = new Intl.DateTimeFormat('id-ID', { ...formats[style], timeZone: 'UTC' })
    cache.set(style, formatter)
  }
  return formatter.format(utc(iso))
}

export const formatRange = (r: Range) =>
  r.start === r.end ? formatDate(r.start) : `${formatDate(r.start)} – ${formatDate(r.end)}`
