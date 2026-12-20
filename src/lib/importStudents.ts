/**
 * Inlezen van leerlingenlijsten uit CSV, Excel (.xlsx) of geplakte tekst.
 * Kolommen worden herkend op basis van gangbare (Nederlandse en Engelse)
 * kolomnamen; zonder kopregel wordt de eerste kolom als naam gebruikt.
 */

export interface ImportedStudent {
  first_name: string
  last_name: string | null
  start_date: string | null
  notes: string | null
}

const FIRST = ['voornaam', 'first name', 'firstname', 'roepnaam', 'given name']
const LAST = ['achternaam', 'familienaam', 'naam familie', 'last name', 'lastname', 'surname', 'family name']
const FULL = ['naam', 'leerling', 'volledige naam', 'name', 'full name', 'student']
const START = ['startdatum', 'start', 'datum', 'inschrijvingsdatum', 'start date']
const NOTES = ['opmerking', 'opmerkingen', 'notitie', 'notities', 'notes', 'note']

function norm(s: unknown): string {
  return String(s ?? '')
    .trim()
    .toLowerCase()
    .replace(/[_.:-]+/g, ' ')
    .replace(/\s+/g, ' ')
}

function findCol(header: string[], names: string[]): number {
  return header.findIndex((h) => names.includes(h))
}

function cell(v: unknown): string {
  if (v === null || v === undefined) return ''
  if (v instanceof Date) return v.toISOString().slice(0, 10)
  return String(v).trim()
}

/** Zet een datum in een gangbare notatie (dd/mm/jjjj, jjjj-mm-dd, Date) om naar jjjj-mm-dd. */
export function parseDate(v: unknown): string | null {
  if (v instanceof Date && !Number.isNaN(v.getTime())) {
    return `${v.getFullYear()}-${String(v.getMonth() + 1).padStart(2, '0')}-${String(v.getDate()).padStart(2, '0')}`
  }
  const s = cell(v)
  if (!s) return null
  let m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/)
  if (m) return `${m[1]}-${m[2].padStart(2, '0')}-${m[3].padStart(2, '0')}`
  m = s.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2,4})$/)
  if (m) {
    const y = m[3].length === 2 ? `20${m[3]}` : m[3]
    return `${y}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`
  }
  return null
}

/** Splitst "Emma Peeters" in voornaam en achternaam; "Peeters, Emma" wordt ook herkend. */
export function splitFullName(full: string): { first_name: string; last_name: string | null } {
  const s = full.trim().replace(/\s+/g, ' ')
  if (s.includes(',')) {
    const [last, first] = s.split(',').map((x) => x.trim())
    return { first_name: first || last, last_name: first ? last || null : null }
  }
  const idx = s.indexOf(' ')
  if (idx === -1) return { first_name: s, last_name: null }
  return { first_name: s.slice(0, idx), last_name: s.slice(idx + 1) }
}

export function rowsToStudents(rows: unknown[][]): ImportedStudent[] {
  const clean = rows.filter((r) => Array.isArray(r) && r.some((c) => cell(c) !== ''))
  if (clean.length === 0) return []
  const header = clean[0].map(norm)
  const iFirst = findCol(header, FIRST)
  const iLast = findCol(header, LAST)
  const iFull = findCol(header, FULL)
  const iStart = findCol(header, START)
  const iNotes = findCol(header, NOTES)
  const hasHeader = [iFirst, iLast, iFull, iStart, iNotes].some((i) => i >= 0)
  const body = hasHeader ? clean.slice(1) : clean
  const out: ImportedStudent[] = []
  if (!hasHeader) {
    // Geen herkenbare kopregel: per regel kolom 1 = voornaam en kolom 2 = achternaam,
    // of één kolom met de volledige naam.
    for (const r of body) {
      const a = cell(r[0])
      const b = cell(r[1])
      const split = b ? { first_name: a, last_name: b } : splitFullName(a)
      if (!split.first_name) continue
      out.push({ first_name: split.first_name.slice(0, 60), last_name: split.last_name?.slice(0, 80) ?? null, start_date: null, notes: null })
    }
    return out
  }
  for (const r of body) {
    let first = ''
    let last: string | null = null
    if (iFirst >= 0) {
      first = cell(r[iFirst])
      last = iLast >= 0 ? cell(r[iLast]) || null : null
    } else if (iFull >= 0) {
      const split = splitFullName(cell(r[iFull]))
      first = split.first_name
      last = iLast >= 0 ? cell(r[iLast]) || split.last_name : split.last_name
    } else if (iLast >= 0) {
      first = cell(r[0])
      last = cell(r[iLast]) || null
    }
    if (!first) continue
    out.push({
      first_name: first.slice(0, 60),
      last_name: last ? last.slice(0, 80) : null,
      start_date: iStart >= 0 ? parseDate(r[iStart]) : null,
      notes: iNotes >= 0 ? cell(r[iNotes]).slice(0, 4000) || null : null,
    })
  }
  return out
}

/** Eén leerling per regel ("Emma Peeters" of "Emma;Peeters" of tab-gescheiden). */
export function parsePastedList(text: string): ImportedStudent[] {
  const rows = text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean)
    .map((l) => (l.includes('\t') ? l.split('\t') : l.includes(';') ? l.split(';') : [l]))
  return rowsToStudents(rows)
}

export async function parseCsvFile(file: File): Promise<ImportedStudent[]> {
  const Papa = (await import('papaparse')).default
  const text = await file.text()
  const res = Papa.parse<string[]>(text.replace(/^\uFEFF/, ''), { skipEmptyLines: true })
  return rowsToStudents(res.data)
}

export async function parseExcelFile(file: File): Promise<ImportedStudent[]> {
  const { readSheet } = await import('read-excel-file/browser')
  const rows = (await readSheet(file)) as unknown[][]
  return rowsToStudents(rows)
}

export async function parseStudentFile(file: File): Promise<ImportedStudent[]> {
  const name = file.name.toLowerCase()
  if (name.endsWith('.xlsx')) return parseExcelFile(file)
  if (name.endsWith('.csv') || name.endsWith('.txt') || file.type.includes('csv') || file.type.startsWith('text/'))
    return parseCsvFile(file)
  throw new Error('Kies een .xlsx- of .csv-bestand. Oudere .xls-bestanden kan je in Excel opslaan als .xlsx.')
}
