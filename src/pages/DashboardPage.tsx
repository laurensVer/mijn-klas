import { endOfDay, isWeekend, startOfDay, subDays } from 'date-fns'
import {
  ArrowRight,
  ChartColumn,
  ClipboardList,
  HeartHandshake,
  School,
  Sparkles,
  Star,
  ThumbsUp,
  TrendingUp,
  TriangleAlert,
  Users,
} from 'lucide-react'
import { useMemo, useState } from 'react'
import { Link } from 'react-router'
import { EvolutionChart, SplitBar } from '../components/charts'
import { QuickRegisterSheet } from '../components/QuickRegisterSheet'
import { RegistrationRow } from '../components/RegistrationItems'
import { StarProgress } from '../components/StarProgress'
import { StudentAvatar } from '../components/StudentAvatar'
import { ScoreBubble } from '../components/StudentCard'
import { Button, Card, CardHeader, EmptyState, Spinner, StatTile, cx } from '../components/ui'
import { SCORE_PERIOD_LABELS, fmt, rangeForScorePeriod } from '../lib/dates'
import { useActiveRound, useNow, useRegistrations, useRewardClaims, useRewards, useStarEvents, useStudents } from '../lib/hooks'
import { average, dailySeries, filterRange, formatPoints, groupByStudent, highlights, summarize } from '../lib/stats'
import type { Student } from '../lib/types'
import { useActiveClassroom } from '../state/classroom'

function greeting(d: Date): string {
  const h = d.getHours()
  if (h < 12) return 'Goedemorgen'
  if (h < 18) return 'Goedemiddag'
  return 'Goedenavond'
}

export function DashboardPage() {
  const { classroom, settings } = useActiveClassroom()
  const now = useNow()
  const students = useStudents(classroom.id)
  const scoreRange = useMemo(() => rangeForScorePeriod(settings.scorePeriod, now, settings.schoolYearStart), [settings.scorePeriod, settings.schoolYearStart, now])
  const fetchRange = useMemo(() => {
    const from = startOfDay(subDays(now, 27))
    return { from: scoreRange.from < from ? scoreRange.from : from, to: endOfDay(now) }
  }, [now, scoreRange])
  const regs = useRegistrations(classroom.id, fetchRange)
  const round = useActiveRound(classroom.id)
  const events = useStarEvents(round?.id)
  const rewards = useRewards(classroom.id)
  const claims = useRewardClaims(classroom.id)
  const [sheet, setSheet] = useState<Student[] | null>(null)

  const studentMap = useMemo(() => new Map((students ?? []).map((s) => [s.id, s])), [students])
  const activeRegs = useMemo(() => (regs ?? []).filter((r) => studentMap.has(r.student_id)), [regs, studentMap])

  const today = useMemo(() => summarize(filterRange(activeRegs, { from: startOfDay(now), to: endOfDay(now) })), [activeRegs, now])
  const byStudent = useMemo(() => groupByStudent(filterRange(activeRegs, scoreRange)), [activeRegs, scoreRange])
  const todayByStudent = useMemo(() => groupByStudent(filterRange(activeRegs, { from: startOfDay(now), to: endOfDay(now) })), [activeRegs, now])
  const avg = useMemo(
    () => average((students ?? []).map((s) => summarize(byStudent.get(s.id) ?? []).net)),
    [students, byStudent],
  )
  const hl = useMemo(() => highlights(students ?? [], activeRegs, now), [students, activeRegs, now])
  const series = useMemo(() => {
    // Laatste 4 weken, weekends zonder registraties weggelaten voor een rustiger beeld.
    const range = { from: startOfDay(subDays(now, 27)), to: endOfDay(now) }
    return dailySeries(activeRegs, range).filter((p) => !isWeekend(p.date) || p.positive + p.negative > 0)
  }, [activeRegs, now])
  const week = useMemo(() => summarize(filterRange(activeRegs, { from: startOfDay(subDays(now, 6)), to: endOfDay(now) })), [activeRegs, now])
  const starTotal = (events ?? []).reduce((a, e) => a + e.amount, 0)
  const claimedIds = new Set((claims ?? []).filter((c) => c.round_id === round?.id).map((c) => c.reward_id ?? ''))
  const nextReward = (rewards ?? []).find((r) => r.stars_required > starTotal)

  if (!students || !regs) return <Spinner className="py-20" />

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-sm font-semibold text-slate-500 first-letter:uppercase">{fmt.dateLong(now)}</p>
          <h1 className="text-2xl font-extrabold tracking-tight text-slate-900 sm:text-[28px]">
            {greeting(now)}
            {settings.teacherName ? `, ${settings.teacherName}` : ''} 👋
          </h1>
        </div>
        <Link to="/klas">
          <Button variant="primary" icon={School} size="lg">
            Naar mijn klas
          </Button>
        </Link>
      </div>

      {/* Bovenste gedeelte: kerncijfers */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatTile label="Leerlingen" value={students.length} icon={Users} />
        <StatTile
          label="Gemiddelde klasscore"
          value={students.length ? (avg > 0 ? `+${avg.toFixed(1)}` : avg.toFixed(1)).replace('.', ',') : '–'}
          icon={TrendingUp}
          hint={SCORE_PERIOD_LABELS[settings.scorePeriod].toLowerCase()}
        />
        <StatTile label="Positief vandaag" value={today.positiveCount} icon={ThumbsUp} tone="positive" hint={`${formatPoints(today.positivePoints)} punten`} />
        <StatTile label="Aandachtspunten vandaag" value={today.negativeCount} icon={TriangleAlert} tone="negative" hint={today.negativeCount ? `−${today.negativePoints} punten` : 'geen'} />
      </div>

      {students.length === 0 && (
        <Card>
          <EmptyState
            icon={Users}
            title="Voeg je leerlingen toe om te starten"
            action={
              <Link to="/leerlingen?nieuw=1">
                <Button variant="primary">Leerlingen toevoegen</Button>
              </Link>
            }
          />
        </Card>
      )}

      {/* Middelste gedeelte */}
      {students.length > 0 && (
        <div className="grid gap-4 xl:grid-cols-3">
          <Card className="xl:col-span-2">
            <CardHeader
              title="Klas in één oogopslag"
              subtitle="Netto punten vandaag · tik op een leerling om te registreren"
              icon={School}
              action={
                <Link to="/klas" className="text-sm font-bold text-brand-700 hover:underline">
                  Volledig overzicht
                </Link>
              }
            />
            <div className="grid grid-cols-4 gap-2 px-4 pb-4 sm:grid-cols-6 lg:grid-cols-8">
              {students.map((s) => {
                const t = summarize(todayByStudent.get(s.id) ?? [])
                return (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => setSheet([s])}
                    className="group flex flex-col items-center gap-1 rounded-2xl p-2 transition hover:bg-slate-50 active:scale-95"
                  >
                    <span className="relative">
                      <StudentAvatar student={s} size="md" />
                      {t.total > 0 && settings.showScores && (
                        <span className="absolute -right-2 -bottom-1">
                          <ScoreBubble value={t.net} size="sm" />
                        </span>
                      )}
                    </span>
                    <span className="w-full truncate text-center text-xs font-bold text-slate-700">{s.first_name}</span>
                  </button>
                )
              })}
            </div>
          </Card>

          <Card>
            <CardHeader
              title="Recente registraties"
              icon={ClipboardList}
              action={
                <Link to="/registraties" className="text-sm font-bold text-brand-700 hover:underline">
                  Alles
                </Link>
              }
            />
            <ul className="divide-y divide-slate-100 px-5 pb-3">
              {activeRegs.slice(0, 7).map((r) => (
                <RegistrationRow key={r.id} reg={r} student={studentMap.get(r.student_id)} />
              ))}
              {activeRegs.length === 0 && <p className="py-6 text-center text-sm text-slate-400">Nog geen registraties</p>}
            </ul>
          </Card>

          <Card>
            <CardHeader title="Positieve vooruitgang" subtitle="Meer positief dan vorige week" icon={Sparkles} />
            <HighlightList items={hl.progress.slice(0, 5)} empty="Nog geen duidelijke stijgers deze week." tone="positive" />
          </Card>
          <Card>
            <CardHeader title="Kan extra aandacht gebruiken" subtitle="Een signaal, geen oordeel" icon={HeartHandshake} />
            <HighlightList items={hl.attention.slice(0, 5)} empty="Iedereen kreeg deze week al positieve aandacht." tone="attention" />
          </Card>

          {/* Gezamenlijke klasbeloning */}
          <Card>
            <CardHeader
              title="Klasbeloning"
              subtitle={round ? round.title : 'Geen actieve spaarronde'}
              icon={Star}
              action={
                <Link to="/beloningen" className="text-sm font-bold text-brand-700 hover:underline">
                  Sterren geven
                </Link>
              }
            />
            {round && (
              <div className="px-5 pb-5">
                <p className="mb-2 flex items-baseline gap-1.5">
                  <span className="text-3xl font-black text-slate-900 tabular">{starTotal}</span>
                  <span className="font-bold text-slate-400">/ {round.target} sterren</span>
                </p>
                <StarProgress total={starTotal} target={round.target} rewards={rewards ?? []} claimedIds={claimedIds} compact />
                <p className="mt-2 text-sm text-slate-500">
                  {nextReward ? (
                    <>
                      Nog <strong className="text-slate-700">{nextReward.stars_required - starTotal}</strong> sterren tot{' '}
                      <strong className="text-slate-700">{nextReward.title}</strong>
                    </>
                  ) : starTotal >= round.target ? (
                    'Doel bereikt! Tijd voor de beloning.'
                  ) : (
                    `Nog ${round.target - starTotal} sterren tot het doel`
                  )}
                </p>
              </div>
            )}
          </Card>
        </div>
      )}

      {/* Onderste gedeelte: evolutie en verdeling */}
      {students.length > 0 && (
        <div className="grid gap-4 xl:grid-cols-3">
          <Card className="xl:col-span-2">
            <CardHeader title="Gedragsevolutie van de klas" subtitle="Laatste 4 weken (schooldagen)" icon={ChartColumn} />
            <div className="px-4 pb-4">
              <EvolutionChart data={series} bucket="day" height={230} />
            </div>
          </Card>
          <Card>
            <CardHeader title="Verdeling deze week" subtitle="Laatste 7 dagen" />
            <div className="px-5 pb-5">
              <SplitBar positive={week.positiveCount} negative={week.negativeCount} />
              <Link to="/rapporten" className="mt-5 flex items-center justify-between rounded-2xl bg-slate-50 px-4 py-3 text-sm font-bold text-slate-700 transition hover:bg-brand-50 hover:text-brand-700">
                Rapporten en statistieken
                <ArrowRight className="size-4" aria-hidden="true" />
              </Link>
            </div>
          </Card>
        </div>
      )}

      <QuickRegisterSheet open={!!sheet} students={sheet ?? []} onClose={() => setSheet(null)} />
    </div>
  )
}

function HighlightList({
  items,
  empty,
  tone,
}: {
  items: { student: Student; reason: string }[]
  empty: string
  tone: 'positive' | 'attention'
}) {
  if (items.length === 0) return <p className="px-5 pb-6 text-sm text-slate-400">{empty}</p>
  return (
    <ul className="px-3 pb-3">
      {items.map(({ student, reason }) => (
        <li key={student.id}>
          <Link to={`/leerlingen/${student.id}`} className="flex items-center gap-3 rounded-xl px-2 py-2 transition hover:bg-slate-50">
            <StudentAvatar student={student} size="sm" />
            <span className="min-w-0 flex-1">
              <span className="block truncate text-sm font-bold text-slate-800">{student.first_name}</span>
              <span className={cx('block truncate text-xs font-semibold', tone === 'positive' ? 'text-positive-700' : 'text-slate-500')}>
                {reason}
              </span>
            </span>
          </Link>
        </li>
      ))}
    </ul>
  )
}
