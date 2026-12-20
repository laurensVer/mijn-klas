import { format } from 'date-fns'
import { nl } from 'date-fns/locale'
import {
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { swatch } from '../lib/colors'
import { AppIcon } from '../lib/icons'
import type { BehaviorCount, DayPoint } from '../lib/stats'
import { cx } from './ui'

/**
 * Grafieken. Kleuren zijn gevalideerd op kleurenblindheid en contrast:
 * positief = groen, aandachtspunt = oranje, netto = indigo. Identiteit hangt
 * nooit enkel van kleur af (legenda, labels en tooltips).
 */
export const CHART = {
  positive: '#059669',
  negative: '#ea580c',
  net: '#5b5bd6',
  star: '#f59e0b',
  grid: '#eef0f5',
  axis: '#94a3b8',
}

function labelFor(p: DayPoint, bucket: 'day' | 'week' | 'month'): string {
  if (bucket === 'month') return format(p.date, 'MMM yy', { locale: nl })
  if (bucket === 'week') return `wk ${format(p.date, 'd/M')}`
  return format(p.date, 'EEE d/M', { locale: nl })
}

function tooltipTitle(p: DayPoint, bucket: 'day' | 'week' | 'month'): string {
  if (bucket === 'month') return format(p.date, 'MMMM yyyy', { locale: nl })
  if (bucket === 'week') return `Week van ${format(p.date, 'd MMMM', { locale: nl })}`
  return format(p.date, 'EEEE d MMMM', { locale: nl })
}

function Legend({ items }: { items: { label: string; color: string; line?: boolean }[] }) {
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs font-semibold text-slate-600">
      {items.map((i) => (
        <span key={i.label} className="inline-flex items-center gap-1.5">
          <span
            className={i.line ? 'h-0.5 w-4 rounded-full' : 'size-2.5 rounded-[3px]'}
            style={{ backgroundColor: i.color }}
            aria-hidden="true"
          />
          {i.label}
        </span>
      ))}
    </div>
  )
}

interface TipProps {
  active?: boolean
  payload?: { payload: DayPoint & { label: string; negDisplay: number; cumulative?: number } }[]
}

/** Verdeling positief/aandachtspunt per dag, week of maand (divergerende staven). */
export function EvolutionChart({
  data,
  bucket,
  height = 240,
}: {
  data: DayPoint[]
  bucket: 'day' | 'week' | 'month'
  height?: number
}) {
  const rows = data.map((p) => ({ ...p, label: labelFor(p, bucket), negDisplay: -p.negative }))
  const empty = rows.every((r) => r.positive === 0 && r.negative === 0)
  const Tip = ({ active, payload }: TipProps) => {
    if (!active || !payload?.length) return null
    const p = payload[0].payload
    return (
      <div className="rounded-xl bg-white px-3 py-2 text-sm shadow-pop ring-1 ring-slate-900/5">
        <p className="mb-1 font-bold text-slate-800 first-letter:uppercase">{tooltipTitle(p, bucket)}</p>
        <p className="flex items-center gap-2 text-slate-600">
          <span className="size-2.5 rounded-[3px]" style={{ background: CHART.positive }} /> Positief:{' '}
          <strong className="text-slate-900">{p.positive}</strong>
        </p>
        <p className="flex items-center gap-2 text-slate-600">
          <span className="size-2.5 rounded-[3px]" style={{ background: CHART.negative }} /> Aandachtspunten:{' '}
          <strong className="text-slate-900">{p.negative}</strong>
        </p>
        <p className="mt-1 border-t border-slate-100 pt-1 text-slate-600">
          Netto punten: <strong className="text-slate-900">{p.net > 0 ? `+${p.net}` : p.net}</strong>
        </p>
      </div>
    )
  }
  return (
    <div className="space-y-2">
      <Legend
        items={[
          { label: 'Positieve registraties', color: CHART.positive },
          { label: 'Aandachtspunten', color: CHART.negative },
        ]}
      />
      <div style={{ height }} className="relative">
        {empty && (
          <p className="absolute inset-0 z-10 grid place-items-center text-sm text-slate-400">Geen registraties in deze periode</p>
        )}
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={rows} stackOffset="sign" margin={{ top: 8, right: 4, left: -24, bottom: 0 }} barCategoryGap="22%">
            <CartesianGrid vertical={false} stroke={CHART.grid} />
            <XAxis
              dataKey="label"
              tick={{ fontSize: 11, fill: CHART.axis }}
              tickLine={false}
              axisLine={false}
              interval="preserveStartEnd"
              minTickGap={12}
            />
            <YAxis
              tick={{ fontSize: 11, fill: CHART.axis }}
              tickLine={false}
              axisLine={false}
              allowDecimals={false}
              tickFormatter={(v: number) => String(Math.abs(v))}
            />
            <ReferenceLine y={0} stroke="#cbd5e1" />
            <Tooltip content={<Tip />} cursor={{ fill: 'rgba(91,91,214,0.06)' }} />
            <Bar dataKey="positive" stackId="a" fill={CHART.positive} radius={[4, 4, 0, 0]} maxBarSize={28} name="Positief" />
            <Bar dataKey="negDisplay" stackId="a" fill={CHART.negative} radius={[0, 0, 4, 4]} maxBarSize={28} name="Aandachtspunten" />
          </BarChart>
        </ResponsiveContainer>
      </div>
    </div>
  )
}

/** Verloop van de opgetelde netto score over de gekozen periode. */
export function NetScoreChart({
  data,
  bucket,
  height = 200,
}: {
  data: DayPoint[]
  bucket: 'day' | 'week' | 'month'
  height?: number
}) {
  let running = 0
  const rows = data.map((p) => {
    running += p.net
    return { ...p, label: labelFor(p, bucket), negDisplay: -p.negative, cumulative: running }
  })
  const Tip = ({ active, payload }: TipProps) => {
    if (!active || !payload?.length) return null
    const p = payload[0].payload
    return (
      <div className="rounded-xl bg-white px-3 py-2 text-sm shadow-pop ring-1 ring-slate-900/5">
        <p className="mb-1 font-bold text-slate-800 first-letter:uppercase">{tooltipTitle(p, bucket)}</p>
        <p className="text-slate-600">
          Netto score tot hier: <strong className="text-slate-900">{p.cumulative}</strong>
        </p>
        <p className="text-slate-600">
          Deze {bucket === 'day' ? 'dag' : bucket === 'week' ? 'week' : 'maand'}:{' '}
          <strong className="text-slate-900">{p.net > 0 ? `+${p.net}` : p.net}</strong>
        </p>
      </div>
    )
  }
  return (
    <div style={{ height }}>
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={rows} margin={{ top: 8, right: 8, left: -24, bottom: 0 }}>
          <CartesianGrid vertical={false} stroke={CHART.grid} />
          <XAxis dataKey="label" tick={{ fontSize: 11, fill: CHART.axis }} tickLine={false} axisLine={false} minTickGap={16} />
          <YAxis tick={{ fontSize: 11, fill: CHART.axis }} tickLine={false} axisLine={false} allowDecimals={false} />
          <ReferenceLine y={0} stroke="#cbd5e1" />
          <Tooltip content={<Tip />} cursor={{ stroke: '#cbd5e1', strokeWidth: 1 }} />
          <Line
            type="monotone"
            dataKey="cumulative"
            stroke={CHART.net}
            strokeWidth={2}
            dot={false}
            activeDot={{ r: 5, strokeWidth: 2, stroke: '#fff' }}
            name="Netto score"
          />
        </LineChart>
      </ResponsiveContainer>
    </div>
  )
}

/** Verhouding positief / aandachtspunt als één gesplitste balk met labels. */
export function SplitBar({ positive, negative }: { positive: number; negative: number }) {
  const total = positive + negative
  const pPct = total ? Math.round((positive / total) * 100) : 0
  const nPct = total ? 100 - pPct : 0
  return (
    <div>
      <div className="flex h-4 w-full gap-[2px] overflow-hidden rounded-full bg-slate-100" role="img" aria-label={`${pPct}% positief, ${nPct}% aandachtspunten`}>
        {positive > 0 && <div className="h-full rounded-l-full" style={{ width: `${pPct}%`, background: CHART.positive }} />}
        {negative > 0 && <div className="h-full rounded-r-full" style={{ width: `${nPct}%`, background: CHART.negative }} />}
      </div>
      <div className="mt-3 grid grid-cols-2 gap-3 text-sm">
        <div>
          <p className="flex items-center gap-1.5 font-semibold text-slate-600">
            <span className="inline-block size-2.5 rounded-[3px]" style={{ background: CHART.positive }} />
            Positief
          </p>
          <p className="text-xl font-extrabold text-slate-900 tabular">
            {positive} <span className="text-sm font-semibold text-slate-400">({pPct}%)</span>
          </p>
        </div>
        <div className="text-right">
          <p className="flex items-center justify-end gap-1.5 font-semibold text-slate-600">
            <span className="inline-block size-2.5 rounded-[3px]" style={{ background: CHART.negative }} />
            Aandachtspunten
          </p>
          <p className="text-xl font-extrabold text-slate-900 tabular">
            {negative} <span className="text-sm font-semibold text-slate-400">({nPct}%)</span>
          </p>
        </div>
      </div>
    </div>
  )
}

/** Lijst van meest voorkomende gedragingen met horizontale balk. */
export function BehaviorBars({ items, polarity, empty }: { items: BehaviorCount[]; polarity: 'positive' | 'negative'; empty: string }) {
  if (items.length === 0) return <p className="py-4 text-center text-sm text-slate-400">{empty}</p>
  const max = Math.max(...items.map((i) => i.count))
  const color = polarity === 'positive' ? CHART.positive : CHART.negative
  return (
    <ul className="space-y-2.5">
      {items.map((i) => {
        const sw = swatch(i.color, polarity === 'positive' ? 'emerald' : 'amber')
        return (
          <li key={i.key} className="flex items-center gap-3" title={`${i.name}: ${i.count}×`}>
            <span className="grid size-8 shrink-0 place-items-center rounded-lg" style={{ background: sw.bg, color: sw.fg }}>
              <AppIcon name={i.icon} className="size-4" />
            </span>
            <div className="min-w-0 flex-1">
              <div className="flex items-baseline justify-between gap-2 text-sm">
                <span className="truncate font-semibold text-slate-700">{i.name}</span>
                <span className="shrink-0 font-bold text-slate-900 tabular">{i.count}×</span>
              </div>
              <div className="mt-1 h-1.5 rounded-full bg-slate-100">
                <div className={cx('h-full rounded-full')} style={{ width: `${(i.count / max) * 100}%`, background: color }} />
              </div>
            </div>
          </li>
        )
      })}
    </ul>
  )
}
