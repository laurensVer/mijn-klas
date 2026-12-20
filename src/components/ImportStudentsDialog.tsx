import { ClipboardPaste, FileSpreadsheet, Upload } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { colorForText } from '../lib/colors'
import { fmt } from '../lib/dates'
import { useStudents } from '../lib/hooks'
import { parsePastedList, parseStudentFile, type ImportedStudent } from '../lib/importStudents'
import { insertMany } from '../lib/repo'
import { useActiveClassroom } from '../state/classroom'
import { useFeedback } from '../state/feedback'
import { Modal } from './Modal'
import { Button, Segmented, Textarea, cx } from './ui'

type Source = 'file' | 'paste'

export function ImportStudentsDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { classroom } = useActiveClassroom()
  const existing = useStudents(classroom.id, { includeArchived: true })
  const { toast } = useFeedback()
  const fileRef = useRef<HTMLInputElement>(null)
  const [source, setSource] = useState<Source>('file')
  const [rows, setRows] = useState<ImportedStudent[]>([])
  const [checked, setChecked] = useState<Set<number>>(new Set())
  const [paste, setPaste] = useState('')
  const [fileName, setFileName] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    if (!open) return
    setRows([])
    setChecked(new Set())
    setPaste('')
    setFileName(null)
    setError(null)
  }, [open])

  const existingNames = useMemo(
    () => new Set((existing ?? []).map((s) => `${s.first_name} ${s.last_name ?? ''}`.trim().toLowerCase())),
    [existing],
  )
  const isDuplicate = (r: ImportedStudent) => existingNames.has(`${r.first_name} ${r.last_name ?? ''}`.trim().toLowerCase())

  const load = (list: ImportedStudent[]) => {
    setRows(list)
    setChecked(new Set(list.map((_, i) => i).filter((i) => !isDuplicate(list[i]))))
    if (list.length === 0) setError('Er werden geen namen gevonden. Controleer of de eerste kolom de namen bevat.')
    else setError(null)
  }

  const onFile = async (file: File | undefined) => {
    if (!file) return
    setFileName(file.name)
    try {
      load(await parseStudentFile(file))
    } catch (err) {
      setRows([])
      setError(String((err as Error).message ?? err))
    }
  }

  const doImport = async () => {
    const chosen = rows.filter((_, i) => checked.has(i))
    if (chosen.length === 0) return
    setBusy(true)
    try {
      await insertMany(
        'students',
        chosen.map((r, i) => ({
          classroom_id: classroom.id,
          first_name: r.first_name,
          last_name: r.last_name,
          avatar_emoji: null,
          avatar_color: colorForText(r.first_name + i),
          photo: null,
          notes: r.notes,
          start_date: r.start_date,
          status: 'active' as const,
          sort_order: 0,
        })),
      )
      toast({ title: `${chosen.length} leerlingen geïmporteerd` })
      onClose()
    } finally {
      setBusy(false)
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Leerlingen importeren"
      subtitle="Uit een Excel-bestand (.xlsx), een CSV-bestand of een geplakte lijst."
      size="lg"
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Annuleren
          </Button>
          <Button variant="primary" onClick={doImport} disabled={checked.size === 0} loading={busy}>
            {checked.size > 0 ? `${checked.size} leerlingen importeren` : 'Importeren'}
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <Segmented<Source>
          value={source}
          onChange={(s) => {
            setSource(s)
            setRows([])
            setError(null)
          }}
          options={[
            { value: 'file', label: 'Bestand', icon: FileSpreadsheet },
            { value: 'paste', label: 'Lijst plakken', icon: ClipboardPaste },
          ]}
        />
        {source === 'file' ? (
          <div>
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault()
                void onFile(e.dataTransfer.files?.[0])
              }}
              className="flex w-full flex-col items-center gap-2 rounded-2xl border-2 border-dashed border-slate-200 px-4 py-8 text-center transition hover:border-brand-300 hover:bg-brand-50/40"
            >
              <Upload className="size-7 text-brand-500" aria-hidden="true" />
              <span className="font-bold text-slate-700">{fileName ?? 'Kies een bestand of sleep het hierheen'}</span>
              <span className="text-xs text-slate-500">
                Kolommen zoals <em>Voornaam</em>, <em>Achternaam</em>, <em>Startdatum</em> en <em>Opmerking</em> worden
                automatisch herkend.
              </span>
            </button>
            <input
              ref={fileRef}
              type="file"
              accept=".xlsx,.csv,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
              className="hidden"
              data-testid="import-file"
              onChange={(e) => {
                void onFile(e.target.files?.[0])
                e.target.value = ''
              }}
            />
          </div>
        ) : (
          <div className="space-y-2">
            <Textarea
              rows={6}
              value={paste}
              onChange={(e) => setPaste(e.target.value)}
              placeholder={'Eén leerling per regel, bijvoorbeeld:\nEmma Peeters\nNoah Janssens\nOlivia'}
              aria-label="Lijst met namen"
            />
            <Button size="sm" onClick={() => load(parsePastedList(paste))} disabled={!paste.trim()}>
              Lijst controleren
            </Button>
          </div>
        )}

        {error && (
          <p className="rounded-xl bg-rose-50 px-3 py-2 text-sm font-semibold text-rose-700" role="alert">
            {error}
          </p>
        )}

        {rows.length > 0 && (
          <div className="overflow-hidden rounded-2xl ring-1 ring-slate-200">
            <div className="flex items-center justify-between bg-slate-50 px-3 py-2 text-sm">
              <span className="font-bold text-slate-700">Voorbeeld ({rows.length} gevonden)</span>
              <button
                type="button"
                className="font-semibold text-brand-700 hover:underline"
                onClick={() => setChecked((c) => (c.size === rows.length ? new Set() : new Set(rows.map((_, i) => i))))}
              >
                {checked.size === rows.length ? 'Niets selecteren' : 'Alles selecteren'}
              </button>
            </div>
            <ul className="max-h-72 divide-y divide-slate-100 overflow-y-auto">
              {rows.map((r, i) => {
                const dup = isDuplicate(r)
                return (
                  <li key={i}>
                    <label className={cx('flex cursor-pointer items-center gap-3 px-3 py-2 text-sm', !checked.has(i) && 'opacity-60')}>
                      <input
                        type="checkbox"
                        className="size-4 accent-brand-600"
                        checked={checked.has(i)}
                        onChange={() =>
                          setChecked((c) => {
                            const n = new Set(c)
                            if (n.has(i)) n.delete(i)
                            else n.add(i)
                            return n
                          })
                        }
                      />
                      <span className="flex-1 font-semibold text-slate-800">
                        {r.first_name} {r.last_name}
                      </span>
                      {r.start_date && <span className="text-xs text-slate-500">{fmt.date(r.start_date)}</span>}
                      {dup && <span className="text-xs font-bold text-amber-600">bestaat al</span>}
                    </label>
                  </li>
                )
              })}
            </ul>
          </div>
        )}
      </div>
    </Modal>
  )
}
