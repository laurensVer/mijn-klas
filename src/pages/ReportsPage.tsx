import { ChartColumn, FileSpreadsheet, FileText, ListChecks, Sheet, Sparkles, Star, ThumbsUp, TrendingUp, TriangleAlert, UserRound, Users } from 'lucide-react'
import { useMemo, useState } from 'react'
import { useSearchParams } from 'react-router'
import { BehaviorBars, EvolutionChart, SplitBar } from '../components/charts'
import { PeriodPicker, usePeriod } from '../components/PeriodPicker'
import { StudentAvatar } from '../components/StudentAvatar'
import { Badge, Button, Card, CardHeader, PageHeader, Segmented, Select, Spinner, StatTile, Toggle, cx } from '../components/ui'
import { PRESET_LABELS, describeRange, fmt } from '../lib/dates'
import { exportCsv, exportExcel, exportPdf } from '../lib/exporters'
import { useClassStarEvents, useObservations, useRegistrations, useRewardClaims, useStudents } from '../lib/hooks'
import { buildReport, progressRows } from '../lib/reports'
import { formatPoints, plural } from '../lib/stats'
import { useActiveClassroom } from '../state/classroom'
import { DEMO } from '../lib/demo'
import { useFeedback } from '../state/feedback'

type Kind = 'class' | 'student'

const TITLES: Record<string, string> = {
  today: 'Dagelijks overzicht',
  week: 'Wekelijks overzicht',
  month: 'Maandelijks overzicht',
  schoolyear: 'Overzicht van het schooljaar',
  custom: 'Overzicht',
}

export function ReportsPage() {
  const { classroom, settings, updateSettings } = useActiveClassroom()
  const [params] = useSearchParams()
  const [kind, setKind] = useState<Kind>(params.get('leerling') ? 'student' : 'class')
  const [studentId, setStudentId] = useState(params.get('leerling') ?? '')
  const period = usePeriod('week')
  const students = useStudents(classroom.id, { includeArchived: true })
  const activeStudents = useMemo(() => (students ?? []).filter((s) => s.status === 'active' || s.id === studentId), [students, studentId])
  // Ook de vorige, even lange periode ophalen voor de vergelijking.
  const fetchRange = useMemo(() => {
    const len = period.range.to.getTime() - period.range.from.getTime()
    return { from: new Date(period.range.from.getTime() - len - 1000), to: period.range.to }
  }, [period.range])
  const regs = useRegistrations(classroom.id, fetchRange)
  const obs = useObservations(classroom.id, period.range)
  const stars = useClassStarEvents(classroom.id, period.range)
  const claims = useRewardClaims(classroom.id)
  const { toast } = useFeedback()
  const [busy, setBusy] = useState<string | null>(null)

  const student = kind === 'student' ? (students ?? []).find((s) => s.id === studentId) ?? null : null

  const report = useMemo(() => {
    if (!students || !regs || !obs || !stars || !claims) return null
    if (kind === 'student' && !student) return null
    const base = kind === 'student' ? 'Individueel leerlingrapport' : TITLES[period.preset] ?? 'Klasrapport'
    return buildReport({
      kind,
      classroom,
      range: period.range,
      students: kind === 'class' ? students.filter((s) => s.status === 'active') : students,
      registrations: regs,
      observations: obs,
      stars,
      claims,
      student,
      title: kind === 'student' && student ? `${base} – ${student.first_name}` : `${base} – klas`,
    })
  }, [kind, student, students, regs, obs, stars, claims, classroom, period.range, period.preset])

  const run = async (what: 'pdf' | 'xlsx' | 'csv') => {
    if (!report) return
    setBusy(what)
    try {
      if (what === 'pdf')
        await exportPdf(report, {
          includeNotes: settings.reportIncludeNotes,
          includeObservations: settings.reportIncludeObservations,
          teacherName: settings.teacherName,
          schoolName: settings.schoolName,
        })
      if (what === 'xlsx') await exportExcel(report, settings.reportIncludeNotes)
      if (what === 'csv') exportCsv(report, settings.reportIncludeNotes)
      if (!DEMO) toast({ title: 'Export klaar', description: 'Het bestand staat in je downloads.' })
    } catch (err) {
      toast({ tone: 'error', title: 'Export mislukt', description: String((err as Error).message ?? err) })
    } finally {
      setBusy(null)
    }
  }

  const prog = report ? progressRows(report, 6) : []
  const prevNet = report?.previousSummary.net ?? 0

  return (
    <div>
      <PageHeader
        title="Rapporten en statistieken"
        subtitle="Kies een soort rapport en een periode. Exporteer naar PDF, Excel of CSV."
        actions={
          <>
            <Button icon={FileText} onClick={() => void run('pdf')} loading={busy === 'pdf'} disabled={!report}>
              PDF
            </Button>
            <Button icon={FileSpreadsheet} onClick={() => void run('xlsx')} loading={busy === 'xlsx'} disabled={!report}>
              Excel
            </Button>
            <Button icon={Sheet} onClick={() => void run('csv')} loading={busy === 'csv'} disabled={!report}>
              CSV
            </Button>
          </>
        }
      />

      <Card className="mb-5 space-y-4 p-4 sm:p-5">
        <div className="flex flex-wrap items-center gap-3">
          <Segmented<Kind>
            value={kind}
            onChange={setKind}
            options={[
              { value: 'class', label: 'Klasrapport', icon: Users },
              { value: 'student', label: 'Leerlingrapport', icon: UserRound },
            ]}
          />
          {kind === 'student' && (
            <Select value={studentId} onChange={(e) => setStudentId(e.target.value)} aria-label="Leerling" className="w-auto min-w-56">
              <option value="">Kies een leerling…</option>
              {activeStudents.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.first_name} {s.last_name ?? ''}
                </option>
              ))}
            </Select>
          )}
        </div>
        <PeriodPicker state={period} navigable />
        <div className="grid gap-x-8 gap-y-2 border-t border-slate-100 pt-3 md:grid-cols-2">
          <Toggle
            checked={settings.reportIncludeNotes}
            onChange={(v) => void updateSettings({ reportIncludeNotes: v })}
            label="Opmerkingen bij registraties opnemen"
          />
          <Toggle
            checked={settings.reportIncludeObservations}
            onChange={(v) => void updateSettings({ reportIncludeObservations: v })}
            label="Observaties opnemen in leerlingrapporten"
          />
        </div>
      </Card>

      {kind === 'student' && !student ? (
        <Card className="p-10 text-center text-slate-500">Kies hierboven een leerling om het rapport te bekijken.</Card>
      ) : !report ? (
        <Spinner className="py-20" />
      ) : (
        <div className="space-y-4" data-testid="report">
          <div className="flex flex-wrap items-center gap-3">
            {student && <StudentAvatar student={student} size="md" />}
            <div>
              <h2 className="text-xl font-extrabold text-slate-900">{report.title}</h2>
              <p className="text-sm text-slate-500 first-letter:uppercase">
                {describeRange(report.range)} · {PRESET_LABELS[period.preset].toLowerCase()}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <StatTile label="Registraties" value={report.summary.total} icon={ListChecks} hint={`vorige periode: ${report.previousSummary.total}`} />
            <StatTile label="Positief" value={report.summary.positiveCount} icon={ThumbsUp} tone="positive" hint={`${formatPoints(report.summary.positivePoints)} punten`} />
            <StatTile label="Aandachtspunten" value={report.summary.negativeCount} icon={TriangleAlert} tone="negative" hint={report.summary.negativePoints ? `−${report.summary.negativePoints} punten` : 'geen'} />
            <StatTile
              label="Netto score"
              value={formatPoints(report.summary.net)}
              icon={TrendingUp}
              hint={`${report.summary.net - prevNet >= 0 ? '+' : '−'}${Math.abs(report.summary.net - prevNet)} t.o.v. vorige periode`}
            />
          </div>

          <div className="grid gap-4 xl:grid-cols-3">
            <Card className="xl:col-span-2">
              <CardHeader title={kind === 'class' ? 'Hoe evolueert het gedrag van de klas?' : `Evolutie van ${student?.first_name}`} icon={ChartColumn} />
              <div className="px-4 pb-4">
                <EvolutionChart data={report.series} bucket={report.bucket} />
              </div>
            </Card>
            <Card>
              <CardHeader title="Positief en aandachtspunten" />
              <div className="px-5 pb-5">
                <SplitBar positive={report.summary.positiveCount} negative={report.summary.negativeCount} />
              </div>
              {kind === 'class' && (
                <>
                  <CardHeader title="Vooruitgang" subtitle="Grootste stijging netto score t.o.v. vorige periode" icon={Sparkles} className="pt-2" />
                  <ul className="px-5 pb-4">
                    {prog.length === 0 && <p className="text-sm text-slate-400">Geen stijgers in vergelijking met de vorige periode.</p>}
                    {prog.map((p) => (
                      <li key={p.student.id} className="flex items-center gap-2 py-1.5 text-sm">
                        <StudentAvatar student={p.student} size="xs" />
                        <span className="flex-1 font-semibold text-slate-700">{p.student.first_name}</span>
                        <Badge tone="positive">+{p.delta}</Badge>
                      </li>
                    ))}
                  </ul>
                </>
              )}
            </Card>
            <Card>
              <CardHeader title="Meest voorkomend positief gedrag" icon={ThumbsUp} />
              <div className="px-5 pb-5">
                <BehaviorBars items={report.topPositive.slice(0, 6)} polarity="positive" empty="Geen positieve registraties" />
              </div>
            </Card>
            <Card>
              <CardHeader title="Meest voorkomende aandachtspunten" icon={TriangleAlert} />
              <div className="px-5 pb-5">
                <BehaviorBars items={report.topNegative.slice(0, 6)} polarity="negative" empty="Geen aandachtspunten" />
              </div>
            </Card>
            {kind === 'class' ? (
              <Card>
                <CardHeader title="Klasbeloning in deze periode" icon={Star} />
                <div className="px-5 pb-5 text-sm">
                  <p className="text-3xl font-black text-amber-500 tabular">
                    +{report.stars.reduce((a, s) => a + s.amount, 0)} <span className="text-base font-bold text-slate-400">sterren</span>
                  </p>
                  {report.claims.length > 0 ? (
                    <ul className="mt-2 space-y-1">
                      {report.claims.map((c) => (
                        <li key={c.id} className="font-semibold text-slate-700">
                          ✓ {c.reward_title} <span className="font-normal text-slate-400">({fmt.date(c.claimed_at)})</span>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="mt-1 text-slate-400">Geen beloningen behaald in deze periode.</p>
                  )}
                </div>
              </Card>
            ) : (
              <Card>
                <CardHeader title="Observaties" subtitle={`${report.observations.length} in deze periode`} />
                <ul className="max-h-72 space-y-3 overflow-y-auto px-5 pb-5 text-sm">
                  {report.observations.length === 0 && <p className="text-slate-400">Geen observaties.</p>}
                  {report.observations.map((o) => (
                    <li key={o.id}>
                      <p className="text-xs text-slate-400">{fmt.dateTime(o.occurred_at)}</p>
                      <p className="text-slate-700">{o.body}</p>
                    </li>
                  ))}
                </ul>
              </Card>
            )}
          </div>

          {kind === 'class' && (
            <Card className="overflow-hidden">
              <CardHeader title="Overzicht per leerling" subtitle="Ook als tabelweergave van de grafieken; vergelijking met de vorige periode" icon={Users} />
              <div className="overflow-x-auto">
                <table className="w-full min-w-[640px] text-sm">
                  <thead>
                    <tr className="border-y border-slate-100 bg-slate-50/70 text-left text-xs font-bold text-slate-500">
                      <th className="px-5 py-2.5">Leerling</th>
                      <th className="px-3 py-2.5 text-right">Positief</th>
                      <th className="px-3 py-2.5 text-right">Aandachtspunten</th>
                      <th className="px-3 py-2.5 text-right">Netto</th>
                      <th className="px-3 py-2.5 text-right">Vorige periode</th>
                      <th className="px-5 py-2.5 text-right">Verschil</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {report.rows.map((row) => (
                      <tr key={row.student.id} className="hover:bg-slate-50/60">
                        <td className="px-5 py-2">
                          <span className="flex items-center gap-2 font-semibold text-slate-800">
                            <StudentAvatar student={row.student} size="xs" />
                            {row.student.first_name} {row.student.last_name ?? ''}
                          </span>
                        </td>
                        <td className="px-3 py-2 text-right tabular">
                          {row.summary.positiveCount} <span className="text-slate-400">({formatPoints(row.summary.positivePoints)})</span>
                        </td>
                        <td className="px-3 py-2 text-right tabular">
                          {row.summary.negativeCount}{' '}
                          <span className="text-slate-400">({row.summary.negativePoints ? `−${row.summary.negativePoints}` : '0'})</span>
                        </td>
                        <td className="px-3 py-2 text-right font-extrabold tabular">{formatPoints(row.summary.net)}</td>
                        <td className="px-3 py-2 text-right text-slate-500 tabular">{formatPoints(row.previous.net)}</td>
                        <td className={cx('px-5 py-2 text-right font-bold tabular', row.delta > 0 ? 'text-positive-700' : row.delta < 0 ? 'text-negative-600' : 'text-slate-400')}>
                          {formatPoints(row.delta)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Card>
          )}

          {kind === 'student' && (
            <Card className="overflow-hidden">
              <CardHeader title="Alle registraties in deze periode" subtitle={plural(report.registrations.length, 'registratie', 'registraties')} icon={ListChecks} />
              <div className="overflow-x-auto">
                <table className="w-full min-w-[560px] text-sm">
                  <thead>
                    <tr className="border-y border-slate-100 bg-slate-50/70 text-left text-xs font-bold text-slate-500">
                      <th className="px-5 py-2.5">Datum</th>
                      <th className="px-3 py-2.5">Gedraging</th>
                      <th className="px-3 py-2.5 text-right">Punten</th>
                      {settings.reportIncludeNotes && <th className="px-5 py-2.5">Opmerking</th>}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {[...report.registrations].reverse().map((r) => (
                      <tr key={r.id}>
                        <td className="px-5 py-2 whitespace-nowrap text-slate-500">{fmt.dateTime(r.occurred_at)}</td>
                        <td className="px-3 py-2 font-semibold text-slate-800">{r.behavior_name}</td>
                        <td className={cx('px-3 py-2 text-right font-bold tabular', r.points >= 0 ? 'text-positive-700' : 'text-negative-600')}>
                          {formatPoints(r.points)}
                        </td>
                        {settings.reportIncludeNotes && <td className="px-5 py-2 text-slate-600">{r.note}</td>}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Card>
          )}
        </div>
      )}
    </div>
  )
}
