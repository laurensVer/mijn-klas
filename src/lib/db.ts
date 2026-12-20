import Dexie, { type EntityTable } from 'dexie'
import type {
  Behavior,
  BehaviorCategory,
  Classroom,
  Observation,
  Registration,
  Reward,
  RewardClaim,
  StarEvent,
  StarRound,
  Student,
  TableName,
} from './types'

/** Een lokale wijziging die nog naar de server gestuurd moet worden. */
export interface OutboxEntry {
  seq?: number
  table: TableName
  id: string
  queued_at: string
}

/** Een wijziging die de server definitief weigerde (bv. ongeldige gegevens). */
export interface SyncFailure {
  seq?: number
  table: TableName
  id: string
  message: string
  failed_at: string
}

export interface MetaEntry {
  key: string
  value: unknown
}

export type MijnKlasDB = Dexie & {
  classrooms: EntityTable<Classroom, 'id'>
  students: EntityTable<Student, 'id'>
  behavior_categories: EntityTable<BehaviorCategory, 'id'>
  behaviors: EntityTable<Behavior, 'id'>
  registrations: EntityTable<Registration, 'id'>
  observations: EntityTable<Observation, 'id'>
  star_rounds: EntityTable<StarRound, 'id'>
  star_events: EntityTable<StarEvent, 'id'>
  rewards: EntityTable<Reward, 'id'>
  reward_claims: EntityTable<RewardClaim, 'id'>
  outbox: EntityTable<OutboxEntry, 'seq'>
  sync_failures: EntityTable<SyncFailure, 'seq'>
  meta: EntityTable<MetaEntry, 'key'>
}

function createDb(name: string): MijnKlasDB {
  const db = new Dexie(name) as MijnKlasDB
  db.version(1).stores({
    classrooms: 'id',
    students: 'id, classroom_id',
    behavior_categories: 'id, classroom_id',
    behaviors: 'id, classroom_id',
    registrations: 'id, classroom_id, student_id, batch_id, [classroom_id+occurred_at], [student_id+occurred_at]',
    observations: 'id, classroom_id, student_id, [classroom_id+occurred_at], [student_id+occurred_at]',
    star_rounds: 'id, classroom_id',
    star_events: 'id, classroom_id, round_id, [classroom_id+occurred_at]',
    rewards: 'id, classroom_id',
    reward_claims: 'id, classroom_id, round_id',
    outbox: '++seq, [table+id]',
    sync_failures: '++seq',
    meta: 'key',
  })
  return db
}

let current: MijnKlasDB | null = null

/**
 * Opent de lokale database voor een bepaalde gebruiker. Elke gebruiker krijgt
 * een eigen IndexedDB-database, zodat gegevens van verschillende accounts op
 * hetzelfde toestel nooit vermengd raken.
 */
export function openDb(scope: string): MijnKlasDB {
  const name = `mijn-klas-${scope}`
  if (current && current.name === name) return current
  current?.close()
  current = createDb(name)
  return current
}

export function getDb(): MijnKlasDB {
  if (!current) throw new Error('De lokale database is nog niet geopend.')
  return current
}

export function hasDb(): boolean {
  return current !== null
}

/** Sluit en wist de lokale database volledig (bv. bij afmelden). */
export async function destroyDb(scope?: string): Promise<void> {
  const name = scope ? `mijn-klas-${scope}` : current?.name
  if (current && (!scope || current.name === name)) {
    current.close()
    current = null
  }
  if (name) await Dexie.delete(name)
}

export async function getMeta<T>(key: string): Promise<T | undefined> {
  const row = await getDb().meta.get(key)
  return row?.value as T | undefined
}

export async function setMeta(key: string, value: unknown): Promise<void> {
  await getDb().meta.put({ key, value })
}
