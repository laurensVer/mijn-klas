import { differenceInCalendarDays, endOfDay, startOfDay, subDays } from 'date-fns'
import type { DateRange } from './dates'
import { bucketFor, bucketSeries, dailySeries, filterRange, summarize, topBehaviors, type BehaviorCount, type DayPoint, type ScoreSummary } from './stats'
import type { Classroom, Observation, Registration, RewardClaim, StarEvent, Student } from './types'

/**
 * Bouwt de inhoud van een rapport op (los van de weergave), zodat scherm,
 * PDF, Excel en CSV exact dezelfde cijfers tonen.
 */

export interface StudentRow {
  student: Student
  summary: ScoreSummary
  previous: ScoreSummary
  delta: number
}

export interface ReportData {
  kind: 'class' | 'student'
  title: string
  classroom: Classroom
  range: DateRange
  previousRange: DateRange
  generatedAt: Date
  summary: ScoreSummary
  previousSummary: ScoreSummary
  series: DayPoint[]
  bucket: 'day' | 'week' | 'month'
  topPositive: BehaviorCount[]
  topNegative: BehaviorCount[]
  rows: StudentRow[]
  registrations: Registration[]
  observations: Observation[]
  stars: StarEvent[]
  claims: RewardClaim[]
  student: Student | null
  studentNames: Map<string, string>
}

/** De vergelijkbare periode vlak vóór de gekozen periode (zelfde lengte). */
export function previousRangeOf(range: DateRange): DateRange {
  const days = differenceInCalendarDays(range.to, range.from) + 1
  return { from: startOfDay(subDays(range.from, days)), to: endOfDay(subDays(range.from, 1)) }
}

export function buildReport(input: {
  kind: 'class' | 'student'
  classroom: Classroom
  range: DateRange
  students: Student[]
  registrations: Registration[]
  observations: Observation[]
  stars: StarEvent[]
  claims: RewardClaim[]
  student?: Student | null
  title: string
}): ReportData {
  const { range, students } = input
  const previousRange = previousRangeOf(range)
  const studentFilter = input.kind === 'student' && input.student ? input.student.id : null
  const regsAll = input.registrations.filter((r) => !r.deleted_at && (!studentFilter || r.student_id === studentFilter))
  const regs = filterRange(regsAll, range).sort((a, b) => a.occurred_at.localeCompare(b.occurred_at))
  const prev = filterRange(regsAll, previousRange)
  const obs = filterRange(
    input.observations.filter((o) => !studentFilter || o.student_id === studentFilter),
    range,
  ).sort((a, b) => a.occurred_at.localeCompare(b.occurred_at))

  // Grafiek: begin niet vóór de eerste registratie bij lange periodes.
  const firstReg = regs[0] ? startOfDay(new Date(regs[0].occurred_at)) : range.from
  const chartRange = differenceInCalendarDays(range.to, range.from) > 60 && firstReg > range.from ? { from: firstReg, to: range.to } : range
  const bucket = bucketFor(chartRange)

  const rows: StudentRow[] = (studentFilter ? students.filter((s) => s.id === studentFilter) : students).map((s) => {
    const cur = summarize(regs.filter((r) => r.student_id === s.id))
    const before = summarize(prev.filter((r) => r.student_id === s.id))
    return { student: s, summary: cur, previous: before, delta: cur.net - before.net }
  })

  return {
    kind: input.kind,
    title: input.title,
    classroom: input.classroom,
    range,
    previousRange,
    generatedAt: new Date(),
    summary: summarize(regs),
    previousSummary: summarize(prev),
    series: bucketSeries(dailySeries(regs, chartRange), bucket),
    bucket,
    topPositive: topBehaviors(regs, 'positive', 8),
    topNegative: topBehaviors(regs, 'negative', 8),
    rows,
    registrations: regs,
    observations: obs,
    stars: input.kind === 'class' ? filterRange(input.stars, range) : [],
    claims:
      input.kind === 'class'
        ? input.claims.filter((c) => !c.deleted_at && new Date(c.claimed_at) >= range.from && new Date(c.claimed_at) <= range.to)
        : [],
    student: input.student ?? null,
    studentNames: new Map(students.map((s) => [s.id, [s.first_name, s.last_name].filter(Boolean).join(' ')])),
  }
}

/** Leerlingen met de grootste positieve evolutie t.o.v. de vorige periode. */
export function progressRows(report: ReportData, limit = 5): StudentRow[] {
  return report.rows
    .filter((r) => r.delta > 0 && r.summary.total > 0)
    .sort((a, b) => b.delta - a.delta)
    .slice(0, limit)
}
