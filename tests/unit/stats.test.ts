import { describe, expect, it } from 'vitest'
import { bucketSeries, dailySeries, filterRange, formatPoints, highlights, summarize, topBehaviors, trendFor } from '../../src/lib/stats'
import type { Registration, Student } from '../../src/lib/types'

let n = 0
function reg(studentId: string, points: number, at: Date, name = points > 0 ? 'Goed gewerkt' : 'Niet geluisterd'): Registration {
  n++
  return {
    id: `r${n}`,
    classroom_id: 'c1',
    student_id: studentId,
    behavior_id: name,
    behavior_name: name,
    behavior_icon: null,
    behavior_color: null,
    category_name: null,
    polarity: points >= 0 ? 'positive' : 'negative',
    points,
    note: null,
    occurred_at: at.toISOString(),
    batch_id: null,
    created_at: at.toISOString(),
    updated_at: at.toISOString(),
    deleted_at: null,
  }
}

function student(id: string, name: string): Student {
  const t = new Date().toISOString()
  return { id, classroom_id: 'c1', first_name: name, last_name: null, avatar_emoji: null, avatar_color: null, photo: null, notes: null, start_date: null, status: 'active', sort_order: 0, created_at: t, updated_at: t, deleted_at: null }
}

const now = new Date(2026, 11, 18, 14, 0) // vrijdag 18 december 2026
const daysAgo = (d: number, h = 10) => new Date(2026, 11, 18 - d, h, 0)

describe('summarize', () => {
  it('telt punten en aantallen per soort en negeert verwijderde registraties', () => {
    const list = [reg('a', 2, daysAgo(0)), reg('a', 1, daysAgo(0)), reg('a', -2, daysAgo(0)), { ...reg('a', 3, daysAgo(0)), deleted_at: 'x' }]
    expect(summarize(list)).toEqual({ net: 1, positivePoints: 3, negativePoints: 2, positiveCount: 2, negativeCount: 1, total: 3 })
  })
})

describe('filterRange', () => {
  it('neemt begin- en eindgrens mee', () => {
    const list = [reg('a', 1, new Date(2026, 11, 1, 0, 0)), reg('a', 1, new Date(2026, 11, 31, 23, 59)), reg('a', 1, new Date(2027, 0, 1))]
    const r = filterRange(list, { from: new Date(2026, 11, 1), to: new Date(2026, 11, 31, 23, 59, 59, 999) })
    expect(r).toHaveLength(2)
  })
})

describe('trendFor', () => {
  it('stijgend wanneer de laatste 7 dagen beter zijn dan de 7 dagen ervoor', () => {
    const list = [reg('a', 1, daysAgo(10)), reg('a', 2, daysAgo(1)), reg('a', 2, daysAgo(2))]
    const t = trendFor(list, now)
    expect(t.direction).toBe('up')
    expect(t.recentNet).toBe(4)
    expect(t.previousNet).toBe(1)
    expect(t.spark).toHaveLength(7)
    expect(t.spark.reduce((a, b) => a + b, 0)).toBe(4)
  })
  it('vlak zonder gegevens', () => {
    const t = trendFor([], now)
    expect(t.direction).toBe('flat')
    expect(t.hasData).toBe(false)
  })
})

describe('dailySeries en bucketSeries', () => {
  it('maakt een punt per dag en groepeert per week', () => {
    const list = [reg('a', 1, daysAgo(0)), reg('a', -1, daysAgo(0)), reg('b', 2, daysAgo(3))]
    const range = { from: new Date(2026, 11, 7), to: new Date(2026, 11, 18, 23, 59) }
    const days = dailySeries(list, range)
    expect(days).toHaveLength(12)
    const last = days[days.length - 1]
    expect(last).toMatchObject({ positive: 1, negative: 1, net: 0 })
    const weeks = bucketSeries(days, 'week')
    expect(weeks).toHaveLength(2)
    expect(weeks.reduce((a, w) => a + w.positive, 0)).toBe(2)
  })
})

describe('topBehaviors', () => {
  it('sorteert op aantal', () => {
    const list = [reg('a', 1, now, 'A'), reg('b', 1, now, 'B'), reg('c', 1, now, 'B'), reg('c', -1, now, 'X')]
    const top = topBehaviors(list, 'positive')
    expect(top.map((t) => [t.name, t.count])).toEqual([
      ['B', 2],
      ['A', 1],
    ])
  })
})

describe('highlights', () => {
  it('signaleert vooruitgang en leerlingen zonder positieve registratie, neutraal geformuleerd', () => {
    const students = [student('a', 'Ann'), student('b', 'Bo'), student('c', 'Cas')]
    const list = [
      reg('a', 1, daysAgo(9)),
      reg('a', 2, daysAgo(1)),
      reg('a', 2, daysAgo(2)),
      reg('b', -1, daysAgo(1)),
      reg('b', -1, daysAgo(2)),
      reg('c', 1, daysAgo(1)),
    ]
    const h = highlights(students, list, now)
    expect(h.progress.map((x) => x.student.first_name)).toEqual(['Ann'])
    expect(h.attention.map((x) => x.student.first_name)).toEqual(['Bo'])
    expect(h.attention[0].reason).toContain('aandachtspunten')
  })
})

describe('formatPoints', () => {
  it('toont een teken', () => {
    expect(formatPoints(2)).toBe('+2')
    expect(formatPoints(-3)).toBe('−3')
    expect(formatPoints(0)).toBe('0')
  })
})
