import { useLiveQuery } from 'dexie-react-hooks'
import { useEffect, useState } from 'react'
import { getDb } from './db'
import type { DateRange } from './dates'
import { live } from './repo'
import type {
  Behavior,
  BehaviorCategory,
  Observation,
  Registration,
  Reward,
  RewardClaim,
  StarEvent,
  StarRound,
  Student,
} from './types'

/**
 * Reactieve leesfuncties: componenten die deze hooks gebruiken worden
 * automatisch opnieuw getekend wanneer de onderliggende gegevens wijzigen
 * (lokaal of na synchronisatie).
 */

export function byName(a: Student, b: Student): number {
  return a.first_name.localeCompare(b.first_name, 'nl') || (a.last_name ?? '').localeCompare(b.last_name ?? '', 'nl')
}

export function useStudents(classroomId: string | undefined, opts: { includeArchived?: boolean } = {}): Student[] | undefined {
  const includeArchived = !!opts.includeArchived
  return useLiveQuery(async () => {
    if (!classroomId) return []
    const rows = live(await getDb().students.where('classroom_id').equals(classroomId).toArray())
    return rows.filter((s) => includeArchived || s.status === 'active').sort(byName)
  }, [classroomId, includeArchived])
}

export function useStudent(id: string | undefined): Student | null | undefined {
  return useLiveQuery(async () => {
    if (!id) return null
    const s = await getDb().students.get(id)
    return s && !s.deleted_at ? s : null
  }, [id])
}

export function useCategories(classroomId: string | undefined): BehaviorCategory[] | undefined {
  return useLiveQuery(async () => {
    if (!classroomId) return []
    const rows = live(await getDb().behavior_categories.where('classroom_id').equals(classroomId).toArray())
    return rows.sort((a, b) => a.sort_order - b.sort_order || a.name.localeCompare(b.name, 'nl'))
  }, [classroomId])
}

export function useBehaviors(classroomId: string | undefined, opts: { includeInactive?: boolean } = {}): Behavior[] | undefined {
  const includeInactive = !!opts.includeInactive
  return useLiveQuery(async () => {
    if (!classroomId) return []
    const rows = live(await getDb().behaviors.where('classroom_id').equals(classroomId).toArray())
    return rows
      .filter((b) => includeInactive || b.is_active)
      .sort(
        (a, b) =>
          (a.polarity === b.polarity ? 0 : a.polarity === 'positive' ? -1 : 1) ||
          a.sort_order - b.sort_order ||
          a.name.localeCompare(b.name, 'nl'),
      )
  }, [classroomId, includeInactive])
}

/** Registraties van een klas binnen een periode (nieuwste eerst). */
export function useRegistrations(classroomId: string | undefined, range: DateRange | null): Registration[] | undefined {
  const from = range?.from.toISOString() ?? ''
  const to = range?.to.toISOString() ?? '\uffff'
  return useLiveQuery(async () => {
    if (!classroomId) return []
    const rows = await getDb()
      .registrations.where('[classroom_id+occurred_at]')
      .between([classroomId, from], [classroomId, to], true, true)
      .reverse()
      .toArray()
    return live(rows)
  }, [classroomId, from, to])
}

export function useStudentRegistrations(studentId: string | undefined): Registration[] | undefined {
  return useLiveQuery(async () => {
    if (!studentId) return []
    const rows = await getDb()
      .registrations.where('[student_id+occurred_at]')
      .between([studentId, ''], [studentId, '\uffff'])
      .reverse()
      .toArray()
    return live(rows)
  }, [studentId])
}

export function useObservations(classroomId: string | undefined, range: DateRange | null): Observation[] | undefined {
  const from = range?.from.toISOString() ?? ''
  const to = range?.to.toISOString() ?? '\uffff'
  return useLiveQuery(async () => {
    if (!classroomId) return []
    const rows = await getDb()
      .observations.where('[classroom_id+occurred_at]')
      .between([classroomId, from], [classroomId, to], true, true)
      .reverse()
      .toArray()
    return live(rows)
  }, [classroomId, from, to])
}

export function useStudentObservations(studentId: string | undefined): Observation[] | undefined {
  return useLiveQuery(async () => {
    if (!studentId) return []
    const rows = await getDb()
      .observations.where('[student_id+occurred_at]')
      .between([studentId, ''], [studentId, '\uffff'])
      .reverse()
      .toArray()
    return live(rows)
  }, [studentId])
}

export function useStarRounds(classroomId: string | undefined): StarRound[] | undefined {
  return useLiveQuery(async () => {
    if (!classroomId) return []
    const rows = live(await getDb().star_rounds.where('classroom_id').equals(classroomId).toArray())
    return rows.sort((a, b) => b.started_at.localeCompare(a.started_at))
  }, [classroomId])
}

/** De lopende spaarronde (de meest recente die nog niet afgesloten is). */
export function useActiveRound(classroomId: string | undefined): StarRound | null | undefined {
  const rounds = useStarRounds(classroomId)
  if (rounds === undefined) return undefined
  return rounds.find((r) => !r.completed_at) ?? null
}

export function useStarEvents(roundId: string | undefined): StarEvent[] | undefined {
  return useLiveQuery(async () => {
    if (!roundId) return []
    const rows = live(await getDb().star_events.where('round_id').equals(roundId).toArray())
    return rows.sort((a, b) => b.occurred_at.localeCompare(a.occurred_at))
  }, [roundId])
}

export function useClassStarEvents(classroomId: string | undefined, range: DateRange | null): StarEvent[] | undefined {
  const from = range?.from.toISOString() ?? ''
  const to = range?.to.toISOString() ?? '\uffff'
  return useLiveQuery(async () => {
    if (!classroomId) return []
    const rows = await getDb()
      .star_events.where('[classroom_id+occurred_at]')
      .between([classroomId, from], [classroomId, to], true, true)
      .reverse()
      .toArray()
    return live(rows)
  }, [classroomId, from, to])
}

export function useRewards(classroomId: string | undefined, opts: { includeInactive?: boolean } = {}): Reward[] | undefined {
  const includeInactive = !!opts.includeInactive
  return useLiveQuery(async () => {
    if (!classroomId) return []
    const rows = live(await getDb().rewards.where('classroom_id').equals(classroomId).toArray())
    return rows
      .filter((r) => includeInactive || r.is_active)
      .sort((a, b) => a.stars_required - b.stars_required || a.sort_order - b.sort_order)
  }, [classroomId, includeInactive])
}

export function useRewardClaims(classroomId: string | undefined): RewardClaim[] | undefined {
  return useLiveQuery(async () => {
    if (!classroomId) return []
    const rows = live(await getDb().reward_claims.where('classroom_id').equals(classroomId).toArray())
    return rows.sort((a, b) => b.claimed_at.localeCompare(a.claimed_at))
  }, [classroomId])
}

/** Geeft een tijdstip terug dat elke minuut ververst (voor "vandaag"-berekeningen). */
export function useNow(intervalMs = 60_000): Date {
  const [now, setNow] = useState(() => new Date())
  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), intervalMs)
    return () => clearInterval(t)
  }, [intervalMs])
  return now
}

export function useMediaQuery(query: string): boolean {
  const [matches, setMatches] = useState(() => typeof window !== 'undefined' && window.matchMedia(query).matches)
  useEffect(() => {
    const mq = window.matchMedia(query)
    const fn = () => setMatches(mq.matches)
    fn()
    mq.addEventListener('change', fn)
    return () => mq.removeEventListener('change', fn)
  }, [query])
  return matches
}
