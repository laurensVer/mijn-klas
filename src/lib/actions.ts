import { getDb } from './db'
import { insert, insertMany, newId, softDeleteMany, update } from './repo'
import type { Behavior, BehaviorCategory, Observation, ObservationTone, Registration, Reward, StarRound } from './types'

/**
 * Domeinacties: de handelingen die de leerkracht in de app uitvoert. Elke
 * actie geeft terug wat nodig is om ze ongedaan te maken.
 */

export async function registerBehavior(opts: {
  classroomId: string
  studentIds: string[]
  behavior: Behavior
  category?: BehaviorCategory | null
  note?: string | null
  occurredAt?: Date
}): Promise<Registration[]> {
  const { classroomId, studentIds, behavior, category, note, occurredAt } = opts
  if (studentIds.length === 0) return []
  const at = (occurredAt ?? new Date()).toISOString()
  const batchId = studentIds.length > 1 ? newId() : null
  return insertMany(
    'registrations',
    studentIds.map((sid) => ({
      classroom_id: classroomId,
      student_id: sid,
      behavior_id: behavior.id,
      behavior_name: behavior.name,
      behavior_icon: behavior.icon,
      behavior_color: behavior.color,
      category_name: category?.name ?? null,
      polarity: behavior.polarity,
      points: behavior.points,
      note: note?.trim() ? note.trim() : null,
      occurred_at: at,
      batch_id: batchId,
    })),
  )
}

export async function undoRegistrations(ids: string[]): Promise<void> {
  await softDeleteMany('registrations', ids)
}

export async function editRegistration(
  reg: Registration,
  patch: { behavior?: Behavior; points?: number; note?: string | null; occurredAt?: Date },
): Promise<void> {
  const next: Partial<Registration> = {}
  if (patch.behavior) {
    next.behavior_id = patch.behavior.id
    next.behavior_name = patch.behavior.name
    next.behavior_icon = patch.behavior.icon
    next.behavior_color = patch.behavior.color
    next.polarity = patch.behavior.polarity
    next.points = patch.behavior.points
  }
  if (patch.points !== undefined) {
    const polarity = next.polarity ?? reg.polarity
    const abs = Math.min(20, Math.abs(Math.round(patch.points)))
    next.points = polarity === 'positive' ? abs : -abs
  }
  if (patch.note !== undefined) next.note = patch.note?.trim() ? patch.note.trim() : null
  if (patch.occurredAt) next.occurred_at = patch.occurredAt.toISOString()
  await update('registrations', reg.id, next)
}

export async function addObservation(opts: {
  classroomId: string
  studentId: string
  body: string
  tone: ObservationTone
  occurredAt?: Date
}): Promise<Observation> {
  return insert('observations', {
    classroom_id: opts.classroomId,
    student_id: opts.studentId,
    body: opts.body.trim(),
    tone: opts.tone,
    occurred_at: (opts.occurredAt ?? new Date()).toISOString(),
  })
}

export async function addStars(opts: {
  classroomId: string
  roundId: string
  amount: number
  reason?: string | null
}): Promise<string> {
  const amount = Math.max(1, Math.min(100, Math.round(opts.amount)))
  const ev = await insert('star_events', {
    classroom_id: opts.classroomId,
    round_id: opts.roundId,
    amount,
    reason: opts.reason?.trim() ? opts.reason.trim() : null,
    occurred_at: new Date().toISOString(),
  })
  return ev.id
}

export async function claimReward(opts: { classroomId: string; round: StarRound; reward: Reward }): Promise<string> {
  const claim = await insert('reward_claims', {
    classroom_id: opts.classroomId,
    round_id: opts.round.id,
    reward_id: opts.reward.id,
    reward_title: opts.reward.title,
    reward_icon: opts.reward.icon,
    stars_required: opts.reward.stars_required,
    claimed_at: new Date().toISOString(),
  })
  return claim.id
}

/** Sluit de huidige spaarronde af en start een nieuwe. */
export async function startNewRound(opts: {
  classroomId: string
  current: StarRound | null
  title: string
  target: number
}): Promise<StarRound> {
  if (opts.current) await update('star_rounds', opts.current.id, { completed_at: new Date().toISOString() })
  return insert('star_rounds', {
    classroom_id: opts.classroomId,
    title: opts.title.trim() || 'Nieuwe spaarronde',
    target: Math.max(1, Math.min(10000, Math.round(opts.target))),
    started_at: new Date().toISOString(),
    completed_at: null,
  })
}

/** Telt hoeveel registraties naar een gedraging verwijzen (voor waarschuwingen bij verwijderen). */
export async function countBehaviorUsage(behaviorId: string): Promise<number> {
  return getDb()
    .registrations.filter((r) => r.behavior_id === behaviorId && !r.deleted_at)
    .count()
}
