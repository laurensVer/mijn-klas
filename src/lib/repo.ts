import { getDb, type OutboxEntry } from './db'
import { SCRUB_FIELDS, type SyncFields, type TableMap, type TableName } from './types'

/**
 * Schrijflaag van de app. Alle wijzigingen gaan eerst naar de lokale database
 * (onmiddellijk zichtbaar, werkt ook offline) en komen tegelijk in de "outbox"
 * terecht. De synchronisatiemotor stuurt de outbox daarna naar Supabase.
 */

export type NewRow<T extends SyncFields> = Omit<T, keyof SyncFields> & { id?: string; created_at?: string }
export type Patch<T extends SyncFields> = Partial<Omit<T, keyof SyncFields>>

type Listener = () => void
const listeners = new Set<Listener>()
let outboxEnabled = false

/** Zet het bijhouden van te synchroniseren wijzigingen aan (cloudmodus). */
export function setOutboxEnabled(enabled: boolean): void {
  outboxEnabled = enabled
}

export function isOutboxEnabled(): boolean {
  return outboxEnabled
}

/** Meldt een lokale wijziging die buiten deze module gebeurde (bv. back-up terugzetten). */
export function notifyLocalChange(): void {
  emitChange()
}

/** Wordt opgeroepen na elke lokale wijziging (de sync-motor luistert hierop). */
export function onLocalChange(listener: Listener): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

function emitChange(): void {
  for (const l of listeners) l()
}

export function nowIso(): string {
  return new Date().toISOString()
}

export function newId(): string {
  const c: Crypto = globalThis.crypto
  if (typeof c.randomUUID === 'function') return c.randomUUID()
  // Terugvaloptie voor oudere browsers (RFC 4122 v4).
  const b = c.getRandomValues(new Uint8Array(16))
  b[6] = (b[6] & 0x0f) | 0x40
  b[8] = (b[8] & 0x3f) | 0x80
  const h = Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('')
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`
}

function queue(table: TableName, ids: string[]): Promise<unknown> | undefined {
  if (!outboxEnabled || ids.length === 0) return undefined
  const ts = nowIso()
  const entries: OutboxEntry[] = ids.map((id) => ({ table, id, queued_at: ts }))
  return getDb().outbox.bulkAdd(entries)
}

function tableOf<K extends TableName>(table: K) {
  // Dexie-tabellen zijn generiek; de cast blijft beperkt tot deze plek.
  return getDb().table<TableMap[K], string>(table)
}

const ALL_DATA_TABLES = (): string[] => [
  'classrooms',
  'students',
  'behavior_categories',
  'behaviors',
  'registrations',
  'observations',
  'star_rounds',
  'star_events',
  'rewards',
  'reward_claims',
  'outbox',
]

export async function insertMany<K extends TableName>(table: K, rows: NewRow<TableMap[K]>[]): Promise<TableMap[K][]> {
  if (rows.length === 0) return []
  const ts = nowIso()
  const full = rows.map(
    (r) =>
      ({
        ...r,
        id: r.id ?? newId(),
        created_at: r.created_at ?? ts,
        updated_at: ts,
        deleted_at: null,
        server_updated_at: null,
      }) as unknown as TableMap[K],
  )
  const db = getDb()
  await db.transaction('rw', [table, 'outbox'], async () => {
    await tableOf(table).bulkPut(full)
    await queue(
      table,
      full.map((r) => r.id),
    )
  })
  emitChange()
  return full
}

export async function insert<K extends TableName>(table: K, row: NewRow<TableMap[K]>): Promise<TableMap[K]> {
  const [created] = await insertMany(table, [row])
  return created
}

export async function update<K extends TableName>(table: K, id: string, patch: Patch<TableMap[K]>): Promise<void> {
  await updateMany(table, [id], patch)
}

export async function updateMany<K extends TableName>(table: K, ids: string[], patch: Patch<TableMap[K]>): Promise<void> {
  if (ids.length === 0) return
  const db = getDb()
  const ts = nowIso()
  await db.transaction('rw', [table, 'outbox'], async () => {
    const t = tableOf(table)
    const existing = (await t.bulkGet(ids)).filter((r): r is TableMap[K] => !!r)
    const next = existing.map((r) => ({ ...r, ...patch, updated_at: ts }))
    await t.bulkPut(next)
    await queue(
      table,
      next.map((r) => r.id),
    )
  })
  emitChange()
}

/**
 * Verwijdert rijen: ze worden gemarkeerd als verwijderd en alle vrije tekst en
 * persoonsgegevens worden gewist. De server ruimt deze lege rijen later op.
 */
export async function softDeleteMany<K extends TableName>(table: K, ids: string[]): Promise<void> {
  if (ids.length === 0) return
  const scrub = SCRUB_FIELDS[table] as Patch<TableMap[K]>
  const db = getDb()
  const ts = nowIso()
  await db.transaction('rw', [table, 'outbox'], async () => {
    const t = tableOf(table)
    const existing = (await t.bulkGet(ids)).filter((r): r is TableMap[K] => !!r)
    const next = existing.map((r) => ({ ...r, ...scrub, updated_at: ts, deleted_at: ts }))
    await t.bulkPut(next)
    await queue(
      table,
      next.map((r) => r.id),
    )
  })
  emitChange()
}

export async function softDelete<K extends TableName>(table: K, id: string): Promise<void> {
  await softDeleteMany(table, [id])
}

/** Verwijdert een leerling samen met al zijn of haar registraties en observaties. */
export async function deleteStudentsCompletely(studentIds: string[]): Promise<void> {
  if (studentIds.length === 0) return
  const db = getDb()
  const regIds = await db.registrations.where('student_id').anyOf(studentIds).primaryKeys()
  const obsIds = await db.observations.where('student_id').anyOf(studentIds).primaryKeys()
  await softDeleteMany('registrations', regIds)
  await softDeleteMany('observations', obsIds)
  await softDeleteMany('students', studentIds)
}

/** Wist alle lokale gegevens in één transactie (bv. na "alles verwijderen"). */
export async function clearLocalData(): Promise<void> {
  const db = getDb()
  await db.transaction('rw', ALL_DATA_TABLES(), async () => {
    for (const name of ALL_DATA_TABLES()) await db.table(name).clear()
  })
  await db.meta.clear()
  await db.sync_failures.clear()
  emitChange()
}

export function isLive<T extends SyncFields>(row: T | undefined | null): row is T {
  return !!row && !row.deleted_at
}

export function live<T extends SyncFields>(rows: T[]): T[] {
  return rows.filter((r) => !r.deleted_at)
}

/** Geeft de inhoud van een rij zonder synchronisatievelden (om ze opnieuw aan te maken). */
export function contentOf<T extends SyncFields>(row: T): NewRow<T> {
  const copy = { ...row } as Record<string, unknown>
  for (const k of ['id', 'created_at', 'updated_at', 'deleted_at', 'server_updated_at']) delete copy[k]
  return copy as NewRow<T>
}
