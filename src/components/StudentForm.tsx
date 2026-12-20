import { Camera, Trash2 } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { AVATAR_EMOJIS, SWATCHES, colorForText } from '../lib/colors'
import { photoToThumbnail } from '../lib/image'
import { getDb } from '../lib/db'
import { insert, update, updateMany } from '../lib/repo'
import type { Student, StudentStatus } from '../lib/types'
import { useActiveClassroom } from '../state/classroom'
import { useFeedback } from '../state/feedback'
import { Modal } from './Modal'
import { StudentAvatar } from './StudentAvatar'
import { Button, Field, Input, Segmented, Select, Textarea, cx } from './ui'

type AvatarKind = 'initials' | 'emoji' | 'photo'

interface FormState {
  first_name: string
  last_name: string
  avatar_emoji: string | null
  avatar_color: string
  photo: string | null
  notes: string
  start_date: string
  status: StudentStatus
  classroom_id: string
}

/** Formulier om een leerling toe te voegen of aan te passen. */
export function StudentFormDialog({
  open,
  student,
  onClose,
  onSaved,
}: {
  open: boolean
  student: Student | null
  onClose: () => void
  onSaved?: (s: Student) => void
}) {
  const { classroom, classrooms } = useActiveClassroom()
  const { toast } = useFeedback()
  const fileRef = useRef<HTMLInputElement>(null)
  const [form, setForm] = useState<FormState | null>(null)
  const [kind, setKind] = useState<AvatarKind>('emoji')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!open) return
    setError(null)
    if (student) {
      setForm({
        first_name: student.first_name,
        last_name: student.last_name ?? '',
        avatar_emoji: student.avatar_emoji,
        avatar_color: student.avatar_color ?? colorForText(student.first_name),
        photo: student.photo,
        notes: student.notes ?? '',
        start_date: student.start_date ?? '',
        status: student.status,
        classroom_id: student.classroom_id,
      })
      setKind(student.photo ? 'photo' : student.avatar_emoji ? 'emoji' : 'initials')
    } else {
      setForm({
        first_name: '',
        last_name: '',
        avatar_emoji: AVATAR_EMOJIS[Math.floor(Math.random() * AVATAR_EMOJIS.length)],
        avatar_color: SWATCHES[Math.floor(Math.random() * 10)].key,
        photo: null,
        notes: '',
        start_date: new Date().toISOString().slice(0, 10),
        status: 'active',
        classroom_id: classroom.id,
      })
      setKind('emoji')
    }
  }, [open, student, classroom.id])

  if (!form) return null
  const set = <K extends keyof FormState>(k: K, v: FormState[K]) => setForm((f) => (f ? { ...f, [k]: v } : f))

  const onPhoto = async (file: File | undefined) => {
    if (!file) return
    try {
      const data = await photoToThumbnail(file)
      set('photo', data)
      setKind('photo')
    } catch (err) {
      toast({ tone: 'error', title: 'Foto niet gelukt', description: String((err as Error).message ?? err) })
    }
  }

  const save = async () => {
    if (!form.first_name.trim()) {
      setError('Vul een voornaam in.')
      return
    }
    setBusy(true)
    try {
      const data = {
        first_name: form.first_name.trim().slice(0, 60),
        last_name: form.last_name.trim() ? form.last_name.trim().slice(0, 80) : null,
        avatar_emoji: kind === 'emoji' ? form.avatar_emoji : null,
        avatar_color: form.avatar_color,
        photo: kind === 'photo' ? form.photo : null,
        notes: form.notes.trim() ? form.notes.trim() : null,
        start_date: form.start_date || null,
        status: form.status,
        classroom_id: form.classroom_id,
      }
      if (student) {
        await update('students', student.id, data)
        if (student.classroom_id !== data.classroom_id) {
          // Historiek verhuist mee naar de nieuwe klas.
          const db = getDb()
          const regIds = await db.registrations.where('student_id').equals(student.id).primaryKeys()
          const obsIds = await db.observations.where('student_id').equals(student.id).primaryKeys()
          await updateMany('registrations', regIds, { classroom_id: data.classroom_id })
          await updateMany('observations', obsIds, { classroom_id: data.classroom_id })
        }
        toast({ title: 'Leerling bijgewerkt', description: data.first_name })
        onSaved?.({ ...student, ...data })
      } else {
        const created = await insert('students', { ...data, sort_order: 0 })
        toast({ title: 'Leerling toegevoegd', description: data.first_name })
        onSaved?.(created)
      }
      onClose()
    } finally {
      setBusy(false)
    }
  }

  const preview = {
    first_name: form.first_name || '?',
    last_name: form.last_name,
    avatar_emoji: kind === 'emoji' ? form.avatar_emoji : null,
    avatar_color: form.avatar_color,
    photo: kind === 'photo' ? form.photo : null,
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={student ? 'Leerling aanpassen' : 'Leerling toevoegen'}
      size="lg"
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Annuleren
          </Button>
          <Button variant="primary" onClick={save} loading={busy}>
            {student ? 'Opslaan' : 'Toevoegen'}
          </Button>
        </>
      }
    >
      <form
        className="space-y-5"
        onSubmit={(e) => {
          e.preventDefault()
          void save()
        }}
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Voornaam" htmlFor="st-first" error={error}>
            <Input
              id="st-first"
              value={form.first_name}
              maxLength={60}
              autoComplete="off"
              onChange={(e) => set('first_name', e.target.value)}
              data-autofocus
            />
          </Field>
          <Field label="Achternaam (optioneel)" htmlFor="st-last">
            <Input id="st-last" value={form.last_name} maxLength={80} autoComplete="off" onChange={(e) => set('last_name', e.target.value)} />
          </Field>
        </div>

        <div>
          <p className="mb-2 text-sm font-semibold text-slate-700">Avatar</p>
          <div className="flex flex-col gap-4 sm:flex-row sm:items-start">
            <StudentAvatar student={preview} size="xl" className="self-center sm:self-start" />
            <div className="min-w-0 flex-1 space-y-3">
              <Segmented<AvatarKind>
                value={kind}
                onChange={(k) => {
                  setKind(k)
                  if (k === 'photo' && !form.photo) fileRef.current?.click()
                }}
                size="sm"
                ariaLabel="Soort avatar"
                options={[
                  { value: 'emoji', label: 'Figuurtje' },
                  { value: 'initials', label: 'Initialen' },
                  { value: 'photo', label: 'Foto' },
                ]}
              />
              {kind === 'emoji' && (
                <div className="grid grid-cols-8 gap-1.5">
                  {AVATAR_EMOJIS.map((e) => (
                    <button
                      key={e}
                      type="button"
                      onClick={() => set('avatar_emoji', e)}
                      aria-label={`Figuurtje ${e}`}
                      aria-pressed={form.avatar_emoji === e}
                      className={cx(
                        'grid aspect-square place-items-center rounded-xl text-xl transition',
                        form.avatar_emoji === e ? 'bg-brand-100 ring-2 ring-brand-500' : 'hover:bg-slate-100',
                      )}
                    >
                      {e}
                    </button>
                  ))}
                </div>
              )}
              {kind === 'photo' && (
                <div className="flex flex-wrap gap-2">
                  <Button size="sm" icon={Camera} onClick={() => fileRef.current?.click()}>
                    {form.photo ? 'Andere foto kiezen' : 'Foto kiezen of nemen'}
                  </Button>
                  {form.photo && (
                    <Button size="sm" variant="ghost" icon={Trash2} onClick={() => { set('photo', null); setKind('emoji') }}>
                      Foto verwijderen
                    </Button>
                  )}
                  <p className="w-full text-xs text-slate-500">
                    De foto wordt op dit toestel verkleind tot een kleine miniatuur. Gebruik enkel foto's in overeenstemming met
                    de privacyafspraken van je school.
                  </p>
                </div>
              )}
              {kind !== 'photo' && (
                <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label="Achtergrondkleur">
                  {SWATCHES.map((s) => (
                    <button
                      key={s.key}
                      type="button"
                      role="radio"
                      aria-checked={form.avatar_color === s.key}
                      aria-label={s.label}
                      onClick={() => set('avatar_color', s.key)}
                      className={cx('size-8 rounded-full ring-offset-2 transition', form.avatar_color === s.key && 'ring-2 ring-brand-500')}
                      style={{ backgroundColor: s.bg, boxShadow: `inset 0 0 0 2px ${s.ring}` }}
                    />
                  ))}
                </div>
              )}
              <input
                ref={fileRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => {
                  void onPhoto(e.target.files?.[0])
                  e.target.value = ''
                }}
              />
            </div>
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Startdatum in de klas" htmlFor="st-start">
            <Input id="st-start" type="date" value={form.start_date} onChange={(e) => set('start_date', e.target.value)} />
          </Field>
          <Field label="Status" htmlFor="st-status">
            <Select id="st-status" value={form.status} onChange={(e) => set('status', e.target.value as StudentStatus)}>
              <option value="active">Actief</option>
              <option value="archived">Gearchiveerd (tijdelijk verborgen)</option>
            </Select>
          </Field>
          {classrooms.length > 1 && (
            <Field label="Klas" htmlFor="st-class" className="sm:col-span-2">
              <Select id="st-class" value={form.classroom_id} onChange={(e) => set('classroom_id', e.target.value)}>
                {classrooms.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </Select>
            </Field>
          )}
        </div>

        <Field label="Persoonlijke opmerkingen" htmlFor="st-notes" hint="Enkel zichtbaar voor jou. Vermijd medische of gevoelige gegevens.">
          <Textarea id="st-notes" rows={3} maxLength={4000} value={form.notes} onChange={(e) => set('notes', e.target.value)} />
        </Field>
        <button type="submit" className="hidden" />
      </form>
    </Modal>
  )
}
