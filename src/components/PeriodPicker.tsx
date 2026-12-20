import { addDays, addMonths, addWeeks, addYears, endOfDay, startOfDay } from 'date-fns'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { useMemo, useState } from 'react'
import { PRESET_LABELS, describeRange, fmt, parseDayKey, rangeForPreset, type DateRange, type RangePreset } from '../lib/dates'
import { useNow } from '../lib/hooks'
import { useActiveClassroom } from '../state/classroom'
import { IconButton, Input, Segmented } from './ui'

export interface PeriodState {
  preset: RangePreset
  setPreset: (p: RangePreset) => void
  customFrom: string
  customTo: string
  setCustomFrom: (v: string) => void
  setCustomTo: (v: string) => void
  range: DateRange
  /** Verschuiving t.o.v. de huidige dag/week/maand/schooljaar (0 = huidige). */
  offset: number
  setOffset: (n: number) => void
}

/** Gedeelde periodekeuze (vandaag, week, maand, schooljaar of zelf kiezen). */
export function usePeriod(initial: RangePreset = 'week'): PeriodState {
  const { settings } = useActiveClassroom()
  const now = useNow()
  const [preset, setPresetRaw] = useState<RangePreset>(initial)
  const [offset, setOffset] = useState(0)
  const setPreset = (p: RangePreset) => {
    setPresetRaw(p)
    setOffset(0)
  }
  const [customFrom, setCustomFrom] = useState(() => fmt.input(new Date(now.getFullYear(), now.getMonth(), 1)))
  const [customTo, setCustomTo] = useState(() => fmt.input(now))
  const range = useMemo<DateRange>(() => {
    if (preset === 'custom') {
      const from = customFrom ? startOfDay(parseDayKey(customFrom)) : startOfDay(now)
      const to = customTo ? endOfDay(parseDayKey(customTo)) : endOfDay(now)
      return from <= to ? { from, to } : { from: startOfDay(to), to: endOfDay(from) }
    }
    const base =
      preset === 'today' ? addDays(now, offset) : preset === 'week' ? addWeeks(now, offset) : preset === 'month' ? addMonths(now, offset) : preset === 'schoolyear' ? addYears(now, offset) : now
    const r = rangeForPreset(preset, base, settings.schoolYearStart)
    // Voor een vorig schooljaar loopt de periode tot het einde van dat schooljaar.
    if (preset === 'schoolyear' && offset < 0) return { from: r.from, to: endOfDay(addDays(addYears(r.from, 1), -1)) }
    return r
  }, [preset, customFrom, customTo, now, settings.schoolYearStart, offset])
  return { preset, setPreset, customFrom, customTo, setCustomFrom, setCustomTo, range, offset, setOffset }
}

const PRESETS: RangePreset[] = ['today', 'week', 'month', 'schoolyear', 'custom']

const NAV_LABELS: Partial<Record<RangePreset, [string, string]>> = {
  today: ['Vorige dag', 'Volgende dag'],
  week: ['Vorige week', 'Volgende week'],
  month: ['Vorige maand', 'Volgende maand'],
  schoolyear: ['Vorig schooljaar', 'Volgend schooljaar'],
}

export function PeriodPicker({ state, className, navigable = false }: { state: PeriodState; className?: string; navigable?: boolean }) {
  const nav = navigable ? NAV_LABELS[state.preset] : undefined
  return (
    <div className={className}>
      <div className="flex flex-wrap items-center gap-2">
        <Segmented<RangePreset>
          value={state.preset}
          onChange={state.setPreset}
          ariaLabel="Periode"
          size="sm"
          options={PRESETS.map((p) => ({ value: p, label: PRESET_LABELS[p] }))}
        />
        {nav && (
          <div className="flex items-center gap-1">
            <IconButton icon={ChevronLeft} label={nav[0]} size="sm" variant="secondary" onClick={() => state.setOffset(state.offset - 1)} />
            <IconButton icon={ChevronRight} label={nav[1]} size="sm" variant="secondary" disabled={state.offset >= 0} onClick={() => state.setOffset(state.offset + 1)} />
            {state.offset !== 0 && (
              <span className="ml-1 text-sm font-semibold text-slate-600 first-letter:uppercase">{describeRange(state.range)}</span>
            )}
          </div>
        )}
      </div>
      {state.preset === 'custom' && (
        <div className="mt-2 flex flex-wrap items-center gap-2 text-sm">
          <label className="flex items-center gap-2">
            <span className="font-semibold text-slate-600">Van</span>
            <Input type="date" className="h-10 w-auto" value={state.customFrom} onChange={(e) => state.setCustomFrom(e.target.value)} />
          </label>
          <label className="flex items-center gap-2">
            <span className="font-semibold text-slate-600">tot</span>
            <Input type="date" className="h-10 w-auto" value={state.customTo} onChange={(e) => state.setCustomTo(e.target.value)} />
          </label>
        </div>
      )}
    </div>
  )
}
