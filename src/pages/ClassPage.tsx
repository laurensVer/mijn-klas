import { endOfDay, startOfDay, subDays } from 'date-fns'
import { CheckSquare, Eye, EyeOff, Search, UserPlus, Users, X } from 'lucide-react'
import { useCallback, useMemo, useState } from 'react'
import { Link } from 'react-router'
import { QuickRegisterSheet } from '../components/QuickRegisterSheet'
import { StudentCard } from '../components/StudentCard'
import { Button, EmptyState, IconButton, Input, PageHeader, Select, Spinner, cx } from '../components/ui'
import { SCORE_PERIOD_LABELS, rangeForScorePeriod } from '../lib/dates'
import { useNow, useRegistrations, useStudents } from '../lib/hooks'
import { EMPTY_SUMMARY, filterRange, groupByStudent, summarize, trendFor } from '../lib/stats'
import type { ScorePeriod, Student } from '../lib/types'
import { useActiveClassroom } from '../state/classroom'

type Filter = 'all' | 'today' | 'not-today' | 'recent-positive' | 'recent-negative'
type Sort = 'name' | 'score-desc' | 'score-asc' | 'recent'

const FILTERS: { value: Filter; label: string; title: string }[] = [
  { value: 'all', label: 'Iedereen', title: 'Alle leerlingen' },
  { value: 'today', label: 'Vandaag geregistreerd', title: 'Leerlingen die vandaag al een registratie kregen' },
  { value: 'not-today', label: 'Nog niets vandaag', title: 'Leerlingen zonder registratie vandaag' },
  { value: 'recent-positive', label: 'Recent positief', title: 'Positieve registratie in de laatste 3 dagen' },
  { value: 'recent-negative', label: 'Recent aandachtspunt', title: 'Aandachtspunt in de laatste 3 dagen' },
]

export function ClassPage() {
  const { classroom, settings, updateSettings } = useActiveClassroom()
  const now = useNow()
  const students = useStudents(classroom.id)
  const period = settings.scorePeriod
  const scoreRange = useMemo(() => rangeForScorePeriod(period, now, settings.schoolYearStart), [period, now, settings.schoolYearStart])
  // Haal genoeg historiek op voor zowel de score als de trendindicator (14 dagen).
  const fetchRange = useMemo(() => {
    const trendFrom = startOfDay(subDays(now, 13))
    return { from: scoreRange.from < trendFrom ? scoreRange.from : trendFrom, to: endOfDay(now) }
  }, [scoreRange, now])
  const regs = useRegistrations(classroom.id, fetchRange)

  const [query, setQuery] = useState('')
  const [filter, setFilter] = useState<Filter>('all')
  const [sort, setSort] = useState<Sort>('name')
  const [selectMode, setSelectMode] = useState(false)
  const [selected, setSelected] = useState<Set<string>>(new Set())
  const [sheetStudents, setSheetStudents] = useState<Student[] | null>(null)

  const perStudent = useMemo(() => {
    const map = groupByStudent(regs ?? [])
    const todayRange = { from: startOfDay(now), to: endOfDay(now) }
    const recentRange = { from: startOfDay(subDays(now, 2)), to: endOfDay(now) }
    const out = new Map<
      string,
      { summary: ReturnType<typeof summarize>; trend: ReturnType<typeof trendFor>; today: number; recentPos: boolean; recentNeg: boolean; last: string }
    >()
    for (const s of students ?? []) {
      const list = map.get(s.id) ?? []
      const recent = filterRange(list, recentRange)
      out.set(s.id, {
        summary: summarize(filterRange(list, scoreRange)),
        trend: trendFor(list, now),
        today: filterRange(list, todayRange).length,
        recentPos: recent.some((r) => r.polarity === 'positive'),
        recentNeg: recent.some((r) => r.polarity === 'negative'),
        last: list[0]?.occurred_at ?? '',
      })
    }
    return out
  }, [regs, students, scoreRange, now])

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase()
    let list = (students ?? []).filter(
      (s) => !q || s.first_name.toLowerCase().includes(q) || (s.last_name ?? '').toLowerCase().includes(q),
    )
    list = list.filter((s) => {
      const d = perStudent.get(s.id)
      switch (filter) {
        case 'today':
          return (d?.today ?? 0) > 0
        case 'not-today':
          return (d?.today ?? 0) === 0
        case 'recent-positive':
          return d?.recentPos
        case 'recent-negative':
          return d?.recentNeg
        default:
          return true
      }
    })
    const score = (s: Student) => perStudent.get(s.id)?.summary.net ?? 0
    if (sort === 'score-desc') list = [...list].sort((a, b) => score(b) - score(a))
    if (sort === 'score-asc') list = [...list].sort((a, b) => score(a) - score(b))
    if (sort === 'recent')
      list = [...list].sort((a, b) => (perStudent.get(b.id)?.last ?? '').localeCompare(perStudent.get(a.id)?.last ?? ''))
    return list
  }, [students, query, filter, sort, perStudent])

  const todayTotals = useMemo(() => {
    const todayRange = { from: startOfDay(now), to: endOfDay(now) }
    const t = summarize(filterRange(regs ?? [], todayRange))
    const withReg = [...perStudent.values()].filter((d) => d.today > 0).length
    return { ...t, withReg }
  }, [regs, perStudent, now])

  const onCardClick = useCallback(
    (s: Student) => {
      if (selectMode) {
        setSelected((prev) => {
          const next = new Set(prev)
          if (next.has(s.id)) next.delete(s.id)
          else next.add(s.id)
          return next
        })
      } else {
        setSheetStudents([s])
      }
    },
    [selectMode],
  )

  const exitSelect = () => {
    setSelectMode(false)
    setSelected(new Set())
  }

  const selectedStudents = (students ?? []).filter((s) => selected.has(s.id))

  if (!students) return <Spinner className="py-20" />

  return (
    <div>
      <PageHeader
        title="Mijn klas"
        subtitle={`${students.length} leerlingen · netto score ${SCORE_PERIOD_LABELS[period].toLowerCase()}`}
        actions={
          <>
            <Button
              variant={selectMode ? 'primary' : 'secondary'}
              icon={CheckSquare}
              onClick={() => (selectMode ? exitSelect() : setSelectMode(true))}
            >
              {selectMode ? 'Klaar met selecteren' : 'Selecteren'}
            </Button>
            <Button variant="secondary" icon={Users} onClick={() => setSheetStudents(students)} disabled={students.length === 0}>
              Hele klas
            </Button>
          </>
        }
      />

      {students.length === 0 ? (
        <div className="card">
          <EmptyState
            icon={UserPlus}
            title="Nog geen leerlingen"
            action={
              <Link to="/leerlingen?nieuw=1">
                <Button variant="primary" icon={UserPlus}>
                  Leerlingen toevoegen
                </Button>
              </Link>
            }
          >
            Voeg je leerlingen toe of importeer ze uit een Excel- of CSV-bestand.
          </EmptyState>
        </div>
      ) : (
        <>
          {/* Vandaag in één oogopslag */}
          <div className="mb-4 flex flex-wrap items-center gap-x-5 gap-y-1 rounded-2xl bg-white px-4 py-3 text-sm shadow-card ring-1 ring-slate-900/5">
            <span className="font-bold text-slate-700">Vandaag</span>
            <span className="font-semibold text-positive-700">▲ {todayTotals.positiveCount} positief</span>
            <span className="font-semibold text-negative-600">▼ {todayTotals.negativeCount} aandachtspunten</span>
            <button type="button" onClick={() => setFilter('today')} className="font-semibold text-brand-700 hover:underline">
              {todayTotals.withReg} van {students.length} leerlingen kregen al een registratie
            </button>
          </div>

          {/* Zoeken, filteren en sorteren */}
          <div className="mb-4 flex flex-col gap-3 lg:flex-row lg:items-center">
            <div className="relative lg:w-64">
              <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-slate-400" aria-hidden="true" />
              <Input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Zoek een leerling"
                aria-label="Zoek een leerling"
                className="pl-9"
              />
            </div>
            <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 scrollbar-thin lg:mx-0 lg:flex-1 lg:px-0">
              {FILTERS.map((f) => (
                <button
                  key={f.value}
                  type="button"
                  title={f.title}
                  onClick={() => setFilter(f.value)}
                  aria-pressed={filter === f.value}
                  className={cx(
                    'h-9 shrink-0 rounded-full px-3.5 text-sm font-bold whitespace-nowrap ring-1 transition',
                    filter === f.value
                      ? 'bg-brand-600 text-white ring-brand-600'
                      : 'bg-white text-slate-600 ring-slate-200 hover:ring-slate-300',
                  )}
                >
                  {f.label}
                </button>
              ))}
            </div>
            <div className="flex items-center gap-2">
              <Select value={sort} onChange={(e) => setSort(e.target.value as Sort)} aria-label="Sorteren" className="h-10 w-auto text-sm">
                <option value="name">Sorteer op naam</option>
                <option value="score-desc">Score (hoog → laag)</option>
                <option value="score-asc">Score (laag → hoog)</option>
                <option value="recent">Recentste registratie</option>
              </Select>
              <Select
                value={period}
                onChange={(e) => void updateSettings({ scorePeriod: e.target.value as ScorePeriod })}
                aria-label="Scoreperiode"
                className="h-10 w-auto text-sm"
              >
                {(Object.keys(SCORE_PERIOD_LABELS) as ScorePeriod[]).map((p) => (
                  <option key={p} value={p}>
                    Score: {SCORE_PERIOD_LABELS[p].toLowerCase()}
                  </option>
                ))}
              </Select>
              <IconButton
                icon={settings.showScores ? Eye : EyeOff}
                label={settings.showScores ? 'Scores verbergen (bv. bij projectie op het bord)' : 'Scores tonen'}
                variant="secondary"
                size="sm"
                className="size-10"
                onClick={() => void updateSettings({ showScores: !settings.showScores })}
              />
            </div>
          </div>

          {visible.length === 0 ? (
            <div className="card">
              <EmptyState icon={Search} title="Geen leerlingen gevonden">
                Pas je zoekopdracht of filter aan.
              </EmptyState>
            </div>
          ) : (
            <div className="grid grid-cols-3 gap-2 sm:grid-cols-3 sm:gap-3 md:grid-cols-4 lg:grid-cols-4 xl:grid-cols-6 2xl:grid-cols-7">
              {visible.map((s) => {
                const d = perStudent.get(s.id)
                return (
                  <StudentCard
                    key={s.id}
                    student={s}
                    summary={d?.summary ?? EMPTY_SUMMARY}
                    trend={d?.trend ?? { direction: 'flat', recentNet: 0, previousNet: 0, spark: [0, 0, 0, 0, 0, 0, 0], hasData: false }}
                    showScores={settings.showScores}
                    selectMode={selectMode}
                    selected={selected.has(s.id)}
                    registeredToday={(d?.today ?? 0) > 0}
                    onClick={onCardClick}
                  />
                )
              })}
            </div>
          )}
        </>
      )}

      {/* Actiebalk bij meervoudige selectie */}
      {selectMode && (
        <div className="fixed inset-x-0 bottom-[calc(72px+env(safe-area-inset-bottom))] z-40 flex justify-center px-3 lg:bottom-6 lg:pl-72">
          <div className="flex w-full max-w-xl animate-slide-up items-center gap-2 rounded-2xl bg-slate-900 p-2 pl-4 text-white shadow-pop">
            <span className="flex-1 text-sm font-bold">
              {selected.size === 0 ? 'Tik op leerlingen om ze te selecteren' : `${selected.size} geselecteerd`}
            </span>
            <button
              type="button"
              className="h-10 rounded-xl px-3 text-sm font-bold text-slate-300 hover:bg-white/10 hover:text-white"
              onClick={() =>
                setSelected((prev) => (prev.size === visible.length ? new Set() : new Set(visible.map((s) => s.id))))
              }
            >
              {selected.size === visible.length && visible.length > 0 ? 'Niemand' : 'Iedereen'}
            </button>
            <Button variant="primary" disabled={selected.size === 0} onClick={() => setSheetStudents(selectedStudents)}>
              Registreren
            </Button>
            <IconButton icon={X} label="Selectie stoppen" className="text-slate-300 hover:bg-white/10 hover:text-white" onClick={exitSelect} />
          </div>
        </div>
      )}

      <QuickRegisterSheet
        open={!!sheetStudents}
        students={sheetStudents ?? []}
        onClose={() => setSheetStudents(null)}
        onDone={() => {
          if (selectMode) exitSelect()
        }}
      />
    </div>
  )
}
