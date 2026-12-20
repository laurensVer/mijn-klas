import { format } from 'date-fns'
import { nl } from 'date-fns/locale'
import { describeRange, fmt } from './dates'
import { downloadBlob, slug } from './download'
import { progressRows, type ReportData } from './reports'

/**
 * Export van rapporten naar PDF, Excel (.xlsx) en CSV. De zware bibliotheken
 * worden pas geladen wanneer de leerkracht effectief exporteert.
 */

function baseName(r: ReportData): string {
  const who = r.student ? r.student.first_name : r.classroom.name
  return `mijn-klas-${slug(r.kind === 'student' ? 'leerlingrapport' : 'klasrapport')}-${slug(who)}-${format(r.range.from, 'yyyyMMdd')}-${format(r.range.to, 'yyyyMMdd')}`
}

const signed = (n: number) => (n > 0 ? `+${n}` : n < 0 ? `-${Math.abs(n)}` : '0')

/** Tekens die de standaard-PDF-lettertypes niet kennen vervangen. */
function pdfText(s: string): string {
  return s
    .replace(/[\u2212\u2013\u2014]/g, '-')
    .replace(/[\u2605\u2606]/g, '*')
    .replace(/[\u25B2]/g, '+')
    .replace(/[\u25BC]/g, '-')
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/\u2026/g, '...')
    .replace(/[^\x20-\x7E\u00A0-\u00FF\n]/g, '')
}

// ------------------------------------------------------------------- CSV

function csvCell(v: unknown): string {
  const s = v === null || v === undefined ? '' : String(v)
  // Bescherming tegen formule-injectie in Excel.
  const safe = /^[=+\-@\t\r]/.test(s) && !/^[-+]?\d+([.,]\d+)?$/.test(s) ? `'${s}` : s
  return /[";\n\r]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe
}

export function registrationsCsv(r: ReportData, includeNotes: boolean): string {
  const header = ['Datum', 'Tijd', 'Leerling', 'Gedraging', 'Soort', 'Punten', ...(includeNotes ? ['Opmerking'] : [])]
  const lines = [header.map(csvCell).join(';')]
  for (const reg of r.registrations) {
    const d = new Date(reg.occurred_at)
    lines.push(
      [
        format(d, 'dd/MM/yyyy'),
        format(d, 'HH:mm'),
        r.studentNames.get(reg.student_id) ?? '',
        reg.behavior_name,
        reg.polarity === 'positive' ? 'Positief' : 'Aandachtspunt',
        reg.points,
        ...(includeNotes ? [reg.note ?? ''] : []),
      ]
        .map(csvCell)
        .join(';'),
    )
  }
  // BOM zodat Excel de accenten correct toont; puntkomma voor Belgische/Nederlandse Excel.
  return '\uFEFF' + lines.join('\r\n')
}

export function exportCsv(r: ReportData, includeNotes: boolean): void {
  downloadBlob(new Blob([registrationsCsv(r, includeNotes)], { type: 'text/csv;charset=utf-8' }), `${baseName(r)}.csv`)
}

// ----------------------------------------------------------------- Excel

export async function exportExcel(r: ReportData, includeNotes: boolean): Promise<void> {
  const { default: writeXlsxFile } = await import('write-excel-file/browser')
  type Cell = { value: string | number | Date | null; fontWeight?: 'bold'; type?: unknown; format?: string } | null
  const head = (labels: string[]): Cell[] => labels.map((l) => ({ value: l, fontWeight: 'bold' }))

  const overview: Cell[][] = [
    [{ value: r.title, fontWeight: 'bold' }],
    [{ value: `Klas: ${r.classroom.name}` }],
    [{ value: `Periode: ${describeRange(r.range)}` }],
    [{ value: `Gemaakt op ${fmt.dateTime(r.generatedAt)}` }],
    [],
    head(['Kerncijfer', 'Waarde']),
    [{ value: 'Registraties' }, { value: r.summary.total }],
    [{ value: 'Positieve registraties' }, { value: r.summary.positiveCount }],
    [{ value: 'Aandachtspunten' }, { value: r.summary.negativeCount }],
    [{ value: 'Positieve punten' }, { value: r.summary.positivePoints }],
    [{ value: 'Negatieve punten' }, { value: -r.summary.negativePoints }],
    [{ value: 'Netto score' }, { value: r.summary.net }],
    [],
    head(['Leerling', 'Positief (aantal)', 'Positieve punten', 'Aandachtspunten (aantal)', 'Negatieve punten', 'Netto', 'Netto vorige periode', 'Verschil']),
    ...r.rows.map((row) => [
      { value: r.studentNames.get(row.student.id) ?? row.student.first_name },
      { value: row.summary.positiveCount },
      { value: row.summary.positivePoints },
      { value: row.summary.negativeCount },
      { value: -row.summary.negativePoints },
      { value: row.summary.net },
      { value: row.previous.net },
      { value: row.delta },
    ]),
  ]

  const details: Cell[][] = [
    head(['Datum', 'Leerling', 'Gedraging', 'Soort', 'Punten', ...(includeNotes ? ['Opmerking'] : [])]),
    ...r.registrations.map((reg) => [
      { value: new Date(reg.occurred_at), type: Date, format: 'dd/mm/yyyy hh:mm' },
      { value: r.studentNames.get(reg.student_id) ?? '' },
      { value: reg.behavior_name },
      { value: reg.polarity === 'positive' ? 'Positief' : 'Aandachtspunt' },
      { value: reg.points },
      ...(includeNotes ? [{ value: reg.note ?? '' }] : []),
    ]),
  ]

  const behaviors: Cell[][] = [
    head(['Gedraging', 'Soort', 'Aantal keer', 'Punten']),
    ...[...r.topPositive, ...r.topNegative].map((b) => [
      { value: b.name },
      { value: b.polarity === 'positive' ? 'Positief' : 'Aandachtspunt' },
      { value: b.count },
      { value: b.points },
    ]),
  ]

  const sheets: { data: Cell[][]; sheet: string; columns?: { width: number }[] }[] = [
    { data: overview, sheet: 'Overzicht', columns: [{ width: 30 }, { width: 16 }, { width: 16 }, { width: 22 }, { width: 16 }, { width: 10 }, { width: 20 }, { width: 10 }] },
    { data: details, sheet: 'Registraties', columns: [{ width: 18 }, { width: 24 }, { width: 34 }, { width: 14 }, { width: 8 }, { width: 50 }] },
    { data: behaviors, sheet: 'Gedragingen', columns: [{ width: 34 }, { width: 14 }, { width: 12 }, { width: 10 }] },
  ]
  if (r.kind === 'student' && includeNotes && r.observations.length) {
    sheets.push({
      sheet: 'Observaties',
      columns: [{ width: 18 }, { width: 80 }],
      data: [
        head(['Datum', 'Observatie']),
        ...r.observations.map((o) => [{ value: new Date(o.occurred_at), type: Date, format: 'dd/mm/yyyy hh:mm' }, { value: o.body }]),
      ],
    })
  }
  const blob = await writeXlsxFile(sheets as never).toBlob()
  downloadBlob(blob, `${baseName(r)}.xlsx`)
}

// ------------------------------------------------------------------- PDF

export async function exportPdf(
  r: ReportData,
  opts: { includeNotes: boolean; includeObservations: boolean; teacherName?: string; schoolName?: string },
): Promise<void> {
  const [{ jsPDF }, { autoTable }] = await Promise.all([import('jspdf'), import('jspdf-autotable')])
  const doc = new jsPDF({ unit: 'mm', format: 'a4' })
  const W = doc.internal.pageSize.getWidth()
  const M = 16
  const brand: [number, number, number] = [91, 91, 214]
  const green: [number, number, number] = [5, 150, 105]
  const orange: [number, number, number] = [234, 88, 12]
  const ink: [number, number, number] = [30, 41, 59]
  const muted: [number, number, number] = [100, 116, 139]
  type Doc = typeof doc & { lastAutoTable?: { finalY: number } }
  const lastY = () => ((doc as Doc).lastAutoTable?.finalY ?? 0) + 8

  // Kop
  doc.setFillColor(...brand)
  doc.rect(0, 0, W, 30, 'F')
  doc.setTextColor(255, 255, 255)
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(18)
  doc.text(pdfText(r.title), M, 14)
  doc.setFont('helvetica', 'normal')
  doc.setFontSize(10)
  const sub = [r.classroom.name, opts.schoolName, opts.teacherName].filter(Boolean).join('  |  ')
  doc.text(pdfText(sub), M, 21)
  doc.text(pdfText(`Periode: ${describeRange(r.range)}`), M, 26)

  let y = 40
  doc.setTextColor(...ink)

  // Kerncijfers als tegels
  const tiles: [string, string, [number, number, number]][] = [
    ['Registraties', String(r.summary.total), brand],
    ['Positief', String(r.summary.positiveCount), green],
    ['Aandachtspunten', String(r.summary.negativeCount), orange],
    ['Netto score', signed(r.summary.net), brand],
  ]
  const tw = (W - 2 * M - 9) / 4
  tiles.forEach(([label, value, color], i) => {
    const x = M + i * (tw + 3)
    doc.setFillColor(245, 246, 251)
    doc.roundedRect(x, y, tw, 20, 3, 3, 'F')
    doc.setFontSize(8.5)
    doc.setTextColor(...muted)
    doc.text(label, x + 4, y + 7)
    doc.setFontSize(16)
    doc.setFont('helvetica', 'bold')
    doc.setTextColor(...color)
    doc.text(value, x + 4, y + 16)
    doc.setFont('helvetica', 'normal')
  })
  y += 28

  // Eenvoudige staafgrafiek (positief boven, aandachtspunten onder de nullijn)
  if (r.series.length > 1 && r.summary.total > 0) {
    doc.setFontSize(11)
    doc.setFont('helvetica', 'bold')
    doc.setTextColor(...ink)
    doc.text('Evolutie', M, y)
    doc.setFont('helvetica', 'normal')
    doc.setFontSize(8)
    doc.setFillColor(...green)
    doc.rect(M + 22, y - 2.6, 2.6, 2.6, 'F')
    doc.setTextColor(...muted)
    doc.text('positief', M + 26, y)
    doc.setFillColor(...orange)
    doc.rect(M + 40, y - 2.6, 2.6, 2.6, 'F')
    doc.text('aandachtspunten', M + 44, y)
    y += 4
    const chartH = 38
    const maxPos = Math.max(1, ...r.series.map((p) => p.positive))
    const maxNeg = Math.max(1, ...r.series.map((p) => p.negative))
    const zeroY = y + chartH * (maxPos / (maxPos + maxNeg))
    const n = r.series.length
    const slot = (W - 2 * M) / n
    const bw = Math.max(0.8, Math.min(6, slot * 0.6))
    doc.setDrawColor(203, 213, 225)
    doc.line(M, zeroY, W - M, zeroY)
    r.series.forEach((p, i) => {
      const x = M + i * slot + (slot - bw) / 2
      const hp = (p.positive / (maxPos + maxNeg)) * chartH
      const hn = (p.negative / (maxPos + maxNeg)) * chartH
      if (hp > 0) {
        doc.setFillColor(...green)
        doc.rect(x, zeroY - hp, bw, hp, 'F')
      }
      if (hn > 0) {
        doc.setFillColor(...orange)
        doc.rect(x, zeroY + 0.4, bw, hn, 'F')
      }
    })
    doc.setFontSize(7)
    doc.setTextColor(...muted)
    const labelFmt = r.bucket === 'month' ? 'MMM yy' : 'd/M'
    const step = Math.ceil(n / 10)
    r.series.forEach((p, i) => {
      if (i % step === 0) doc.text(format(p.date, labelFmt, { locale: nl }), M + i * slot + slot / 2, y + chartH + 4, { align: 'center' })
    })
    y += chartH + 10
  }

  const tableStyles = {
    styles: { font: 'helvetica', fontSize: 9, cellPadding: 2, textColor: ink, lineColor: [226, 232, 240] as [number, number, number] },
    headStyles: { fillColor: [240, 240, 254] as [number, number, number], textColor: [52, 51, 116] as [number, number, number], fontStyle: 'bold' as const },
    alternateRowStyles: { fillColor: [250, 251, 253] as [number, number, number] },
    margin: { left: M, right: M },
  }

  // Meest voorkomende gedragingen
  const behaviorRows = [
    ...r.topPositive.map((b) => [pdfText(b.name), 'Positief', String(b.count), signed(b.points)]),
    ...r.topNegative.map((b) => [pdfText(b.name), 'Aandachtspunt', String(b.count), signed(b.points)]),
  ]
  if (behaviorRows.length) {
    autoTable(doc, {
      ...tableStyles,
      startY: y,
      head: [['Meest voorkomende gedragingen', 'Soort', 'Aantal', 'Punten']],
      body: behaviorRows,
      columnStyles: { 2: { halign: 'right' }, 3: { halign: 'right' } },
    })
    y = lastY()
  }

  if (r.kind === 'class') {
    autoTable(doc, {
      ...tableStyles,
      startY: y,
      head: [['Leerling', 'Positief', 'Aandachtsp.', 'Netto', 'Vorige periode', 'Verschil']],
      body: r.rows.map((row) => [
        pdfText(r.studentNames.get(row.student.id) ?? row.student.first_name),
        `${row.summary.positiveCount} (${signed(row.summary.positivePoints)})`,
        `${row.summary.negativeCount} (${row.summary.negativePoints ? `-${row.summary.negativePoints}` : '0'})`,
        signed(row.summary.net),
        signed(row.previous.net),
        signed(row.delta),
      ]),
      columnStyles: { 1: { halign: 'right' }, 2: { halign: 'right' }, 3: { halign: 'right', fontStyle: 'bold' }, 4: { halign: 'right' }, 5: { halign: 'right' } },
    })
    y = lastY()
    const prog = progressRows(r)
    if (prog.length) {
      autoTable(doc, {
        ...tableStyles,
        startY: y,
        head: [['Vooruitgang t.o.v. vorige periode', 'Verschil netto score']],
        body: prog.map((p) => [pdfText(r.studentNames.get(p.student.id) ?? ''), signed(p.delta)]),
        columnStyles: { 1: { halign: 'right' } },
      })
      y = lastY()
    }
    if (r.stars.length || r.claims.length) {
      autoTable(doc, {
        ...tableStyles,
        startY: y,
        head: [['Klasbeloning', 'Datum', 'Sterren']],
        body: [
          ...r.stars.map((s) => [pdfText(s.reason ?? 'Klasprestatie'), fmt.date(s.occurred_at), `+${s.amount}`]),
          ...r.claims.map((c) => [pdfText(`Beloning behaald: ${c.reward_title}`), fmt.date(c.claimed_at), String(c.stars_required)]),
        ],
        columnStyles: { 2: { halign: 'right' } },
      })
      y = lastY()
    }
  } else {
    autoTable(doc, {
      ...tableStyles,
      startY: y,
      head: [['Datum', 'Gedraging', 'Punten', ...(opts.includeNotes ? ['Opmerking'] : [])]],
      body: r.registrations.map((reg) => [
        format(new Date(reg.occurred_at), 'dd/MM/yyyy HH:mm'),
        pdfText(reg.behavior_name),
        signed(reg.points),
        ...(opts.includeNotes ? [pdfText(reg.note ?? '')] : []),
      ]),
      columnStyles: { 2: { halign: 'right' } },
    })
    y = lastY()
    if (opts.includeObservations && r.observations.length) {
      autoTable(doc, {
        ...tableStyles,
        startY: y,
        head: [['Datum', 'Observatie']],
        body: r.observations.map((o) => [format(new Date(o.occurred_at), 'dd/MM/yyyy HH:mm'), pdfText(o.body)]),
        columnStyles: { 0: { cellWidth: 32 } },
      })
    }
  }

  // Voettekst op elke pagina
  const pages = doc.getNumberOfPages()
  for (let i = 1; i <= pages; i++) {
    doc.setPage(i)
    doc.setFontSize(8)
    doc.setTextColor(...muted)
    const h = doc.internal.pageSize.getHeight()
    doc.text(pdfText(`Mijn Klas – vertrouwelijk, enkel voor intern gebruik – ${fmt.dateTime(r.generatedAt)}`), M, h - 8)
    doc.text(`${i} / ${pages}`, W - M, h - 8, { align: 'right' })
  }

  downloadBlob(doc.output('blob'), `${baseName(r)}.pdf`)
}
