import { endOfDay, startOfDay, subDays } from 'date-fns'
import { dayKey, eachDay, type DateRange } from './dates'
import type { Polarity, Registration, Student } from './types'

/**
 * Pure rekenfuncties voor scores en statistieken. Ze werken op lijsten
 * registraties en hebben geen afhankelijkheden van de database of de UI,
 * zodat ze eenvoudig te testen zijn.
 */

export interface ScoreSummary {
  net: number
  positivePoints: number
  negativePoints: number
  positiveCount: number
  negativeCount: number
  total: number
}

export const EMPTY_SUMMARY: ScoreSummary = {
  net: 0,
  positivePoints: 0,
  negativePoints: 0,
  positiveCount: 0,
  negativeCount: 0,
  total: 0,
}

export function summarize(regs: Registration[]): ScoreSummary {
  const s = { ...EMPTY_SUMMARY }
  for (const r of regs) {
    if (r.deleted_at) continue
    s.total++
    s.net += r.points
    if (r.polarity === 'positive') {
      s.positiveCount++
      s.positivePoints += r.points
    } else {
      s.negativeCount++
      s.negativePoints += Math.abs(r.points)
    }
  }
  return s
}

export function inRange(iso: string, range: DateRange): boolean {
  const t = new Date(iso).getTime()
  return t >= range.from.getTime() && t <= range.to.getTime()
}

export function filterRange<T extends { occurred_at: string; deleted_at: string | null }>(rows: T[], range: DateRange): T[] {
  return rows.filter((r) => !r.deleted_at && inRange(r.occurred_at, range))
}

export function groupByStudent(regs: Registration[]): Map<string, Registration[]> {
  const map = new Map<string, Registration[]>()
  for (const r of regs) {
    if (r.deleted_at) continue
    const list = map.get(r.student_id)
    if (list) list.push(r)
    else map.set(r.student_id, [r])
  }
  return map
}

export function summarizeByStudent(regs: Registration[]): Map<string, ScoreSummary> {
  const out = new Map<string, ScoreSummary>()
  for (const [id, list] of groupByStudent(regs)) out.set(id, summarize(list))
  return out
}

export interface DayPoint {
  day: string
  date: Date
  positive: number
  negative: number
  positivePoints: number
  negativePoints: number
  net: number
}

/** Per dag het aantal positieve/negatieve registraties en de netto punten. */
export function dailySeries(regs: Registration[], range: DateRange): DayPoint[] {
  const days = eachDay(range)
  const map = new Map<string, DayPoint>(
    days.map((d) => [
      dayKey(d),
      { day: dayKey(d), date: d, positive: 0, negative: 0, positivePoints: 0, negativePoints: 0, net: 0 },
    ]),
  )
  for (const r of regs) {
    if (r.deleted_at) continue
    const p = map.get(dayKey(r.occurred_at))
    if (!p) continue
    p.net += r.points
    if (r.polarity === 'positive') {
      p.positive++
      p.positivePoints += r.points
    } else {
      p.negative++
      p.negativePoints += Math.abs(r.points)
    }
  }
  return [...map.values()]
}

/** Groepeert een dagreeks per week of maand voor lange periodes. */
export function bucketSeries(points: DayPoint[], bucket: 'day' | 'week' | 'month'): DayPoint[] {
  if (bucket === 'day') return points
  const map = new Map<string, DayPoint>()
  for (const p of points) {
    const d = p.date
    let key: string
    let date: Date
    if (bucket === 'month') {
      date = new Date(d.getFullYear(), d.getMonth(), 1)
      key = dayKey(date)
    } else {
      const wd = (d.getDay() + 6) % 7 // maandag = 0
      date = new Date(d.getFullYear(), d.getMonth(), d.getDate() - wd)
      key = dayKey(date)
    }
    const acc = map.get(key) ?? { day: key, date, positive: 0, negative: 0, positivePoints: 0, negativePoints: 0, net: 0 }
    acc.positive += p.positive
    acc.negative += p.negative
    acc.positivePoints += p.positivePoints
    acc.negativePoints += p.negativePoints
    acc.net += p.net
    map.set(key, acc)
  }
  return [...map.values()]
}

export function bucketFor(range: DateRange): 'day' | 'week' | 'month' {
  const days = (range.to.getTime() - range.from.getTime()) / 86400000
  if (days <= 45) return 'day'
  if (days <= 200) return 'week'
  return 'month'
}

export type TrendDirection = 'up' | 'down' | 'flat'

export interface Trend {
  direction: TrendDirection
  recentNet: number
  previousNet: number
  /** Netto punten per dag voor de laatste 7 dagen (oud → nieuw). */
  spark: number[]
  hasData: boolean
}

/** Vergelijkt de laatste 7 dagen met de 7 dagen daarvoor. */
export function trendFor(regs: Registration[], now = new Date()): Trend {
  const recent: DateRange = { from: startOfDay(subDays(now, 6)), to: endOfDay(now) }
  const previous: DateRange = { from: startOfDay(subDays(now, 13)), to: endOfDay(subDays(now, 7)) }
  const recentRegs = filterRange(regs, recent)
  const prevRegs = filterRange(regs, previous)
  const recentNet = recentRegs.reduce((a, r) => a + r.points, 0)
  const previousNet = prevRegs.reduce((a, r) => a + r.points, 0)
  const spark = dailySeries(recentRegs, recent).map((p) => p.net)
  const diff = recentNet - previousNet
  return {
    direction: diff > 0 ? 'up' : diff < 0 ? 'down' : 'flat',
    recentNet,
    previousNet,
    spark,
    hasData: recentRegs.length + prevRegs.length > 0,
  }
}

export interface BehaviorCount {
  key: string
  name: string
  icon: string | null
  color: string | null
  polarity: Polarity
  count: number
  points: number
}

export function topBehaviors(regs: Registration[], polarity: Polarity, limit = 5): BehaviorCount[] {
  const map = new Map<string, BehaviorCount>()
  for (const r of regs) {
    if (r.deleted_at || r.polarity !== polarity) continue
    const key = r.behavior_id ?? r.behavior_name
    const acc = map.get(key) ?? {
      key,
      name: r.behavior_name,
      icon: r.behavior_icon,
      color: r.behavior_color,
      polarity: r.polarity,
      count: 0,
      points: 0,
    }
    acc.count++
    acc.points += r.points
    map.set(key, acc)
  }
  return [...map.values()].sort((a, b) => b.count - a.count || a.name.localeCompare(b.name)).slice(0, limit)
}

export interface Highlight {
  student: Student
  reason: string
  value: number
}

/**
 * Signalen voor het dashboard, bewust neutraal geformuleerd. Ze zijn een
 * hulpmiddel voor de leerkracht en geen oordeel over de leerling.
 */
export function highlights(students: Student[], regs: Registration[], now = new Date()) {
  const byStudent = groupByStudent(regs)
  const progress: Highlight[] = []
  const attention: Highlight[] = []
  const week: DateRange = { from: startOfDay(subDays(now, 6)), to: endOfDay(now) }
  for (const s of students) {
    const list = byStudent.get(s.id) ?? []
    const t = trendFor(list, now)
    const weekRegs = filterRange(list, week)
    const w = summarize(weekRegs)
    if (t.hasData && t.recentNet - t.previousNet >= 2 && t.recentNet > 0) {
      progress.push({ student: s, value: t.recentNet - t.previousNet, reason: `+${t.recentNet - t.previousNet} t.o.v. vorige week` })
    }
    if (w.negativeCount >= 2 && w.negativeCount > w.positiveCount) {
      attention.push({ student: s, value: w.negativeCount * 10, reason: `${w.negativeCount} aandachtspunten deze week` })
    } else if (w.positiveCount === 0) {
      attention.push({ student: s, value: 1, reason: 'Nog geen positieve registratie deze week' })
    }
  }
  progress.sort((a, b) => b.value - a.value)
  attention.sort((a, b) => b.value - a.value || a.student.first_name.localeCompare(b.student.first_name))
  return { progress, attention }
}

export function average(values: number[]): number {
  if (values.length === 0) return 0
  return values.reduce((a, b) => a + b, 0) / values.length
}

export function formatPoints(n: number): string {
  if (n > 0) return `+${n}`
  if (n < 0) return `−${Math.abs(n)}`
  return '0'
}

/** "1 registratie", "3 registraties". */
export function plural(n: number, one: string, many: string): string {
  return `${n} ${n === 1 ? one : many}`
}
