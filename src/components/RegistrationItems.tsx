import { NotebookPen, Pencil, Trash2 } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router'
import { editRegistration, undoRegistrations } from '../lib/actions'
import { swatch } from '../lib/colors'
import { fmt } from '../lib/dates'
import { useBehaviors } from '../lib/hooks'
import { AppIcon } from '../lib/icons'
import { contentOf, insertMany, softDelete, update } from '../lib/repo'
import { formatPoints } from '../lib/stats'
import type { Observation, ObservationTone, Registration, Student } from '../lib/types'
import { useActiveClassroom } from '../state/classroom'
import { useFeedback } from '../state/feedback'
import { Modal } from './Modal'
import { StudentAvatar } from './StudentAvatar'
import { Badge, Button, Field, IconButton, Input, Segmented, Select, Textarea, cx } from './ui'

export function RegistrationRow({
  reg,
  student,
  showStudent = true,
  showDate = false,
  onEdit,
}: {
  reg: Registration
  student?: Student
  showStudent?: boolean
  showDate?: boolean
  onEdit?: (r: Registration) => void
}) {
  const sw = swatch(reg.behavior_color, reg.polarity === 'positive' ? 'emerald' : 'amber')
  return (
    <li className="flex items-center gap-3 py-2.5" data-testid="registration-row">
      {showStudent && student ? (
        <Link to={`/leerlingen/${student.id}`} className="shrink-0">
          <StudentAvatar student={student} size="sm" />
        </Link>
      ) : (
        <span className="grid size-9 shrink-0 place-items-center rounded-xl" style={{ background: sw.bg, color: sw.fg }}>
          <AppIcon name={reg.behavior_icon} className="size-[18px]" />
        </span>
      )}
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-bold text-slate-800">
          {showStudent && student && <span>{student.first_name} · </span>}
          <span className="font-semibold text-slate-700">{reg.behavior_name}</span>
        </p>
        <p className="truncate text-xs text-slate-500">
          {showDate ? fmt.dateTime(reg.occurred_at) : fmt.relative(reg.occurred_at)}
          {reg.note && <span className="text-slate-600"> · “{reg.note}”</span>}
        </p>
      </div>
      <Badge tone={reg.polarity === 'positive' ? 'positive' : 'negative'}>{formatPoints(reg.points)}</Badge>
      {onEdit && <IconButton icon={Pencil} label="Registratie aanpassen" size="sm" onClick={() => onEdit(reg)} />}
    </li>
  )
}

/** Dialoog om een registratie aan te passen of te verwijderen. */
export function EditRegistrationDialog({ reg, onClose }: { reg: Registration | null; onClose: () => void }) {
  const { classroom } = useActiveClassroom()
  const behaviors = useBehaviors(classroom.id, { includeInactive: true })
  const { toast, confirm } = useFeedback()
  const [behaviorId, setBehaviorId] = useState('')
  const [points, setPoints] = useState(0)
  const [note, setNote] = useState('')
  const [when, setWhen] = useState('')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    if (!reg) return
    setBehaviorId(reg.behavior_id ?? '')
    setPoints(Math.abs(reg.points))
    setNote(reg.note ?? '')
    setWhen(fmt.inputDateTime(reg.occurred_at))
  }, [reg])

  const behavior = useMemo(() => behaviors?.find((b) => b.id === behaviorId), [behaviors, behaviorId])

  if (!reg) return null

  const save = async () => {
    setBusy(true)
    try {
      const changedBehavior = behavior && behavior.id !== reg.behavior_id ? behavior : undefined
      await editRegistration(reg, {
        behavior: changedBehavior,
        points,
        note,
        occurredAt: when ? new Date(when) : undefined,
      })
      toast({ title: 'Registratie aangepast' })
      onClose()
    } finally {
      setBusy(false)
    }
  }

  const remove = async () => {
    const ok = await confirm({
      title: 'Registratie verwijderen?',
      message: `“${reg.behavior_name}” (${formatPoints(reg.points)}) wordt verwijderd.`,
      confirmLabel: 'Verwijderen',
      danger: true,
    })
    if (!ok) return
    await undoRegistrations([reg.id])
    onClose()
    toast({
      tone: 'info',
      title: 'Registratie verwijderd',
      undo: async () => {
        // Herstel als nieuwe registratie met dezelfde inhoud.
        await insertMany('registrations', [contentOf(reg)])
      },
    })
  }

  const polarity = behavior?.polarity ?? reg.polarity

  return (
    <Modal
      open={!!reg}
      onClose={onClose}
      title="Registratie aanpassen"
      size="md"
      footer={
        <>
          <Button variant="ghost" icon={Trash2} className="mr-auto text-rose-600 hover:bg-rose-50 hover:text-rose-700" onClick={remove}>
            Verwijderen
          </Button>
          <Button variant="ghost" onClick={onClose}>
            Annuleren
          </Button>
          <Button variant="primary" onClick={save} loading={busy}>
            Opslaan
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <Field label="Gedraging" htmlFor="edit-beh">
          <Select
            id="edit-beh"
            value={behaviorId}
            onChange={(e) => {
              setBehaviorId(e.target.value)
              const b = behaviors?.find((x) => x.id === e.target.value)
              if (b) setPoints(Math.abs(b.points))
            }}
          >
            {!reg.behavior_id || !behaviors?.some((b) => b.id === reg.behavior_id) ? (
              <option value={reg.behavior_id ?? ''}>{reg.behavior_name} (verwijderde gedraging)</option>
            ) : null}
            <optgroup label="Positief">
              {behaviors
                ?.filter((b) => b.polarity === 'positive')
                .map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name} ({formatPoints(b.points)})
                  </option>
                ))}
            </optgroup>
            <optgroup label="Aandachtspunten">
              {behaviors
                ?.filter((b) => b.polarity === 'negative')
                .map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name} ({formatPoints(b.points)})
                  </option>
                ))}
            </optgroup>
          </Select>
        </Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label={polarity === 'positive' ? 'Punten (+)' : 'Punten (−)'} htmlFor="edit-pts" hint="Tussen 0 en 20">
            <Input
              id="edit-pts"
              type="number"
              min={0}
              max={20}
              inputMode="numeric"
              value={points}
              onChange={(e) => setPoints(Math.max(0, Math.min(20, Number(e.target.value) || 0)))}
            />
          </Field>
          <Field label="Datum en tijdstip" htmlFor="edit-when">
            <Input id="edit-when" type="datetime-local" value={when} onChange={(e) => setWhen(e.target.value)} />
          </Field>
        </div>
        <Field label="Opmerking" htmlFor="edit-note">
          <Textarea id="edit-note" rows={2} maxLength={2000} value={note} onChange={(e) => setNote(e.target.value)} />
        </Field>
      </div>
    </Modal>
  )
}

const TONE_LABEL: Record<ObservationTone, string> = { positive: 'Positief', neutral: 'Neutraal', attention: 'Aandacht' }

export function ObservationRow({
  obs,
  student,
  onEdit,
  showDate = true,
}: {
  obs: Observation
  student?: Student
  onEdit?: (o: Observation) => void
  showDate?: boolean
}) {
  const tone = {
    positive: 'bg-positive-50 text-positive-700',
    neutral: 'bg-slate-100 text-slate-600',
    attention: 'bg-negative-50 text-negative-700',
  }[obs.tone]
  return (
    <li className="flex items-start gap-3 py-3" data-testid="observation-row">
      {student ? (
        <StudentAvatar student={student} size="sm" />
      ) : (
        <span className={cx('grid size-9 shrink-0 place-items-center rounded-xl', tone)}>
          <NotebookPen className="size-[18px]" aria-hidden="true" />
        </span>
      )}
      <div className="min-w-0 flex-1">
        <p className="text-xs text-slate-500">
          {student && <strong className="text-slate-700">{student.first_name} · </strong>}
          {showDate ? fmt.dateTime(obs.occurred_at) : fmt.time(obs.occurred_at)}
          <span className={cx('ml-2 rounded-full px-2 py-0.5 text-[11px] font-bold', tone)}>{TONE_LABEL[obs.tone]}</span>
        </p>
        <p className="mt-0.5 text-[15px] leading-relaxed whitespace-pre-wrap text-slate-700">{obs.body}</p>
      </div>
      {onEdit && <IconButton icon={Pencil} label="Observatie aanpassen" size="sm" onClick={() => onEdit(obs)} />}
    </li>
  )
}

export function EditObservationDialog({ obs, onClose }: { obs: Observation | null; onClose: () => void }) {
  const { toast, confirm } = useFeedback()
  const [body, setBody] = useState('')
  const [tone, setTone] = useState<ObservationTone>('neutral')
  const [when, setWhen] = useState('')
  useEffect(() => {
    if (!obs) return
    setBody(obs.body)
    setTone(obs.tone)
    setWhen(fmt.inputDateTime(obs.occurred_at))
  }, [obs])
  if (!obs) return null
  const save = async () => {
    if (!body.trim()) return
    await update('observations', obs.id, {
      body: body.trim(),
      tone,
      occurred_at: when ? new Date(when).toISOString() : obs.occurred_at,
    })
    toast({ title: 'Observatie aangepast' })
    onClose()
  }
  const remove = async () => {
    const ok = await confirm({ title: 'Observatie verwijderen?', confirmLabel: 'Verwijderen', danger: true })
    if (!ok) return
    await softDelete('observations', obs.id)
    toast({ tone: 'info', title: 'Observatie verwijderd' })
    onClose()
  }
  return (
    <Modal
      open={!!obs}
      onClose={onClose}
      title="Observatie aanpassen"
      footer={
        <>
          <Button variant="ghost" icon={Trash2} className="mr-auto text-rose-600 hover:bg-rose-50" onClick={remove}>
            Verwijderen
          </Button>
          <Button variant="ghost" onClick={onClose}>
            Annuleren
          </Button>
          <Button variant="primary" onClick={save} disabled={!body.trim()}>
            Opslaan
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <Textarea rows={4} maxLength={4000} value={body} onChange={(e) => setBody(e.target.value)} aria-label="Observatie" />
        <div className="flex flex-wrap items-end gap-4">
          <Segmented<ObservationTone>
            value={tone}
            onChange={setTone}
            size="sm"
            options={[
              { value: 'positive', label: 'Positief' },
              { value: 'neutral', label: 'Neutraal' },
              { value: 'attention', label: 'Aandacht' },
            ]}
          />
          <Field label="Datum en tijdstip" htmlFor="obs-when" className="flex-1">
            <Input id="obs-when" type="datetime-local" value={when} onChange={(e) => setWhen(e.target.value)} />
          </Field>
        </div>
      </div>
    </Modal>
  )
}
