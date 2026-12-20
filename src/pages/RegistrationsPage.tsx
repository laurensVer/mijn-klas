import {
  addMonths,
  endOfMonth,
  endOfWeek,
  format,
  isSameDay,
  isSameMonth,
  isToday,
  startOfDay,
  startOfMonth,
  startOfWeek,
  subMonths,
} from 'date-fns'
import { nl } from 'date-fns/locale'
import { CalendarDays, ChevronLeft, ChevronRight, ClipboardList, List, NotebookPen, School, Star, Users } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { PeriodPicker, usePeriod } from '../components/PeriodPicker'
import { EditObservationDialog, EditRegistrationDialog, ObservationRow, RegistrationRow } from '../components/RegistrationItems'
import { StudentAvatar } from '../components/StudentAvatar'
import { Badge, Button, Card, CardHeader, EmptyState, IconButton, Input, PageHeader, Segmented, Select, Spinner, cx } from '../components/ui'
import { WEEK_OPTS, dayKey, eachDay, fmt } from '../lib/dates'
import { useBehaviors, useClassStarEvents, useObservations, useRegistrations, useStudents } from '../lib/hooks'
import { plural, summarize } from '../lib/stats'
import type { Observation, Registration, Student } from '../lib/types'
import { useActiveClassroom } from '../state/classroom'

type View = 'list' | 'calendar'

export function RegistrationsPage() {
  const [params, setParams] = useSearchParams()
  const view: View = params.get('weergave') === 'kalender' ? 'calendar' : 'list'
  return (
    <div>
      <PageHeader
        title="Gedragsregistraties"
        subtitle="Alle registraties, correcties en een dagoverzicht per datum"
        actions={
          <>
            <Segmented<View>
              value={view}
              onChange={(v) => setParams(v === 'calendar' ? { weergave: 'kalender' } : {}, { replace: true })}
              options={[
                { value: 'list', label: 'Lijst', icon: List },
                { value: 'calendar', label: 'Kalender', icon: CalendarDays },
              ]}
            />
            <Link to="/klas">
              <Button variant="primary" icon={School}>
                Registreren
              </Button>
            </Link>
          </>
        }
      />
      {view === 'list' ? <ListView /> : <CalendarView />}
    </div>
  )
}

function useStudentMap(classroomId: string): Map<string, Student> {
  const students = useStudents(classroomId, { includeArchived: true })
  return useMemo(() => new Map((students ?? []).map((s) => [s.id, s])), [students])
}

function ListView() {
  const { classroom } = useActiveClassroom()
  const period = usePeriod('week')
  const regs = useRegistrations(classroom.id, period.range)
  const students = useStudents(classroom.id, { includeArchived: true })
  const behaviors = useBehaviors(classroom.id, { includeInactive: true })
  const studentMap = useStudentMap(classroom.id)
  const [studentId, setStudentId] = useState('')
  const [polarity, setPolarity] = useState<'all' | 'positive' | 'negative'>('all')
  const [behaviorId, setBehaviorId] = useState('')
  const [query, setQuery] = useState('')
  const [editReg, setEditReg] = useState<Registration | null>(null)
  const [limit, setLimit] = useState(150)

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    return (regs ?? []).filter(
      (r) =>
        (!studentId || r.student_id === studentId) &&
        (polarity === 'all' || r.polarity === polarity) &&
        (!behaviorId || r.behavior_id === behaviorId) &&
        (!q || r.behavior_name.toLowerCase().includes(q) || (r.note ?? '').toLowerCase().includes(q) || (studentMap.get(r.student_id)?.first_name ?? '').toLowerCase().includes(q)),
    )
  }, [regs, studentId, polarity, behaviorId, query, studentMap])

  const summary = useMemo(() => summarize(filtered), [filtered])
  const grouped = useMemo(() => {
    const map = new Map<string, Registration[]>()
    for (const r of filtered.slice(0, limit)) {
      const k = dayKey(r.occurred_at)
      const l = map.get(k)
      if (l) l.push(r)
      else map.set(k, [r])
    }
    return [...map.entries()]
  }, [filtered, limit])

  return (
    <>
      <Card className="mb-4 space-y-3 p-4">
        <PeriodPicker state={period} />
        <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
          <Select value={studentId} onChange={(e) => setStudentId(e.target.value)} aria-label="Leerling">
            <option value="">Alle leerlingen</option>
            {students?.map((s) => (
              <option key={s.id} value={s.id}>
                {s.first_name} {s.last_name ?? ''}
              </option>
            ))}
          </Select>
          <Select value={polarity} onChange={(e) => setPolarity(e.target.value as typeof polarity)} aria-label="Soort">
            <option value="all">Positief en aandachtspunten</option>
            <option value="positive">Enkel positief</option>
            <option value="negative">Enkel aandachtspunten</option>
          </Select>
          <Select value={behaviorId} onChange={(e) => setBehaviorId(e.target.value)} aria-label="Gedraging">
            <option value="">Alle gedragingen</option>
            {behaviors?.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name}
              </option>
            ))}
          </Select>
          <Input type="search" placeholder="Zoek in naam of opmerking" value={query} onChange={(e) => setQuery(e.target.value)} aria-label="Zoeken" />
        </div>
      </Card>

      <div className="mb-3 flex flex-wrap items-center gap-2 text-sm">
        <Badge tone="brand">{summary.total} registraties</Badge>
        <Badge tone="positive">▲ {summary.positiveCount} positief</Badge>
        <Badge tone="negative">▼ {summary.negativeCount} aandachtspunten</Badge>
        <Badge>netto {summary.net > 0 ? `+${summary.net}` : summary.net}</Badge>
      </div>

      <Card>
        {regs === undefined ? (
          <Spinner className="py-12" />
        ) : grouped.length === 0 ? (
          <EmptyState icon={ClipboardList} title="Geen registraties gevonden">
            Kies een andere periode of pas de filters aan.
          </EmptyState>
        ) : (
          <div className="divide-y divide-slate-100">
            {grouped.map(([day, list]) => (
              <section key={day} className="px-4 py-3 sm:px-5">
                <h3 className="text-sm font-extrabold text-slate-700 first-letter:uppercase">
                  {format(new Date(list[0].occurred_at), 'EEEE d MMMM yyyy', { locale: nl })}
                  <span className="ml-2 font-semibold text-slate-400">{list.length}</span>
                </h3>
                <ul className="divide-y divide-slate-50">
                  {list.map((r) => (
                    <RegistrationRow key={r.id} reg={r} student={studentMap.get(r.student_id)} onEdit={setEditReg} />
                  ))}
                </ul>
              </section>
            ))}
            {filtered.length > limit && (
              <div className="p-4 text-center">
                <Button onClick={() => setLimit((l) => l + 300)}>Meer tonen ({filtered.length - limit} resterend)</Button>
              </div>
            )}
          </div>
        )}
      </Card>
      <EditRegistrationDialog reg={editReg} onClose={() => setEditReg(null)} />
    </>
  )
}

function CalendarView() {
  const { classroom } = useActiveClassroom()
  const [month, setMonth] = useState(() => startOfMonth(new Date()))
  const [selected, setSelected] = useState(() => startOfDay(new Date()))
  const gridRange = useMemo(
    () => ({ from: startOfWeek(startOfMonth(month), WEEK_OPTS), to: endOfWeek(endOfMonth(month), WEEK_OPTS) }),
    [month],
  )
  const regs = useRegistrations(classroom.id, gridRange)
  const obs = useObservations(classroom.id, gridRange)
  const stars = useClassStarEvents(classroom.id, gridRange)
  const studentMap = useStudentMap(classroom.id)
  const [editReg, setEditReg] = useState<Registration | null>(null)
  const [editObs, setEditObs] = useState<Observation | null>(null)

  const perDay = useMemo(() => {
    const map = new Map<string, { pos: number; neg: number; obs: number; stars: number }>()
    const get = (k: string) => {
      let v = map.get(k)
      if (!v) map.set(k, (v = { pos: 0, neg: 0, obs: 0, stars: 0 }))
      return v
    }
    for (const r of regs ?? []) {
      const v = get(dayKey(r.occurred_at))
      if (r.polarity === 'positive') v.pos++
      else v.neg++
    }
    for (const o of obs ?? []) get(dayKey(o.occurred_at)).obs++
    for (const s of stars ?? []) get(dayKey(s.occurred_at)).stars += s.amount
    return map
  }, [regs, obs, stars])

  const days = eachDay(gridRange)
  const dayRegs = (regs ?? []).filter((r) => isSameDay(new Date(r.occurred_at), selected))
  const dayObs = (obs ?? []).filter((o) => isSameDay(new Date(o.occurred_at), selected))
  const dayStars = (stars ?? []).filter((s) => isSameDay(new Date(s.occurred_at), selected))
  const involved = [...new Set(dayRegs.map((r) => r.student_id))].map((id) => studentMap.get(id)).filter(Boolean) as Student[]
  const daySummary = summarize(dayRegs)

  const goToday = () => {
    const t = startOfDay(new Date())
    setMonth(startOfMonth(t))
    setSelected(t)
  }

  return (
    <div className="grid gap-4 xl:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)]">
      <Card className="p-4 sm:p-5">
        <div className="mb-4 flex items-center justify-between gap-2">
          <h2 className="text-lg font-extrabold text-slate-900 first-letter:uppercase">{format(month, 'MMMM yyyy', { locale: nl })}</h2>
          <div className="flex items-center gap-1">
            <Button size="sm" onClick={goToday}>
              Vandaag
            </Button>
            <IconButton icon={ChevronLeft} label="Vorige maand" size="sm" onClick={() => setMonth((m) => subMonths(m, 1))} />
            <IconButton icon={ChevronRight} label="Volgende maand" size="sm" onClick={() => setMonth((m) => addMonths(m, 1))} />
          </div>
        </div>
        <div className="grid grid-cols-7 gap-1 text-center text-xs font-bold text-slate-400">
          {['ma', 'di', 'wo', 'do', 'vr', 'za', 'zo'].map((d) => (
            <div key={d} className="py-1">
              {d}
            </div>
          ))}
        </div>
        <div className="grid grid-cols-7 gap-1">
          {days.map((d) => {
            const k = dayKey(d)
            const v = perDay.get(k)
            const sel = isSameDay(d, selected)
            return (
              <button
                key={k}
                type="button"
                onClick={() => setSelected(d)}
                aria-pressed={sel}
                aria-label={`${fmt.dateLong(d)}${v ? `: ${v.pos} positief, ${v.neg} aandachtspunten` : ''}`}
                className={cx(
                  'flex aspect-square min-h-12 flex-col items-center justify-start rounded-xl p-1 text-sm ring-1 transition sm:aspect-auto sm:h-20',
                  !isSameMonth(d, month) && 'opacity-40',
                  sel ? 'bg-brand-600 text-white shadow-md ring-brand-600' : 'bg-slate-50/80 ring-slate-100 hover:bg-white hover:ring-brand-200',
                  isToday(d) && !sel && 'ring-2 ring-brand-300',
                )}
              >
                <span className="font-bold">{format(d, 'd')}</span>
                {v && (
                  <span className="mt-auto flex flex-wrap items-center justify-center gap-x-1.5 text-[11px] font-bold tabular">
                    {v.pos > 0 && <span className={sel ? 'text-white' : 'text-positive-600'}>+{v.pos}</span>}
                    {v.neg > 0 && <span className={sel ? 'text-white/90' : 'text-negative-600'}>−{v.neg}</span>}
                    {v.stars > 0 && <span className={cx('hidden sm:inline', sel ? 'text-white' : 'text-amber-500')}>★{v.stars}</span>}
                    {v.obs > 0 && <span className={cx('hidden sm:inline', sel ? 'text-white/80' : 'text-slate-400')}>✎{v.obs}</span>}
                  </span>
                )}
              </button>
            )
          })}
        </div>
        <p className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-500">
          <span><strong className="text-positive-600">+</strong> positieve registraties</span>
          <span><strong className="text-negative-600">−</strong> aandachtspunten</span>
          <span><strong className="text-amber-500">★</strong> klassterren</span>
          <span><strong className="text-slate-400">✎</strong> observaties</span>
        </p>
      </Card>

      <div className="space-y-4">
        <Card>
          <CardHeader
            title={<span className="first-letter:uppercase">{fmt.dateLong(selected)}</span>}
            subtitle={`${daySummary.positiveCount} positief · ${plural(daySummary.negativeCount, 'aandachtspunt', 'aandachtspunten')} · ${plural(dayObs.length, 'observatie', 'observaties')}`}
            icon={CalendarDays}
          />
          {involved.length > 0 && (
            <div className="px-5 pb-3">
              <p className="mb-2 flex items-center gap-1.5 text-xs font-bold text-slate-500">
                <Users className="size-3.5" aria-hidden="true" /> Betrokken leerlingen ({involved.length})
              </p>
              <div className="flex flex-wrap gap-1.5">
                {involved.map((s) => (
                  <Link
                    key={s.id}
                    to={`/leerlingen/${s.id}`}
                    className="flex items-center gap-1.5 rounded-full bg-slate-50 py-1 pr-3 pl-1 text-sm font-semibold text-slate-700 ring-1 ring-slate-200 hover:bg-white"
                  >
                    <StudentAvatar student={s} size="xs" />
                    {s.first_name}
                  </Link>
                ))}
              </div>
            </div>
          )}
          <ul className="divide-y divide-slate-100 px-5 pb-3">
            {dayRegs.map((r) => (
              <RegistrationRow key={r.id} reg={r} student={studentMap.get(r.student_id)} onEdit={setEditReg} />
            ))}
            {dayRegs.length === 0 && <p className="py-4 text-center text-sm text-slate-400">Geen registraties op deze dag</p>}
          </ul>
        </Card>
        {(dayObs.length > 0 || dayStars.length > 0) && (
          <Card>
            {dayStars.length > 0 && (
              <>
                <CardHeader title="Klassterren" icon={Star} subtitle={`${dayStars.reduce((a, s) => a + s.amount, 0)} sterren verdiend`} />
                <ul className="divide-y divide-slate-100 px-5 pb-3">
                  {dayStars.map((s) => (
                    <li key={s.id} className="flex items-center gap-3 py-2 text-sm">
                      <span className="font-black text-amber-500 tabular">+{s.amount} ★</span>
                      <span className="flex-1 text-slate-700">{s.reason ?? 'Klasprestatie'}</span>
                      <span className="text-xs text-slate-400">{fmt.time(s.occurred_at)}</span>
                    </li>
                  ))}
                </ul>
              </>
            )}
            {dayObs.length > 0 && (
              <>
                <CardHeader title="Observaties" icon={NotebookPen} />
                <ul className="divide-y divide-slate-100 px-5 pb-3">
                  {dayObs.map((o) => (
                    <ObservationRow key={o.id} obs={o} student={studentMap.get(o.student_id)} showDate={false} onEdit={setEditObs} />
                  ))}
                </ul>
              </>
            )}
          </Card>
        )}
      </div>
      <EditRegistrationDialog reg={editReg} onClose={() => setEditReg(null)} />
      <EditObservationDialog obs={editObs} onClose={() => setEditObs(null)} />
    </div>
  )
}

