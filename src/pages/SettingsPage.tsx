import {
  CloudUpload,
  Database,
  Download,
  Gift,
  KeyRound,
  ListChecks,
  LogOut,
  Plus,
  RefreshCw,
  School,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  Upload,
  UserRound,
  X,
} from 'lucide-react'
import { useLiveQuery } from 'dexie-react-hooks'
import { useRef, useState, type ReactNode } from 'react'
import { useSearchParams } from 'react-router'
import { BehaviorsManager } from '../components/BehaviorsManager'
import { SyncBadge } from '../components/layout/AppShell'
import { Modal } from '../components/Modal'
import { RewardsManager } from '../components/RewardsManager'
import { Badge, Button, Card, CardHeader, Field, Input, PageHeader, Select, Toggle, cx } from '../components/ui'
import { createBackup, parseBackup, restoreBackup } from '../lib/backup'
import { getDb } from '../lib/db'
import { SCORE_PERIOD_LABELS, fmt, schoolYearLabel } from '../lib/dates'
import { downloadBlob } from '../lib/download'
import { NewPasswordPanel } from './LoginPage'
import { clearLocalData, deleteStudentsCompletely, softDelete, softDeleteMany, update } from '../lib/repo'
import { createClassroom } from '../lib/seed'
import { supabase } from '../lib/supabase'
import type { ScorePeriod } from '../lib/types'
import { applyRetention, useActiveClassroom } from '../state/classroom'
import { useFeedback } from '../state/feedback'
import { DEMO } from '../lib/demo'
import { useSession } from '../state/session'

type Tab = 'klas' | 'gedrag' | 'beloningen' | 'werking' | 'privacy' | 'account'

const TABS: { value: Tab; label: string; icon: typeof School }[] = [
  { value: 'klas', label: 'Klas', icon: School },
  { value: 'gedrag', label: 'Gedragingen', icon: ListChecks },
  { value: 'beloningen', label: 'Beloningen', icon: Gift },
  { value: 'werking', label: 'Werking', icon: SlidersHorizontal },
  { value: 'privacy', label: 'Privacy en gegevens', icon: ShieldCheck },
  { value: 'account', label: 'Account', icon: UserRound },
]

export function SettingsPage() {
  const [params, setParams] = useSearchParams()
  const tab = (TABS.find((t) => t.value === params.get('tab'))?.value ?? 'klas') as Tab
  return (
    <div>
      <PageHeader title="Instellingen" subtitle="Stem Mijn Klas af op je eigen klaswerking." />
      <div className="grid gap-5 lg:grid-cols-[220px_minmax(0,1fr)]">
        <nav aria-label="Onderdelen van de instellingen" className="-mx-4 flex gap-1 overflow-x-auto px-4 pb-1 lg:mx-0 lg:flex-col lg:px-0">
          {TABS.map((t) => (
            <button
              key={t.value}
              type="button"
              onClick={() => setParams({ tab: t.value }, { replace: true })}
              aria-current={tab === t.value ? 'page' : undefined}
              className={cx(
                'flex h-11 shrink-0 items-center gap-2.5 rounded-xl px-3 text-sm font-bold whitespace-nowrap transition',
                tab === t.value ? 'bg-white text-brand-700 shadow-card ring-1 ring-slate-900/5' : 'text-slate-600 hover:bg-white/70',
              )}
            >
              <t.icon className="size-[18px]" aria-hidden="true" />
              {t.label}
            </button>
          ))}
        </nav>
        <div className="min-w-0 space-y-4">
          {tab === 'klas' && <ClassSettings />}
          {tab === 'gedrag' && (
            <Card className="p-5">
              <h2 className="mb-1 text-lg font-extrabold text-slate-900">Gedragingen en punten</h2>
              <p className="mb-4 text-sm text-slate-500">
                Pas de lijst aan je klas aan. Wijzigingen gelden voor nieuwe registraties; de historiek blijft ongewijzigd.
              </p>
              <BehaviorsManager />
            </Card>
          )}
          {tab === 'beloningen' && <RewardSettings />}
          {tab === 'werking' && <WorkingSettings />}
          {tab === 'privacy' && <PrivacySettings />}
          {tab === 'account' && <AccountSettings />}
        </div>
      </div>
    </div>
  )
}

function Section({ title, description, children, icon }: { title: string; description?: ReactNode; children: ReactNode; icon?: typeof School }) {
  return (
    <Card>
      <CardHeader title={title} subtitle={description} icon={icon} />
      <div className="px-5 pt-2 pb-5">{children}</div>
    </Card>
  )
}

function ClassSettings() {
  const { classroom, classrooms, settings, setActiveClassroom } = useActiveClassroom()
  const { toast, confirm } = useFeedback()
  const [name, setName] = useState(classroom.name)
  const [year, setYear] = useState(classroom.school_year ?? '')
  const [teacher, setTeacher] = useState(settings.teacherName ?? '')
  const [school, setSchool] = useState(settings.schoolName ?? '')
  const [syStart, setSyStart] = useState(() => {
    const [m, d] = settings.schoolYearStart.split('-')
    return `${new Date().getFullYear()}-${m}-${d}`
  })
  const [newClassOpen, setNewClassOpen] = useState(false)
  const [newName, setNewName] = useState('')

  const save = async () => {
    await update('classrooms', classroom.id, {
      name: name.trim() || classroom.name,
      school_year: year.trim() || null,
      settings: {
        ...classroom.settings,
        teacherName: teacher.trim() || undefined,
        schoolName: school.trim() || undefined,
        schoolYearStart: syStart ? syStart.slice(5) : '09-01',
      },
    })
    toast({ title: 'Instellingen bewaard' })
  }

  const addClass = async () => {
    const c = await createClassroom({ name: newName || 'Nieuwe klas', withDemo: false, teacherName: settings.teacherName })
    setActiveClassroom(c.id)
    setNewClassOpen(false)
    setNewName('')
    toast({ title: `Klas “${c.name}” aangemaakt`, description: 'Je werkt nu in deze klas.' })
  }

  const removeClass = async (id: string, cname: string) => {
    const ok = await confirm({
      title: `Klas “${cname}” verwijderen?`,
      message: 'Alle leerlingen, registraties, observaties en sterren van deze klas worden definitief verwijderd.',
      confirmLabel: 'Klas verwijderen',
      danger: true,
    })
    if (!ok) return
    const db = getDb()
    const studentIds = (await db.students.where('classroom_id').equals(id).toArray()).map((s) => s.id)
    await deleteStudentsCompletely(studentIds)
    await softDelete('classrooms', id)
    const other = classrooms.find((c) => c.id !== id)
    if (other) setActiveClassroom(other.id)
    toast({ tone: 'info', title: 'Klas verwijderd' })
  }

  return (
    <>
      <Section title="Klasgegevens" icon={School} description="Deze gegevens verschijnen ook bovenaan je rapporten.">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Naam van de klas" htmlFor="set-name">
            <Input id="set-name" value={name} maxLength={80} onChange={(e) => setName(e.target.value)} />
          </Field>
          <Field label="Schooljaar" htmlFor="set-year" hint={`Bv. ${schoolYearLabel()}`}>
            <Input id="set-year" value={year} maxLength={20} onChange={(e) => setYear(e.target.value)} />
          </Field>
          <Field label="Naam van de leerkracht" htmlFor="set-teacher">
            <Input id="set-teacher" value={teacher} maxLength={80} onChange={(e) => setTeacher(e.target.value)} />
          </Field>
          <Field label="Naam van de school" htmlFor="set-school">
            <Input id="set-school" value={school} maxLength={120} onChange={(e) => setSchool(e.target.value)} />
          </Field>
          <Field label="Start van het schooljaar" htmlFor="set-sy" hint="Gebruikt voor de periode “Dit schooljaar”.">
            <Input id="set-sy" type="date" value={syStart} onChange={(e) => setSyStart(e.target.value)} />
          </Field>
        </div>
        <Button variant="primary" className="mt-4" onClick={save}>
          Opslaan
        </Button>
      </Section>

      <Section title="Klassen" icon={School} description="Werk je met meerdere klassen? Elke klas heeft eigen leerlingen, gedragingen en beloningen.">
        <ul className="divide-y divide-slate-100">
          {classrooms.map((c) => (
            <li key={c.id} className="flex items-center gap-3 py-2.5">
              <span className="flex-1 font-bold text-slate-800">
                {c.name} {c.school_year && <span className="font-semibold text-slate-400">· {c.school_year}</span>}
              </span>
              {c.id === classroom.id ? (
                <Badge tone="brand">Actief</Badge>
              ) : (
                <Button size="sm" onClick={() => setActiveClassroom(c.id)}>
                  Openen
                </Button>
              )}
              {classrooms.length > 1 && (
                <Button size="sm" variant="ghost" icon={Trash2} className="text-rose-600 hover:bg-rose-50" onClick={() => void removeClass(c.id, c.name)}>
                  Verwijderen
                </Button>
              )}
            </li>
          ))}
        </ul>
        <Button className="mt-3" icon={Plus} onClick={() => setNewClassOpen(true)}>
          Klas toevoegen
        </Button>
      </Section>

      <Modal
        open={newClassOpen}
        onClose={() => setNewClassOpen(false)}
        title="Nieuwe klas"
        size="sm"
        footer={
          <>
            <Button variant="ghost" onClick={() => setNewClassOpen(false)}>
              Annuleren
            </Button>
            <Button variant="primary" onClick={() => void addClass()}>
              Aanmaken
            </Button>
          </>
        }
      >
        <Field label="Naam van de klas" htmlFor="new-class">
          <Input id="new-class" value={newName} onChange={(e) => setNewName(e.target.value)} placeholder="Bv. 5A" data-autofocus />
        </Field>
      </Modal>
    </>
  )
}

function RewardSettings() {
  const { settings, updateSettings } = useActiveClassroom()
  const [reason, setReason] = useState('')
  const reasons = settings.starReasons
  return (
    <>
      <Section title="Beloningsbibliotheek" icon={Gift} description="Welke beloningen kan de klas samen verdienen, en hoeveel sterren kosten ze?">
        <RewardsManager />
      </Section>
      <Section title="Sterrendoelstelling" icon={Sparkles}>
        <Field label="Standaarddoel voor een nieuwe spaarronde" htmlFor="def-target" className="max-w-xs">
          <Input
            id="def-target"
            type="number"
            min={1}
            max={10000}
            value={settings.defaultStarTarget}
            onChange={(e) => void updateSettings({ defaultStarTarget: Math.max(1, Math.min(10000, Number(e.target.value) || 1)) })}
          />
        </Field>
        <p className="mt-5 mb-2 text-sm font-semibold text-slate-700">Snelle redenen voor klassterren</p>
        <div className="flex flex-wrap gap-2">
          {reasons.map((r) => (
            <span key={r} className="inline-flex items-center gap-1 rounded-full bg-star-100 py-1 pr-1 pl-3 text-sm font-semibold text-amber-900">
              {r}
              <button
                type="button"
                aria-label={`${r} verwijderen`}
                className="grid size-7 place-items-center rounded-full hover:bg-white/70"
                onClick={() => void updateSettings({ starReasons: reasons.filter((x) => x !== r) })}
              >
                <X className="size-3.5" aria-hidden="true" />
              </button>
            </span>
          ))}
        </div>
        <form
          className="mt-3 flex max-w-md gap-2"
          onSubmit={(e) => {
            e.preventDefault()
            const v = reason.trim()
            if (v && !reasons.includes(v)) void updateSettings({ starReasons: [...reasons, v.slice(0, 200)] })
            setReason('')
          }}
        >
          <Input value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Nieuwe reden" aria-label="Nieuwe reden" />
          <Button type="submit" icon={Plus}>
            Toevoegen
          </Button>
        </form>
      </Section>
    </>
  )
}

function WorkingSettings() {
  const { settings, updateSettings } = useActiveClassroom()
  return (
    <Section title="Registreren en klasoverzicht" icon={SlidersHorizontal}>
      <div className="divide-y divide-slate-100">
        <div className="pb-4">
          <Toggle
            checked={settings.confirmRegistrations}
            onChange={(v) => void updateSettings({ confirmRegistrations: v })}
            label="Elke registratie extra bevestigen"
            description="Standaard uit: na elke registratie kan je ze enkele seconden ongedaan maken. Zet dit aan als je onbedoelde registraties wil vermijden."
          />
        </div>
        <div className="py-4">
          <Toggle
            checked={settings.showScores}
            onChange={(v) => void updateSettings({ showScores: v })}
            label="Scores tonen op de leerlingkaarten"
            description="Zet uit wanneer je het klasoverzicht projecteert, zodat leerlingen elkaars scores niet zien."
          />
        </div>
        <div className="pt-4">
          <Field label="Netto score op de leerlingkaarten berekenen over" htmlFor="score-period" className="max-w-sm">
            <Select id="score-period" value={settings.scorePeriod} onChange={(e) => void updateSettings({ scorePeriod: e.target.value as ScorePeriod })}>
              {(Object.keys(SCORE_PERIOD_LABELS) as ScorePeriod[]).map((p) => (
                <option key={p} value={p}>
                  {SCORE_PERIOD_LABELS[p]}
                </option>
              ))}
            </Select>
          </Field>
          <p className="mt-2 text-sm text-slate-500">
            Een korte periode (bv. deze week) geeft elke leerling regelmatig een nieuwe start en legt de nadruk op recente groei.
          </p>
        </div>
      </div>
    </Section>
  )
}

function PrivacySettings() {
  const { classroom, settings, updateSettings } = useActiveClassroom()
  const { cloud, sync, engine, resetLocal, signOut } = useSession()
  const { toast, confirm } = useFeedback()
  const fileRef = useRef<HTMLInputElement>(null)
  const [deleteOpen, setDeleteOpen] = useState(false)
  const [deleteText, setDeleteText] = useState('')
  const [deleteAccount, setDeleteAccount] = useState(false)
  const [busy, setBusy] = useState(false)
  const failures = useLiveQuery(() => getDb().sync_failures.toArray(), [])
  const demoIds = settings.demoStudentIds ?? []

  const exportAll = async () => {
    const b = await createBackup()
    downloadBlob(new Blob([JSON.stringify(b, null, 2)], { type: 'application/json' }), `mijn-klas-back-up-${fmt.input(new Date())}.json`)
    if (!DEMO) toast({ title: 'Back-up gedownload', description: 'Bewaar dit bestand op een veilige plaats.' })
  }

  const importBackup = async (file: File | undefined) => {
    if (!file) return
    try {
      const b = parseBackup(await file.text())
      const ok = await confirm({
        title: 'Back-up terugzetten?',
        message: `Back-up van ${fmt.dateTime(b.exported_at)}. Gegevens uit de back-up worden toegevoegd of overschreven; andere gegevens blijven behouden.`,
        confirmLabel: 'Terugzetten',
      })
      if (!ok) return
      const n = await restoreBackup(b)
      toast({ title: 'Back-up teruggezet', description: `${n} items hersteld` })
    } catch (err) {
      toast({ tone: 'error', title: 'Terugzetten mislukt', description: String((err as Error).message ?? err) })
    }
  }

  const removeDemo = async () => {
    const ok = await confirm({
      title: 'Voorbeeldgegevens verwijderen?',
      message: `De ${demoIds.length} voorbeeldleerlingen en al hun registraties en observaties worden verwijderd. Je eigen leerlingen blijven behouden.`,
      confirmLabel: 'Verwijderen',
      danger: true,
    })
    if (!ok) return
    await deleteStudentsCompletely(demoIds)
    await softDeleteMany('star_events', settings.demoStarEventIds ?? [])
    await updateSettings({ demoStudentIds: [], demoStarEventIds: [] })
    toast({ title: 'Voorbeeldgegevens verwijderd', description: 'Je kan nu starten met je eigen klas.' })
  }

  const doDeleteAll = async () => {
    setBusy(true)
    try {
      if (cloud && supabase) {
        const { error } = await supabase.rpc(deleteAccount ? 'delete_my_account' : 'delete_all_my_data')
        if (error) throw error
        await clearLocalData()
        if (deleteAccount) {
          await signOut()
          return
        }
        await resetLocal()
      } else {
        await clearLocalData()
        await resetLocal()
      }
      setDeleteOpen(false)
      toast({ tone: 'info', title: 'Alle gegevens zijn verwijderd' })
    } catch (err) {
      toast({ tone: 'error', title: 'Verwijderen mislukt', description: `${String((err as Error).message ?? err)}. Controleer je internetverbinding.` })
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <Section title="Opslag en synchronisatie" icon={CloudUpload}>
        {cloud ? (
          <div className="space-y-3 text-sm text-slate-600">
            <div className="flex flex-wrap items-center gap-3">
              <SyncBadge />
              <span>
                {sync?.lastSyncedAt ? `Laatst gesynchroniseerd: ${fmt.dateTime(sync.lastSyncedAt)}` : 'Nog niet gesynchroniseerd'}
              </span>
              <Button size="sm" icon={RefreshCw} onClick={() => void engine?.syncNow()}>
                Nu synchroniseren
              </Button>
            </div>
            <p>
              Je gegevens worden eerst op dit toestel bewaard (ook zonder internet) en automatisch versleuteld naar je beveiligde
              database verstuurd zodra er verbinding is.
            </p>
            {failures && failures.length > 0 && (
              <div className="rounded-xl bg-rose-50 p-3 text-rose-700">
                <p className="font-bold">{failures.length} wijziging(en) werden door de server geweigerd:</p>
                <ul className="mt-1 list-disc pl-5 text-xs">
                  {failures.slice(0, 5).map((f) => (
                    <li key={f.seq}>
                      {f.table}: {f.message}
                    </li>
                  ))}
                </ul>
                <Button size="sm" className="mt-2" onClick={() => void getDb().sync_failures.clear().then(() => engine?.refreshStatus())}>
                  Melding wissen
                </Button>
              </div>
            )}
          </div>
        ) : (
          <p className="rounded-xl bg-amber-50 p-3 text-sm text-amber-800">
            <strong>Lokale modus.</strong> De gegevens staan enkel in deze browser op dit toestel. Koppel de app aan Supabase
            (zie handleiding) voor een beveiligde login, opslag in de cloud en synchronisatie tussen toestellen.
          </p>
        )}
      </Section>

      <Section title="Bewaartermijn" icon={ShieldCheck} description="Oudere registraties en observaties worden automatisch gewist.">
        <Field label="Registraties en observaties bewaren gedurende" htmlFor="retention" className="max-w-sm">
          <Select
            id="retention"
            value={settings.retentionMonths ?? ''}
            onChange={async (e) => {
              const v = e.target.value ? Number(e.target.value) : null
              if (v) {
                const ok = await confirm({
                  title: `Bewaartermijn instellen op ${v} maanden?`,
                  message: `Registraties en observaties ouder dan ${v} maanden worden nu en in de toekomst automatisch en definitief gewist.`,
                  confirmLabel: 'Instellen',
                  danger: true,
                })
                if (!ok) return
              }
              await updateSettings({ retentionMonths: v })
              if (v) {
                const n = await applyRetention(classroom.id, v)
                toast({ title: 'Bewaartermijn ingesteld', description: n ? `${n} oudere items gewist` : undefined })
              }
            }}
          >
            <option value="">Onbeperkt (tot je ze zelf verwijdert)</option>
            <option value="6">6 maanden</option>
            <option value="10">10 maanden (± één schooljaar)</option>
            <option value="12">12 maanden</option>
            <option value="24">24 maanden</option>
          </Select>
        </Field>
      </Section>

      <Section title="Gegevens exporteren en back-ups" icon={Database}>
        <p className="mb-3 text-sm text-slate-500">
          Download een volledige kopie van al je gegevens (bv. als extra back-up of om aan een ouder of de school te bezorgen
          bij een inzageverzoek). Een back-up bevat persoonsgegevens: bewaar hem veilig.
        </p>
        <div className="flex flex-wrap gap-2">
          <Button icon={Download} onClick={() => void exportAll()}>
            Volledige back-up downloaden
          </Button>
          <Button icon={Upload} onClick={() => fileRef.current?.click()}>
            Back-up terugzetten
          </Button>
          <input
            ref={fileRef}
            type="file"
            accept="application/json,.json"
            className="hidden"
            onChange={(e) => {
              void importBackup(e.target.files?.[0])
              e.target.value = ''
            }}
          />
        </div>
      </Section>

      {demoIds.length > 0 && (
        <Section title="Voorbeeldgegevens" icon={Sparkles}>
          <p className="mb-3 text-sm text-slate-500">Je klas bevat nog {demoIds.length} voorbeeldleerlingen. Verwijder ze voordat je met je echte klas start.</p>
          <Button variant="danger" icon={Trash2} onClick={() => void removeDemo()}>
            Voorbeeldgegevens verwijderen
          </Button>
        </Section>
      )}

      <Section title="Alle gegevens verwijderen" icon={Trash2} description="Recht op vergetelheid (GDPR).">
        <p className="mb-3 text-sm text-slate-500">
          Verwijdert definitief alle klassen, leerlingen, registraties, observaties en beloningen{cloud ? ', ook uit de online database' : ''}.
        </p>
        <Button variant="danger" icon={Trash2} onClick={() => setDeleteOpen(true)}>
          Alles verwijderen…
        </Button>
      </Section>

      <Modal
        open={deleteOpen}
        onClose={() => setDeleteOpen(false)}
        title="Alle gegevens definitief verwijderen"
        size="sm"
        footer={
          <>
            <Button variant="ghost" onClick={() => setDeleteOpen(false)}>
              Annuleren
            </Button>
            <Button variant="danger" disabled={deleteText.trim().toUpperCase() !== 'VERWIJDEREN'} loading={busy} onClick={() => void doDeleteAll()}>
              Definitief verwijderen
            </Button>
          </>
        }
      >
        <div className="space-y-3 text-sm text-slate-600">
          <p>Dit kan niet ongedaan gemaakt worden. Download eventueel eerst een back-up.</p>
          {cloud && (
            <label className="flex items-start gap-2">
              <input type="checkbox" className="mt-1 size-4 accent-rose-600" checked={deleteAccount} onChange={(e) => setDeleteAccount(e.target.checked)} />
              <span>Ook mijn leerkrachtaccount verwijderen</span>
            </label>
          )}
          <Field label="Typ VERWIJDEREN om te bevestigen" htmlFor="del-confirm">
            <Input id="del-confirm" value={deleteText} onChange={(e) => setDeleteText(e.target.value)} autoComplete="off" />
          </Field>
        </div>
      </Modal>
    </>
  )
}

function AccountSettings() {
  const { cloud, userEmail, signOut } = useSession()
  const { toast } = useFeedback()
  if (!cloud)
    return (
      <Section title="Account" icon={UserRound}>
        <p className="text-sm text-slate-500">
          In lokale modus is er geen account. Koppel de app aan Supabase om met een beveiligd leerkrachtaccount te werken; de
          handleiding (README) legt stap voor stap uit hoe.
        </p>
      </Section>
    )
  return (
    <>
      <Section title="Account" icon={UserRound}>
        <p className="text-sm text-slate-600">
          Aangemeld als <strong>{userEmail}</strong>
        </p>
        <Button className="mt-3" icon={LogOut} onClick={() => void signOut()}>
          Afmelden op dit toestel
        </Button>
      </Section>
      <Section title="Wachtwoord wijzigen" icon={KeyRound}>
        <div className="max-w-sm">
          <NewPasswordPanel onDone={() => toast({ title: 'Je wachtwoord is gewijzigd' })} />
        </div>
      </Section>
    </>
  )
}
