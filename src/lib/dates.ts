import {
  addDays,
  endOfDay,
  endOfMonth,
  endOfWeek,
  format,
  formatDistanceToNowStrict,
  isSameDay,
  isYesterday,
  startOfDay,
  startOfMonth,
  startOfWeek,
  subDays,
} from 'date-fns'
import { nl } from 'date-fns/locale'
import type { ScorePeriod } from './types'

export const WEEK_OPTS = { weekStartsOn: 1 as const, locale: nl }

export interface DateRange {
  from: Date
  to: Date
}

export type RangePreset = 'today' | 'week' | 'month' | 'schoolyear' | 'custom' | 'all'

export const PRESET_LABELS: Record<RangePreset, string> = {
  today: 'Vandaag',
  week: 'Deze week',
  month: 'Deze maand',
  schoolyear: 'Dit schooljaar',
  all: 'Alles',
  custom: 'Zelf kiezen',
}

export const SCORE_PERIOD_LABELS: Record<ScorePeriod, string> = {
  day: 'Vandaag',
  week: 'Deze week',
  month: 'Deze maand',
  schoolyear: 'Dit schooljaar',
  all: 'Sinds de start',
}

/** Begin van het lopende schooljaar (standaard 1 september). */
export function schoolYearStart(now: Date = new Date(), mmdd = '09-01'): Date {
  const [m, d] = mmdd.split('-').map(Number)
  const candidate = new Date(now.getFullYear(), (m || 9) - 1, d || 1)
  if (candidate > now) candidate.setFullYear(now.getFullYear() - 1)
  return startOfDay(candidate)
}

/** Label van het schooljaar, bv. "2026-2027". */
export function schoolYearLabel(now: Date = new Date(), mmdd = '09-01'): string {
  const start = schoolYearStart(now, mmdd)
  return `${start.getFullYear()}-${start.getFullYear() + 1}`
}

export function rangeForPreset(preset: RangePreset, now: Date = new Date(), schoolYearMmdd = '09-01'): DateRange {
  switch (preset) {
    case 'today':
      return { from: startOfDay(now), to: endOfDay(now) }
    case 'week':
      return { from: startOfWeek(now, WEEK_OPTS), to: endOfWeek(now, WEEK_OPTS) }
    case 'month':
      return { from: startOfMonth(now), to: endOfMonth(now) }
    case 'schoolyear':
      return { from: schoolYearStart(now, schoolYearMmdd), to: endOfDay(now) }
    case 'all':
    case 'custom':
    default:
      return { from: new Date(2000, 0, 1), to: endOfDay(now) }
  }
}

export function rangeForScorePeriod(period: ScorePeriod, now = new Date(), schoolYearMmdd = '09-01'): DateRange {
  const map: Record<ScorePeriod, RangePreset> = {
    day: 'today',
    week: 'week',
    month: 'month',
    schoolyear: 'schoolyear',
    all: 'all',
  }
  return rangeForPreset(map[period], now, schoolYearMmdd)
}

export function toIso(d: Date): string {
  return d.toISOString()
}

/** 'YYYY-MM-DD' in lokale tijd. */
export function dayKey(d: Date | string): string {
  return format(typeof d === 'string' ? new Date(d) : d, 'yyyy-MM-dd')
}

export function parseDayKey(key: string): Date {
  const [y, m, d] = key.split('-').map(Number)
  return new Date(y, m - 1, d)
}

/** Lijst van dagen (lokale tijd) binnen een periode, inclusief begin- en einddag. */
export function eachDay(range: DateRange): Date[] {
  const out: Date[] = []
  let d = startOfDay(range.from)
  const end = startOfDay(range.to)
  let guard = 0
  while (d <= end && guard++ < 4000) {
    out.push(d)
    d = addDays(d, 1)
  }
  return out
}

export function lastNDays(n: number, now = new Date()): DateRange {
  return { from: startOfDay(subDays(now, n - 1)), to: endOfDay(now) }
}

export const fmt = {
  date: (d: Date | string) => format(new Date(d), 'd MMM yyyy', { locale: nl }),
  dateLong: (d: Date | string) => format(new Date(d), 'EEEE d MMMM yyyy', { locale: nl }),
  dayMonth: (d: Date | string) => format(new Date(d), 'd MMM', { locale: nl }),
  weekday: (d: Date | string) => format(new Date(d), 'EEE', { locale: nl }),
  time: (d: Date | string) => format(new Date(d), 'HH:mm', { locale: nl }),
  dateTime: (d: Date | string) => format(new Date(d), "d MMM yyyy 'om' HH:mm", { locale: nl }),
  monthYear: (d: Date | string) => format(new Date(d), 'MMMM yyyy', { locale: nl }),
  input: (d: Date | string) => format(new Date(d), 'yyyy-MM-dd'),
  inputDateTime: (d: Date | string) => format(new Date(d), "yyyy-MM-dd'T'HH:mm"),
  relative: (d: Date | string) => {
    const date = new Date(d)
    const now = new Date()
    if (isSameDay(date, now)) {
      const mins = Math.round((now.getTime() - date.getTime()) / 60000)
      if (mins < 1) return 'zonet'
      if (mins < 60) return `${mins} min geleden`
      return `vandaag ${format(date, 'HH:mm')}`
    }
    if (isYesterday(date)) return `gisteren ${format(date, 'HH:mm')}`
    if (now.getTime() - date.getTime() < 6 * 86400000) return format(date, "EEEE HH:mm", { locale: nl })
    return format(date, 'd MMM HH:mm', { locale: nl })
  },
  ago: (d: Date | string) => formatDistanceToNowStrict(new Date(d), { locale: nl, addSuffix: true }),
}

export function describeRange(range: DateRange): string {
  if (isSameDay(range.from, range.to)) return fmt.dateLong(range.from)
  return `${fmt.date(range.from)} – ${fmt.date(range.to)}`
}
