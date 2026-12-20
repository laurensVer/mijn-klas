import type { SupabaseClient } from '@supabase/supabase-js'
import { getDb, getMeta, setMeta, type OutboxEntry } from './db'
import { onLocalChange } from './repo'
import { TABLES, type TableName } from './types'

/**
 * Synchronisatiemotor (local-first).
 *
 *  push: stuurt de outbox in volgorde naar Supabase (idempotente upserts).
 *  pull: haalt per tabel alle rijen op die gewijzigd zijn sinds de laatste
 *        cursor (server_updated_at) en zet ze in de lokale database, behalve
 *        rijen met lokale wijzigingen die nog niet verstuurd zijn.
 *
 * De motor draait na elke lokale wijziging (met korte vertraging), bij het
 * terugkeren van de verbinding, wanneer de app terug in beeld komt en
 * periodiek op de achtergrond.
 */

export type SyncState = 'idle' | 'syncing' | 'offline' | 'error'

export interface SyncStatus {
  state: SyncState
  pending: number
  failures: number
  lastSyncedAt: string | null
  lastError: string | null
}

const PAGE_SIZE = 1000
const PUSH_BATCH = 200
const PUSH_DEBOUNCE_MS = 600
const PERIODIC_MS = 60_000

/** Velden die enkel lokaal of enkel op de server bestaan en niet gepusht worden. */
const SERVER_ONLY = new Set(['server_updated_at', 'owner_id'])

function toServerRow(row: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = {}
  for (const [k, v] of Object.entries(row)) if (!SERVER_ONLY.has(k)) out[k] = v
  return out
}

/** Normaliseert tijdstempels van Postgres naar de ISO-notatie die de app overal gebruikt. */
const TIMESTAMP_FIELDS = [
  'created_at',
  'updated_at',
  'deleted_at',
  'occurred_at',
  'started_at',
  'completed_at',
  'claimed_at',
] as const

export function fromServerRow(row: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = { ...row }
  delete out.owner_id
  for (const f of TIMESTAMP_FIELDS) {
    const v = out[f]
    if (typeof v === 'string') out[f] = new Date(v).toISOString()
  }
  return out
}

function isNetworkError(err: unknown): boolean {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return true
  const msg = String((err as { message?: string })?.message ?? err ?? '')
  return /fetch|network|Failed to fetch|NetworkError|Load failed|timeout/i.test(msg)
}

export class SyncEngine {
  private client: SupabaseClient
  private running = false
  private again = false
  private timer: ReturnType<typeof setTimeout> | null = null
  private interval: ReturnType<typeof setInterval> | null = null
  private unsubs: (() => void)[] = []
  private listeners = new Set<(s: SyncStatus) => void>()
  private status: SyncStatus = { state: 'idle', pending: 0, failures: 0, lastSyncedAt: null, lastError: null }

  constructor(client: SupabaseClient) {
    this.client = client
  }

  start(): void {
    this.unsubs.push(onLocalChange(() => this.schedule()))
    const onOnline = () => this.schedule(0)
    const onVisible = () => {
      if (document.visibilityState === 'visible') this.schedule(0)
    }
    window.addEventListener('online', onOnline)
    window.addEventListener('offline', () => this.refreshStatus())
    document.addEventListener('visibilitychange', onVisible)
    this.unsubs.push(() => window.removeEventListener('online', onOnline))
    this.unsubs.push(() => document.removeEventListener('visibilitychange', onVisible))
    this.interval = setInterval(() => this.schedule(0), PERIODIC_MS)
    void getMeta<string>('lastSyncedAt').then((v) => {
      this.status.lastSyncedAt = v ?? null
      void this.refreshStatus()
    })
  }

  stop(): void {
    for (const u of this.unsubs) u()
    this.unsubs = []
    if (this.timer) clearTimeout(this.timer)
    if (this.interval) clearInterval(this.interval)
    this.timer = null
    this.interval = null
  }

  subscribe(fn: (s: SyncStatus) => void): () => void {
    this.listeners.add(fn)
    fn(this.status)
    return () => this.listeners.delete(fn)
  }

  getStatus(): SyncStatus {
    return this.status
  }

  private emit(patch: Partial<SyncStatus>): void {
    this.status = { ...this.status, ...patch }
    for (const l of this.listeners) l(this.status)
  }

  async refreshStatus(): Promise<void> {
    const db = getDb()
    const [pending, failures] = await Promise.all([db.outbox.count(), db.sync_failures.count()])
    const offline = typeof navigator !== 'undefined' && navigator.onLine === false
    this.emit({
      pending,
      failures,
      state: this.running ? 'syncing' : offline ? 'offline' : this.status.state === 'offline' ? 'idle' : this.status.state,
    })
  }

  schedule(delay = PUSH_DEBOUNCE_MS): void {
    if (this.timer) clearTimeout(this.timer)
    void this.refreshStatus()
    this.timer = setTimeout(() => {
      this.timer = null
      void this.syncNow()
    }, delay)
  }

  /** Voert onmiddellijk een volledige synchronisatie uit (push + pull). */
  async syncNow(): Promise<boolean> {
    if (this.running) {
      this.again = true
      return false
    }
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      await this.refreshStatus()
      this.emit({ state: 'offline' })
      return false
    }
    this.running = true
    this.emit({ state: 'syncing' })
    let ok = true
    try {
      await this.push()
      await this.pull()
      const ts = new Date().toISOString()
      await setMeta('lastSyncedAt', ts)
      this.emit({ lastSyncedAt: ts, lastError: null })
    } catch (err) {
      ok = false
      const offline = isNetworkError(err)
      this.emit({
        state: offline ? 'offline' : 'error',
        lastError: offline ? null : String((err as Error)?.message ?? err),
      })
    } finally {
      this.running = false
      await this.refreshStatus()
      if (ok) this.emit({ state: 'idle' })
      if (this.again) {
        this.again = false
        this.schedule(0)
      }
    }
    return ok
  }

  /** Stuurt alle lokale wijzigingen naar de server. */
  async push(): Promise<void> {
    const db = getDb()
    for (;;) {
      const entries = await db.outbox.orderBy('seq').limit(PUSH_BATCH).toArray()
      if (entries.length === 0) return
      // Groepeer per tabel, met ouders vóór kinderen.
      const byTable = new Map<TableName, OutboxEntry[]>()
      for (const e of entries) {
        const list = byTable.get(e.table) ?? []
        list.push(e)
        byTable.set(e.table, list)
      }
      for (const table of TABLES) {
        const list = byTable.get(table)
        if (!list) continue
        await this.pushTable(table, list)
      }
    }
  }

  private async pushTable(table: TableName, entries: OutboxEntry[]): Promise<void> {
    const db = getDb()
    const ids = [...new Set(entries.map((e) => e.id))]
    const rows = (await db.table(table).bulkGet(ids)).filter(Boolean) as Record<string, unknown>[]
    const seqs = entries.map((e) => e.seq!)
    if (rows.length > 0) {
      const { error } = await this.client.from(table).upsert(rows.map(toServerRow), { onConflict: 'id' })
      if (error) {
        if (isNetworkError(error) || !error.code) throw error
        // De server weigerde de batch: probeer rij per rij, zodat één foute rij
        // de andere wijzigingen niet blokkeert.
        await this.pushRowByRow(table, entries)
        return
      }
    }
    await db.outbox.bulkDelete(seqs)
  }

  private async pushRowByRow(table: TableName, entries: OutboxEntry[]): Promise<void> {
    const db = getDb()
    for (const entry of entries) {
      const row = (await db.table(table).get(entry.id)) as Record<string, unknown> | undefined
      if (row) {
        const { error } = await this.client.from(table).upsert(toServerRow(row), { onConflict: 'id' })
        if (error) {
          if (isNetworkError(error) || !error.code) throw error
          await db.sync_failures.add({
            table,
            id: entry.id,
            message: `${error.code}: ${error.message}`,
            failed_at: new Date().toISOString(),
          })
        }
      }
      await db.outbox.delete(entry.seq!)
    }
  }

  /** Haalt alle wijzigingen van de server op sinds de vorige synchronisatie. */
  async pull(): Promise<void> {
    for (const table of TABLES) await this.pullTable(table)
  }

  private async pullTable(table: TableName): Promise<void> {
    const db = getDb()
    const cursorKey = `cursor:${table}`
    let cursor = (await getMeta<string>(cursorKey)) ?? null
    for (;;) {
      let q = this.client.from(table).select('*').order('server_updated_at', { ascending: true }).limit(PAGE_SIZE)
      if (cursor) q = q.gt('server_updated_at', cursor)
      const { data, error } = await q
      if (error) throw error
      if (!data || data.length === 0) return
      await db.transaction('rw', [table, 'outbox', 'meta'], async () => {
        const ids = data.map((r) => r.id as string)
        const pending = new Set(
          (await db.outbox.where('[table+id]').anyOf(ids.map((id) => [table, id])).toArray()).map((e) => e.id),
        )
        const incoming = data.filter((r) => !pending.has(r.id as string)).map(fromServerRow)
        if (incoming.length) await db.table(table).bulkPut(incoming)
        cursor = data[data.length - 1].server_updated_at as string
        await db.meta.put({ key: cursorKey, value: cursor })
      })
      if (data.length < PAGE_SIZE) return
    }
  }
}
