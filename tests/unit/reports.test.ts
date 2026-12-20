import { describe, expect, it } from 'vitest'
import { registrationsCsv } from '../../src/lib/exporters'
import { buildReport, previousRangeOf } from '../../src/lib/reports'
import type { Classroom, Registration, Student } from '../../src/lib/types'

const t = new Date(2026, 11, 16, 10).toISOString()
const classroom: Classroom = { id: 'c1', name: '4A', school_year: '2026-2027', settings: {}, sort_order: 0, created_at: t, updated_at: t, deleted_at: null }
const st = (id: string, first: string): Student => ({ id, classroom_id: 'c1', first_name: first, last_name: 'Test', avatar_emoji: null, avatar_color: null, photo: null, notes: null, start_date: null, status: 'active', sort_order: 0, created_at: t, updated_at: t, deleted_at: null })
const r = (id: string, sid: string, points: number, at: Date, note: string | null = null): Registration => ({
  id, classroom_id: 'c1', student_id: sid, behavior_id: 'b', behavior_name: points > 0 ? 'Goed gewerkt' : 'Niet geluisterd', behavior_icon: null, behavior_color: null, category_name: null,
  polarity: points > 0 ? 'positive' : 'negative', points, note, occurred_at: at.toISOString(), batch_id: null, created_at: t, updated_at: t, deleted_at: null,
})

describe('previousRangeOf', () => {
  it('geeft een even lange periode vlak ervoor', () => {
    const p = previousRangeOf({ from: new Date(2026, 11, 14), to: new Date(2026, 11, 20, 23, 59, 59) })
    expect(p.from).toEqual(new Date(2026, 11, 7))
    expect(p.to.getDate()).toBe(13)
  })
})

describe('buildReport', () => {
  const students = [st('a', 'Ann'), st('b', 'Bo')]
  const regs = [
    r('1', 'a', 2, new Date(2026, 11, 15, 9)),
    r('2', 'a', -1, new Date(2026, 11, 16, 9)),
    r('3', 'b', 1, new Date(2026, 11, 9, 9)), // vorige week
    r('4', 'b', 1, new Date(2026, 11, 17, 9), '=SOM(A1)'),
  ]
  const range = { from: new Date(2026, 11, 14), to: new Date(2026, 11, 20, 23, 59, 59) }
  it('klasrapport met vergelijking', () => {
    const rep = buildReport({ kind: 'class', classroom, range, students, registrations: regs, observations: [], stars: [], claims: [], title: 'Week' })
    expect(rep.summary.total).toBe(3)
    expect(rep.previousSummary.total).toBe(1)
    const bo = rep.rows.find((x) => x.student.id === 'b')!
    expect(bo.summary.net).toBe(1)
    expect(bo.previous.net).toBe(1)
    expect(bo.delta).toBe(0)
  })
  it('leerlingrapport bevat enkel die leerling', () => {
    const rep = buildReport({ kind: 'student', classroom, range, students, registrations: regs, observations: [], stars: [], claims: [], student: students[0], title: 'Ann' })
    expect(rep.registrations.every((x) => x.student_id === 'a')).toBe(true)
    expect(rep.rows).toHaveLength(1)
  })
  it('CSV met BOM, puntkomma en bescherming tegen formules', () => {
    const rep = buildReport({ kind: 'class', classroom, range, students, registrations: regs, observations: [], stars: [], claims: [], title: 'Week' })
    const csv = registrationsCsv(rep, true)
    expect(csv.startsWith('\uFEFFDatum;Tijd;Leerling')).toBe(true)
    expect(csv).toContain("'=SOM(A1)")
    expect(csv).toContain(';-1;')
  })
})
