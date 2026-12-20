import { Eye, MessageSquarePlus, NotebookPen, ThumbsUp, TriangleAlert, UserRound } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router'
import { addObservation, registerBehavior, undoRegistrations } from '../lib/actions'
import { swatch } from '../lib/colors'
import { emitRegistered } from '../lib/events'
import { useBehaviors, useCategories } from '../lib/hooks'
import { AppIcon } from '../lib/icons'
import { formatPoints } from '../lib/stats'
import type { Behavior, ObservationTone, Student } from '../lib/types'
import { useActiveClassroom } from '../state/classroom'
import { useFeedback } from '../state/feedback'
import { Modal } from './Modal'
import { StudentAvatar } from './StudentAvatar'
import { Button, Segmented, Textarea, cx } from './ui'

type Tab = 'positive' | 'negative' | 'observation'

export function BehaviorTile({
  behavior,
  onClick,
  disabled,
}: {
  behavior: Behavior
  onClick: () => void
  disabled?: boolean
}) {
  const sw = swatch(behavior.color, behavior.polarity === 'positive' ? 'emerald' : 'amber')
  const positive = behavior.polarity === 'positive'
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      data-testid="behavior-tile"
      className={cx(
        'flex min-h-[88px] flex-col items-start justify-between gap-2 rounded-2xl p-3 text-left ring-1 transition active:scale-[0.96] disabled:opacity-50',
        positive ? 'bg-positive-50/60 ring-positive-100 hover:bg-positive-50 hover:ring-positive-500/40' : 'bg-negative-50/70 ring-negative-100 hover:bg-negative-50 hover:ring-negative-500/40',
      )}
    >
      <span className="flex w-full items-center justify-between">
        <span className="grid size-9 place-items-center rounded-xl" style={{ backgroundColor: sw.bg, color: sw.fg }}>
          <AppIcon name={behavior.icon} className="size-5" />
        </span>
        <span
          className={cx(
            'rounded-full px-2 py-0.5 text-sm font-black tabular',
            positive ? 'bg-positive-600 text-white' : 'bg-negative-500 text-white',
          )}
        >
          {formatPoints(behavior.points)}
        </span>
      </span>
      <span className="text-[14px] leading-snug font-bold text-slate-800">{behavior.name}</span>
    </button>
  )
}

export function QuickRegisterSheet({
  open,
  students,
  onClose,
  onDone,
  initialTab = 'positive',
}: {
  open: boolean
  students: Student[]
  onClose: () => void
  /** Na een geslaagde registratie (bv. om de selectie te wissen). */
  onDone?: () => void
  initialTab?: Tab
}) {
  const { classroom, settings } = useActiveClassroom()
  const behaviors = useBehaviors(classroom.id)
  const categories = useCategories(classroom.id)
  const { toast, confirm } = useFeedback()
  const [tab, setTab] = useState<Tab>(initialTab)
  const [note, setNote] = useState('')
  const [showNote, setShowNote] = useState(false)
  const [busy, setBusy] = useState(false)
  const [obsBody, setObsBody] = useState('')
  const [obsTone, setObsTone] = useState<ObservationTone>('neutral')

  useEffect(() => {
    if (open) {
      setTab(initialTab)
      setNote('')
      setShowNote(false)
      setObsBody('')
      setObsTone('neutral')
    }
  }, [open, initialTab])

  const single = students.length === 1 ? students[0] : null
  const catById = useMemo(() => new Map((categories ?? []).map((c) => [c.id, c])), [categories])

  const list = useMemo(
    () => (behaviors ?? []).filter((b) => b.polarity === (tab === 'negative' ? 'negative' : 'positive')),
    [behaviors, tab],
  )
  // Groepeer per categorie (in de volgorde van de categorieën), zonder categorie achteraan.
  const groups = useMemo(() => {
    const out: { key: string; label: string | null; items: Behavior[] }[] = []
    for (const c of categories ?? []) {
      const items = list.filter((b) => b.category_id === c.id)
      if (items.length) out.push({ key: c.id, label: c.name, items })
    }
    const rest = list.filter((b) => !b.category_id || !catById.has(b.category_id))
    if (rest.length) out.push({ key: 'rest', label: out.length ? 'Overige' : null, items: rest })
    if (out.length === 1) out[0].label = null
    return out
  }, [list, categories, catById])

  const who = single ? single.first_name : `${students.length} leerlingen`

  const register = async (b: Behavior) => {
    if (busy || students.length === 0) return
    if (settings.confirmRegistrations) {
      const ok = await confirm({
        title: 'Registratie bevestigen',
        message: (
          <>
            <strong>{b.name}</strong> ({formatPoints(b.points)}) voor <strong>{who}</strong>?
          </>
        ),
        confirmLabel: 'Registreren',
      })
      if (!ok) return
    }
    setBusy(true)
    try {
      const regs = await registerBehavior({
        classroomId: classroom.id,
        studentIds: students.map((s) => s.id),
        behavior: b,
        category: b.category_id ? catById.get(b.category_id) : null,
        note: showNote ? note : null,
      })
      emitRegistered({ studentIds: students.map((s) => s.id), points: b.points, polarity: b.polarity })
      toast({
        tone: b.polarity === 'positive' ? 'positive' : 'negative',
        title: `${b.name} ${formatPoints(b.points)}`,
        description: single ? `voor ${single.first_name}` : `voor ${students.length} leerlingen`,
        undo: async () => {
          await undoRegistrations(regs.map((r) => r.id))
          toast({ tone: 'info', title: 'Registratie ongedaan gemaakt' })
        },
      })
      onDone?.()
      onClose()
    } catch (err) {
      toast({ tone: 'error', title: 'Registreren mislukt', description: String((err as Error).message ?? err) })
    } finally {
      setBusy(false)
    }
  }

  const saveObservation = async () => {
    if (!obsBody.trim()) return
    setBusy(true)
    try {
      for (const s of students) {
        await addObservation({ classroomId: classroom.id, studentId: s.id, body: obsBody, tone: obsTone })
      }
      toast({ tone: 'success', title: 'Observatie bewaard', description: `bij ${who}` })
      onDone?.()
      onClose()
    } finally {
      setBusy(false)
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      size="lg"
      initialFocus={false}
      title={
        <span className="flex items-center gap-3">
          {single ? (
            <StudentAvatar student={single} size="md" />
          ) : (
            <span className="flex -space-x-3">
              {students.slice(0, 4).map((s) => (
                <StudentAvatar key={s.id} student={s} size="sm" />
              ))}
            </span>
          )}
          <span className="min-w-0">
            <span className="block truncate">{single ? single.first_name : `${students.length} leerlingen`}</span>
            {!single && (
              <span className="block truncate text-sm font-semibold text-slate-500">
                {students.map((s) => s.first_name).join(', ')}
              </span>
            )}
          </span>
        </span>
      }
    >
      <div className="sticky top-0 z-10 -mx-5 bg-white px-5 pb-3">
        <Segmented<Tab>
          value={tab}
          onChange={setTab}
          ariaLabel="Soort registratie"
          className="w-full [&>button]:flex-1 [&>button]:justify-center [&>button]:px-2"
          options={[
            { value: 'positive', label: 'Positief', icon: ThumbsUp },
            { value: 'negative', label: 'Aandachtspunt', icon: TriangleAlert },
            { value: 'observation', label: 'Observatie', icon: NotebookPen },
          ]}
        />
      </div>

      {tab !== 'observation' ? (
        <>
          {list.length === 0 ? (
            <p className="py-6 text-center text-sm text-slate-500">
              Er zijn nog geen gedragingen in deze categorie. Voeg ze toe via Instellingen → Gedragingen.
            </p>
          ) : (
            <div className="space-y-4">
              {groups.map((g) => (
                <div key={g.key}>
                  {g.label && <p className="mb-2 text-xs font-extrabold tracking-wide text-slate-400 uppercase">{g.label}</p>}
                  <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
                    {g.items.map((b) => (
                      <BehaviorTile key={b.id} behavior={b} onClick={() => void register(b)} disabled={busy} />
                    ))}
                  </div>
                </div>
              ))}
            </div>
          )}

          <div className="mt-4">
            {showNote ? (
              <div className="space-y-1.5">
                <label htmlFor="reg-note" className="text-sm font-semibold text-slate-700">
                  Opmerking bij de registratie
                </label>
                <Textarea
                  id="reg-note"
                  rows={2}
                  maxLength={2000}
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="Bv. hielp spontaan bij het opruimen"
                  data-autofocus
                />
                <p className="text-xs text-slate-500">Kies daarna een gedraging hierboven.</p>
              </div>
            ) : (
              <Button variant="ghost" size="sm" icon={MessageSquarePlus} onClick={() => setShowNote(true)}>
                Opmerking toevoegen
              </Button>
            )}
          </div>
        </>
      ) : (
        <div className="space-y-3">
          <p className="text-sm text-slate-500">
            Een observatie is een persoonlijke notitie zonder punten. Enkel jij kan ze zien.
          </p>
          <Textarea
            rows={4}
            maxLength={4000}
            value={obsBody}
            onChange={(e) => setObsBody(e.target.value)}
            placeholder="Bv. had vandaag moeite met concentreren tijdens wiskunde."
            aria-label="Observatie"
            data-autofocus
          />
          <Segmented<ObservationTone>
            value={obsTone}
            onChange={setObsTone}
            size="sm"
            ariaLabel="Soort observatie"
            options={[
              { value: 'positive', label: 'Positief' },
              { value: 'neutral', label: 'Neutraal' },
              { value: 'attention', label: 'Aandacht' },
            ]}
          />
          <div className="flex justify-end">
            <Button variant="primary" onClick={saveObservation} disabled={!obsBody.trim()} loading={busy}>
              Observatie bewaren
            </Button>
          </div>
        </div>
      )}

      {single && (
        <div className="mt-5 border-t border-slate-100 pt-3">
          <Link
            to={`/leerlingen/${single.id}`}
            onClick={onClose}
            className="flex h-12 items-center justify-between rounded-2xl px-3 font-bold text-brand-700 transition hover:bg-brand-50"
          >
            <span className="flex items-center gap-2">
              <UserRound className="size-5" aria-hidden="true" /> Volledig leerlingprofiel bekijken
            </span>
            <Eye className="size-5" aria-hidden="true" />
          </Link>
        </div>
      )}
    </Modal>
  )
}
