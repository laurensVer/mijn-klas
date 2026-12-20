import { Check, Minus, TrendingDown, TrendingUp } from 'lucide-react'
import { memo, useEffect, useState } from 'react'
import { onRegistered } from '../lib/events'
import { formatPoints, type ScoreSummary, type Trend } from '../lib/stats'
import type { Student } from '../lib/types'
import { StudentAvatar } from './StudentAvatar'
import { cx } from './ui'

export function ScoreBubble({ value, size = 'md' }: { value: number; size?: 'sm' | 'md' | 'lg' }) {
  const tone =
    value > 0
      ? 'bg-positive-100 text-positive-700'
      : value < 0
        ? 'bg-negative-100 text-negative-700'
        : 'bg-slate-100 text-slate-500'
  const sizes = { sm: 'h-6 min-w-6 px-1.5 text-xs', md: 'h-8 min-w-8 px-2 text-sm', lg: 'h-10 min-w-10 px-3 text-lg' }
  return (
    <span className={cx('inline-flex items-center justify-center rounded-full font-extrabold tabular', tone, sizes[size])}>
      {formatPoints(value)}
    </span>
  )
}

export function Sparkline({ values, className }: { values: number[]; className?: string }) {
  const max = Math.max(1, ...values.map((v) => Math.abs(v)))
  return (
    <span className={cx('inline-flex h-5 items-center gap-[2px]', className)} aria-hidden="true">
      {values.map((v, i) => (
        <span key={i} className="relative flex h-full w-[5px] flex-col justify-center">
          <span
            className={cx(
              'absolute left-0 w-full rounded-[2px]',
              v > 0 ? 'bottom-1/2 bg-positive-500' : v < 0 ? 'top-1/2 bg-negative-500' : 'top-1/2 h-px -translate-y-1/2 bg-slate-300',
            )}
            style={v !== 0 ? { height: `${Math.max(12, (Math.abs(v) / max) * 50)}%` } : undefined}
          />
        </span>
      ))}
    </span>
  )
}

export function TrendIcon({ trend }: { trend: Trend }) {
  if (!trend.hasData) return null
  if (trend.direction === 'up')
    return (
      <span title="Positieve evolutie t.o.v. vorige week" className="text-positive-600">
        <TrendingUp className="size-4" aria-label="stijgend" />
      </span>
    )
  if (trend.direction === 'down')
    return (
      <span title="Minder positief dan vorige week" className="text-negative-500">
        <TrendingDown className="size-4" aria-label="dalend" />
      </span>
    )
  return (
    <span title="Stabiel t.o.v. vorige week" className="text-slate-400">
      <Minus className="size-4" aria-label="stabiel" />
    </span>
  )
}

interface FloatItem {
  id: number
  text: string
  positive: boolean
}

let floatCounter = 0

export const StudentCard = memo(function StudentCard({
  student,
  summary,
  trend,
  showScores,
  selectMode,
  selected,
  registeredToday,
  onClick,
}: {
  student: Student
  summary: ScoreSummary
  trend: Trend
  showScores: boolean
  selectMode: boolean
  selected: boolean
  registeredToday: boolean
  onClick: (s: Student) => void
}) {
  const [floats, setFloats] = useState<FloatItem[]>([])

  useEffect(
    () =>
      onRegistered((e) => {
        if (!e.studentIds.includes(student.id)) return
        const item = { id: ++floatCounter, text: formatPoints(e.points), positive: e.polarity === 'positive' }
        setFloats((f) => [...f, item])
        setTimeout(() => setFloats((f) => f.filter((x) => x.id !== item.id)), 950)
      }),
    [student.id],
  )

  return (
    <button
      type="button"
      onClick={() => onClick(student)}
      aria-pressed={selectMode ? selected : undefined}
      aria-label={`${student.first_name}${showScores ? `, score ${formatPoints(summary.net)}` : ''}`}
      data-testid="student-card"
      data-student={student.first_name}
      className={cx(
        'group relative flex w-full flex-col items-center rounded-3xl bg-white px-1.5 pt-3.5 pb-2.5 text-center shadow-card ring-1 transition select-none sm:px-2 sm:pt-4 sm:pb-3',
        'hover:-translate-y-0.5 hover:shadow-lg active:scale-[0.97]',
        selected ? 'ring-[3px] ring-brand-500' : 'ring-slate-900/5',
      )}
    >
      {selectMode && (
        <span
          className={cx(
            'absolute top-2.5 left-2.5 grid size-6 place-items-center rounded-full border-2 transition',
            selected ? 'border-brand-600 bg-brand-600 text-white' : 'border-slate-300 bg-white',
          )}
          aria-hidden="true"
        >
          {selected && <Check className="size-4" strokeWidth={3} />}
        </span>
      )}
      {registeredToday && !selectMode && (
        <span className="absolute top-3 left-3 size-2 rounded-full bg-brand-400" title="Vandaag al een registratie" />
      )}
      {showScores && (
        <span className="absolute top-1.5 right-1.5 sm:top-2.5 sm:right-2.5">
          <ScoreBubble value={summary.net} size="sm" />
        </span>
      )}

      <span className="relative">
        <StudentAvatar student={student} size="card" className="transition group-hover:scale-105" />
        {floats.map((f) => (
          <span
            key={f.id}
            className={cx(
              'pointer-events-none absolute -top-2 left-1/2 -ml-5 w-10 animate-float-up text-center text-lg font-black drop-shadow',
              f.positive ? 'text-positive-600' : 'text-negative-600',
            )}
          >
            {f.text}
          </span>
        ))}
      </span>

      <span className="mt-1.5 w-full truncate px-1 text-sm font-extrabold text-slate-800 sm:mt-2 sm:text-[15px]">{student.first_name}</span>

      {showScores ? (
        <span className="mt-1 flex items-center gap-1.5 text-[11px] font-bold tabular sm:gap-2 sm:text-xs">
          <span className="text-positive-600" title="Positieve registraties">
            ▲ {summary.positiveCount}
          </span>
          <span className="text-negative-500" title="Aandachtspunten">
            ▼ {summary.negativeCount}
          </span>
        </span>
      ) : (
        <span className="mt-1 h-4" />
      )}
      <span className="mt-1.5 flex h-5 items-center gap-1.5">
        {showScores && <Sparkline values={trend.spark} />}
        {showScores && <TrendIcon trend={trend} />}
      </span>
    </button>
  )
})
