import { getDb } from './db'
import { isOutboxEnabled, notifyLocalChange, nowIso } from './repo'
import { TABLES, type TableName } from './types'

/**
 * Volledige back-up van alle gegevens (JSON) en het terugzetten ervan.
 * Een back-up bevat persoonsgegevens van leerlingen: bewaar hem veilig.
 */

export interface BackupFile {
  app: 'mijn-klas'
  version: 1
  exported_at: string
  tables: Partial<Record<TableName, Record<string, unknown>[]>>
}

export async function createBackup(): Promise<BackupFile> {
  const db = getDb()
  const tables: BackupFile['tables'] = {}
  for (const t of TABLES) {
    const rows = (await db.table(t).toArray()) as Record<string, unknown>[]
    tables[t] = rows
      .filter((r) => !r.deleted_at)
      .map((r) => {
        const copy = { ...r }
        delete copy.server_updated_at
        return copy
      })
  }
  return { app: 'mijn-klas', version: 1, exported_at: new Date().toISOString(), tables }
}

export function parseBackup(text: string): BackupFile {
  let data: unknown
  try {
    data = JSON.parse(text)
  } catch {
    throw new Error('Dit is geen geldig back-upbestand (JSON).')
  }
  const b = data as BackupFile
  if (!b || b.app !== 'mijn-klas' || b.version !== 1 || typeof b.tables !== 'object') {
    throw new Error('Dit bestand is geen back-up van Mijn Klas.')
  }
  for (const [t, rows] of Object.entries(b.tables)) {
    if (!TABLES.includes(t as TableName) || !Array.isArray(rows)) throw new Error(`Onbekend onderdeel in back-up: ${t}`)
    for (const r of rows) {
      if (!r || typeof r !== 'object' || typeof (r as { id?: unknown }).id !== 'string')
        throw new Error('De back-up bevat ongeldige gegevens.')
    }
  }
  return b
}

/**
 * Zet een back-up terug. Bestaande rijen met hetzelfde id worden overschreven,
 * andere gegevens blijven behouden. Alles wordt daarna gesynchroniseerd.
 */
export async function restoreBackup(b: BackupFile): Promise<number> {
  const db = getDb()
  const ts = nowIso()
  let count = 0
  await db.transaction('rw', [...TABLES, 'outbox'], async () => {
    for (const t of TABLES) {
      const rows = (b.tables[t] ?? []).map((r) => ({ ...r, updated_at: ts, deleted_at: null, server_updated_at: null }) as Record<string, unknown>)
      if (rows.length === 0) continue
      await db.table(t).bulkPut(rows)
      if (isOutboxEnabled()) {
        await db.outbox.bulkAdd(rows.map((r) => ({ table: t, id: r.id as string, queued_at: ts })))
      }
      count += rows.length
    }
  })
  notifyLocalChange()
  return count
}
