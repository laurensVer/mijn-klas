import { describe, expect, it } from 'vitest'
import { parseDate, parsePastedList, rowsToStudents, splitFullName } from '../../src/lib/importStudents'

describe('rowsToStudents', () => {
  it('herkent Nederlandse kolomnamen', () => {
    const rows = [
      ['Voornaam', 'Achternaam', 'Startdatum', 'Opmerking'],
      ['Emma', 'Peeters', '01/09/2026', 'linkshandig'],
      ['Noah', '', '', ''],
      ['', '', '', ''],
    ]
    expect(rowsToStudents(rows)).toEqual([
      { first_name: 'Emma', last_name: 'Peeters', start_date: '2026-09-01', notes: 'linkshandig' },
      { first_name: 'Noah', last_name: null, start_date: null, notes: null },
    ])
  })
  it('splitst een kolom met volledige naam', () => {
    const rows = [['Naam'], ['Emma Van den Broeck'], ['Peeters, Noah']]
    expect(rowsToStudents(rows).map((s) => [s.first_name, s.last_name])).toEqual([
      ['Emma', 'Van den Broeck'],
      ['Noah', 'Peeters'],
    ])
  })
  it('werkt zonder kopregel met twee kolommen', () => {
    expect(rowsToStudents([['Emma', 'Peeters'], ['Lotte', 'Maes']]).map((s) => s.last_name)).toEqual(['Peeters', 'Maes'])
  })
  it('accepteert Excel-datums', () => {
    const rows = [['Voornaam', 'Startdatum'], ['Lena', new Date(2026, 8, 1)]]
    expect(rowsToStudents(rows)[0].start_date).toBe('2026-09-01')
  })
})

describe('parsePastedList', () => {
  it('één naam per regel, met tab of puntkomma', () => {
    const list = parsePastedList('Emma Peeters\nNoah\n\nLiam;Jacobs\nMila\tClaes')
    expect(list.map((s) => `${s.first_name}|${s.last_name ?? ''}`)).toEqual(['Emma|Peeters', 'Noah|', 'Liam|Jacobs', 'Mila|Claes'])
  })
})

describe('helpers', () => {
  it('parseDate', () => {
    expect(parseDate('2026-9-1')).toBe('2026-09-01')
    expect(parseDate('1.9.26')).toBe('2026-09-01')
    expect(parseDate('morgen')).toBeNull()
  })
  it('splitFullName', () => {
    expect(splitFullName('  Emma  ')).toEqual({ first_name: 'Emma', last_name: null })
  })
})
