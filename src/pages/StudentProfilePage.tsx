import { format } from 'date-fns'
import { nl } from 'date-fns/locale'
import {
  Archive,
  ArchiveRestore,
  ArrowLeft,
  ChartColumn,
  ClipboardList,
  Download,
  FileText,
  ListChecks,
  NotebookPen,
  Pencil,
  Plus,
  ThumbsUp,
  Trash2,
  TrendingUp,
  TriangleAlert,
  UserRound,
} from 'lucide-react'
import { useMemo, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { BehaviorBars, EvolutionChart, NetScoreChart, SplitBar } from '../components/charts'
import { PeriodPicker, usePeriod } from '../components/PeriodPicker'
import { QuickRegisterSheet } from '../components/QuickRegisterSheet'
import {
  EditObservationDialog,
  EditRegistrationDialog,
  ObservationRow,
  RegistrationRow,
} from '../components/RegistrationItems'
import { ScoreBubble } from '../components/StudentCard'
import { StudentAvatar, fullName } from '../components/StudentAvatar'
import { StudentFormDialog } from '../components/StudentForm'
import { Badge, Button, Card, CardHeader, EmptyState, Segmented, Spinner, StatTile } from '../components/ui'
import { dayKey, describeRange, fmt } from '../lib/dates'
import { downloadBlob } from '../lib/download'
import { useStudent, useStudentObservations, useStudentRegistrations } from '../lib/hooks'
import { deleteStudentsCompletely, update } from '../lib/repo'
import { bucketFor, bucketSeries, dailySeries, filterRange, summarize, topBehaviors, plural } from '../lib/stats'
import type { Observation, Registration } from '../lib/types'
import { useActiveClassroom } from '../state/classroom'
import { useFeedback } from '../state/feedback'

type Tab = 'overview' | 'history' | 'observations' | 'details'

export function StudentProfilePage() {
  const { id } = useParams()
  const student = useStudent(id)
  const allRegs = useStudentRegistrations(id)
  const allObs = useStudentObservations(id)
  const { settings } = useActiveClassroom()
  const period = usePeriod('schoolyear')
  const navigate = useNavigate()
  const { toast, confirm } = useFeedback()
  const [tab, setTab] = useState<Tab>('overview')
  const [sheet, setSheet] = useState<null | 'positive' | 'negative' | 'observation'>(null)
  const [editOpen, setEditOpen] = useState(false)
  const [editReg, setEditReg] = useState<Registration | null>(null)
  const [editObs, setEditObs] = useState<Observation | null>(null)

  const regs = useMemo(() => filterRange(allRegs ?? [], period.range), [allRegs, period.range])
  const obs = useMemo(() => filterRange(allObs ?? [], period.range), [allObs, period.range])
  const summary = useMemo(() => summarize(regs), [regs])
  const overall = useMemo(() => summarize(allRegs ?? []), [allRegs])
  const chartRange = useMemo(() => {
    // Bij "schooljaar" of "alles": begin bij de eerste registratie om lege maanden te vermijden.
    const first = allRegs?.length ? new Date(allRegs[allRegs.length - 1].occurred_at) : period.range.to
    const from = period.range.from < first && period.preset !== 'custom' ? first : period.range.from
    return { from: from > period.range.to ? period.range.from : from, to: period.range.to }
  }, [allRegs, period.range, period.preset])
  const bucket = bucketFor(chartRange)
  const series = useMemo(() => bucketSeries(dailySeries(regs, chartRange), bucket), [regs, chartRange, bucket])
  const topPos = useMemo(() => topBehaviors(regs, 'positive', 5), [regs])
  const topNeg = useMemo(() => topBehaviors(regs, 'negative', 5), [regs])

  const historyByDay = useMemo(() => {
    const map = new Map<string, Registration[]>()
    for (const r of regs) {
      const k = dayKey(r.occurred_at)
      const l = map.get(k)
      if (l) l.push(r)
      else map.set(k, [r])
    }
    return [...map.entries()]
  }, [regs])

  if (student === undefined) return <Spinner className="py-20" />
  if (student === null)
    return (
      <Card>
        <EmptyState icon={UserRound} title="Leerling niet gevonden" action={<Link to="/leerlingen"><Button>Terug naar de leerlingen</Button></Link>}>
          Deze leerling bestaat niet (meer).
        </EmptyState>
      </Card>
    )

  const exportData = () => {
    const payload = {
      export: 'Mijn Klas – gegevens van één leerling',
      exported_at: new Date().toISOString(),
      student,
      registrations: allRegs,
      observations: allObs,
    }
    downloadBlob(
      new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' }),
      `leerling-${student.first_name.toLowerCase()}-${fmt.input(new Date())}.json`,
    )
  }

  const toggleArchive = async () => {
    await update('students', student.id, { status: student.status === 'active' ? 'archived' : 'active' })
    toast({ tone: 'info', title: student.status === 'active' ? `${student.first_name} is gearchiveerd` : `${student.first_name} is terug actief` })
  }

  const remove = async () => {
    const ok = await confirm({
      title: `${student.first_name} definitief verwijderen?`,
      message: 'Het profiel, alle registraties en alle observaties worden gewist. Dit kan niet ongedaan gemaakt worden.',
      confirmLabel: 'Definitief verwijderen',
      danger: true,
    })
    if (!ok) return
    await deleteStudentsCompletely([student.id])
    toast({ tone: 'info', title: `${student.first_name} is verwijderd` })
    navigate('/leerlingen')
  }

  return (
    <div>
      <Link to="/leerlingen" className="mb-3 inline-flex items-center gap-1.5 text-sm font-bold text-slate-500 hover:text-slate-800">
        <ArrowLeft className="size-4" aria-hidden="true" /> Alle leerlingen
      </Link>

      {/* Kop met naam, score en snelle acties */}
      <Card className="mb-5 p-5">
        <div className="flex flex-col gap-5 sm:flex-row sm:items-center">
          <StudentAvatar student={student} size="xl" />
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-2xl font-black text-slate-900 sm:text-3xl">{fullName(student)}</h1>
              {student.status === 'archived' && <Badge>Gearchiveerd</Badge>}
            </div>
            <p className="mt-1 text-sm text-slate-500">
              {student.start_date ? `In de klas sinds ${fmt.date(student.start_date)}` : 'Geen startdatum ingevuld'} ·{' '}
              {overall.total} registraties in totaal
            </p>
            <div className="mt-3 flex flex-wrap gap-2">
              <Button variant="positive" icon={ThumbsUp} onClick={() => setSheet('positive')}>
                Positief
              </Button>
              <Button variant="negative" icon={TriangleAlert} onClick={() => setSheet('negative')}>
                Aandachtspunt
              </Button>
              <Button icon={NotebookPen} onClick={() => setSheet('observation')}>
                Observatie
              </Button>
              <Button variant="ghost" icon={Pencil} onClick={() => setEditOpen(true)}>
                Aanpassen
              </Button>
            </div>
          </div>
          <div className="flex items-center gap-3 self-start rounded-2xl bg-slate-50 px-4 py-3 sm:self-center">
            <div className="text-right">
              <p className="text-xs font-semibold text-slate-500">Netto score</p>
              <p className="text-xs text-slate-400">{settings.showScores ? 'gekozen periode' : 'verborgen'}</p>
            </div>
            {settings.showScores && <ScoreBubble value={summary.net} size="lg" />}
          </div>
        </div>
      </Card>

      <div className="mb-4 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <PeriodPicker state={period} />
        <p className="text-sm font-semibold text-slate-500 first-letter:uppercase">{describeRange(period.range)}</p>
      </div>

      <div className="mb-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatTile label="Netto score" value={summary.net > 0 ? `+${summary.net}` : summary.net} icon={TrendingUp} />
        <StatTile label="Positieve punten" value={`+${summary.positivePoints}`} icon={ThumbsUp} tone="positive" hint={plural(summary.positiveCount, 'registratie', 'registraties')} />
        <StatTile label="Negatieve punten" value={summary.negativePoints ? `−${summary.negativePoints}` : '0'} icon={TriangleAlert} tone="negative" hint={plural(summary.negativeCount, 'registratie', 'registraties')} />
        <StatTile label="Registraties" value={summary.total} icon={ListChecks} hint={plural(obs.length, 'observatie', 'observaties')} />
      </div>

      <Segmented<Tab>
        value={tab}
        onChange={setTab}
        className="mb-4"
        ariaLabel="Onderdeel van het profiel"
        options={[
          { value: 'overview', label: 'Evolutie', icon: ChartColumn },
          { value: 'history', label: `Historiek (${regs.length})`, icon: ClipboardList },
          { value: 'observations', label: `Observaties (${obs.length})`, icon: NotebookPen },
          { value: 'details', label: 'Gegevens', icon: UserRound },
        ]}
      />

      {tab === 'overview' && (
        <div className="grid gap-4 xl:grid-cols-3">
          <Card className="xl:col-span-2">
            <CardHeader title="Gedragsevolutie" subtitle="Positieve registraties en aandachtspunten" icon={ChartColumn} />
            <div className="px-4 pb-4">
              <EvolutionChart data={series} bucket={bucket} />
            </div>
          </Card>
          <Card>
            <CardHeader title="Verdeling" subtitle="In de gekozen periode" />
            <div className="px-5 pb-5">
              <SplitBar positive={summary.positiveCount} negative={summary.negativeCount} />
            </div>
            <CardHeader title="Netto score doorheen de periode" className="pt-2" />
            <div className="px-3 pb-4">
              <NetScoreChart data={series} bucket={bucket} height={150} />
            </div>
          </Card>
          <Card>
            <CardHeader title="Meest voorkomend positief gedrag" icon={ThumbsUp} />
            <div className="px-5 pb-5">
              <BehaviorBars items={topPos} polarity="positive" empty="Nog geen positieve registraties in deze periode" />
            </div>
          </Card>
          <Card>
            <CardHeader title="Meest voorkomende aandachtspunten" icon={TriangleAlert} />
            <div className="px-5 pb-5">
              <BehaviorBars items={topNeg} polarity="negative" empty="Geen aandachtspunten in deze periode" />
            </div>
          </Card>
          <Card>
            <CardHeader title="Recente observaties" icon={NotebookPen} action={<Button size="sm" variant="ghost" onClick={() => setTab('observations')}>Alles</Button>} />
            <ul className="divide-y divide-slate-100 px-5 pb-3">
              {obs.slice(0, 3).map((o) => (
                <ObservationRow key={o.id} obs={o} />
              ))}
              {obs.length === 0 && <p className="py-4 text-center text-sm text-slate-400">Geen observaties in deze periode</p>}
            </ul>
          </Card>
        </div>
      )}

      {tab === 'history' && (
        <Card>
          {historyByDay.length === 0 ? (
            <EmptyState icon={ClipboardList} title="Geen registraties in deze periode" />
          ) : (
            <div className="divide-y divide-slate-100">
              {historyByDay.map(([day, list]) => {
                const s = summarize(list)
                return (
                  <section key={day} className="px-5 py-3">
                    <div className="flex items-center justify-between">
                      <h3 className="text-sm font-extrabold text-slate-700 first-letter:uppercase">
                        {format(new Date(list[0].occurred_at), 'EEEE d MMMM yyyy', { locale: nl })}
                      </h3>
                      <span className="text-xs font-bold text-slate-500 tabular">
                        netto {s.net > 0 ? `+${s.net}` : s.net}
                      </span>
                    </div>
                    <ul className="divide-y divide-slate-50">
                      {list.map((r) => (
                        <RegistrationRow key={r.id} reg={r} showStudent={false} onEdit={setEditReg} />
                      ))}
                    </ul>
                  </section>
                )
              })}
            </div>
          )}
        </Card>
      )}

      {tab === 'observations' && (
        <Card>
          <CardHeader
            title="Persoonlijke observaties"
            subtitle="Enkel zichtbaar voor jou, zonder punten"
            icon={NotebookPen}
            action={
              <Button size="sm" variant="primary" icon={Plus} onClick={() => setSheet('observation')}>
                Toevoegen
              </Button>
            }
          />
          {obs.length === 0 ? (
            <EmptyState icon={NotebookPen} title="Nog geen observaties in deze periode" />
          ) : (
            <ul className="divide-y divide-slate-100 px-5 pb-3">
              {obs.map((o) => (
                <ObservationRow key={o.id} obs={o} onEdit={setEditObs} />
              ))}
            </ul>
          )}
        </Card>
      )}

      {tab === 'details' && (
        <div className="grid gap-4 lg:grid-cols-2">
          <Card>
            <CardHeader title="Gegevens" icon={UserRound} action={<Button size="sm" icon={Pencil} onClick={() => setEditOpen(true)}>Aanpassen</Button>} />
            <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-2 px-5 pb-5 text-sm">
              <dt className="font-semibold text-slate-500">Voornaam</dt>
              <dd className="text-slate-800">{student.first_name}</dd>
              <dt className="font-semibold text-slate-500">Achternaam</dt>
              <dd className="text-slate-800">{student.last_name || '—'}</dd>
              <dt className="font-semibold text-slate-500">Startdatum</dt>
              <dd className="text-slate-800">{student.start_date ? fmt.date(student.start_date) : '—'}</dd>
              <dt className="font-semibold text-slate-500">Status</dt>
              <dd className="text-slate-800">{student.status === 'active' ? 'Actief' : 'Gearchiveerd'}</dd>
              <dt className="font-semibold text-slate-500">Opmerkingen</dt>
              <dd className="whitespace-pre-wrap text-slate-800">{student.notes || '—'}</dd>
            </dl>
          </Card>
          <Card>
            <CardHeader title="Rapporten en privacy" icon={FileText} />
            <div className="space-y-2 px-5 pb-5">
              <Link to={`/rapporten?leerling=${student.id}`} className="block">
                <Button block icon={FileText}>Individueel leerlingrapport maken</Button>
              </Link>
              <Button block icon={Download} onClick={exportData}>
                Alle gegevens van deze leerling exporteren (JSON)
              </Button>
              <Button block icon={student.status === 'active' ? Archive : ArchiveRestore} onClick={() => void toggleArchive()}>
                {student.status === 'active' ? 'Tijdelijk archiveren' : 'Terug actief maken'}
              </Button>
              <Button block variant="ghost" icon={Trash2} className="text-rose-600 hover:bg-rose-50 hover:text-rose-700" onClick={() => void remove()}>
                Leerling en alle gegevens definitief verwijderen
              </Button>
            </div>
          </Card>
        </div>
      )}

      <QuickRegisterSheet open={!!sheet} students={[student]} initialTab={sheet ?? 'positive'} onClose={() => setSheet(null)} />
      <StudentFormDialog open={editOpen} student={student} onClose={() => setEditOpen(false)} />
      <EditRegistrationDialog reg={editReg} onClose={() => setEditReg(null)} />
      <EditObservationDialog obs={editObs} onClose={() => setEditObs(null)} />
    </div>
  )
}

