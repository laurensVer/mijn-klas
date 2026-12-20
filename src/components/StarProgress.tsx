import confetti from 'canvas-confetti'
import { Check, Gift } from 'lucide-react'
import { AppIcon } from '../lib/icons'
import type { Reward } from '../lib/types'
import { cx } from './ui'

export function celebrate(): void {
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
  const colors = ['#fbbf24', '#f59e0b', '#6e68e0', '#10b981', '#f472b6']
  void confetti({ particleCount: 140, spread: 80, origin: { y: 0.6 }, colors, zIndex: 100 })
  setTimeout(() => void confetti({ particleCount: 80, angle: 60, spread: 60, origin: { x: 0, y: 0.7 }, colors, zIndex: 100 }), 250)
  setTimeout(() => void confetti({ particleCount: 80, angle: 120, spread: 60, origin: { x: 1, y: 0.7 }, colors, zIndex: 100 }), 400)
}

/** De grote sterrenbalk met mijlpalen (beloningen) erop. */
export function StarProgress({
  total,
  target,
  rewards,
  claimedIds,
  compact = false,
}: {
  total: number
  target: number
  rewards: Reward[]
  claimedIds: Set<string>
  compact?: boolean
}) {
  const scale = Math.max(target, ...rewards.map((r) => r.stars_required), 1)
  const pct = Math.min(100, (total / scale) * 100)
  return (
    <div className={cx('relative', compact ? 'pt-1 pb-1' : 'pt-2 pb-9')}>
      <div
        className={cx('relative w-full overflow-hidden rounded-full bg-star-100 ring-1 ring-amber-200/60', compact ? 'h-4' : 'h-7')}
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={target}
        aria-valuenow={total}
        aria-label={`${total} van ${target} sterren`}
      >
        <div
          className="h-full rounded-full bg-gradient-to-r from-star-300 via-star-400 to-star-500 transition-[width] duration-700 ease-out"
          style={{ width: `${pct}%` }}
        >
          {!compact && (
            <div className="h-full w-full bg-[repeating-linear-gradient(45deg,rgba(255,255,255,.25)_0_10px,transparent_10px_20px)]" />
          )}
        </div>
      </div>
      {!compact &&
        rewards.map((r) => {
          const left = Math.min(100, (r.stars_required / scale) * 100)
          const unlocked = total >= r.stars_required
          const claimed = claimedIds.has(r.id)
          return (
            <div
              key={r.id}
              className="absolute top-0 flex -translate-x-1/2 flex-col items-center"
              style={{ left: `clamp(16px, ${left}%, calc(100% - 16px))` }}
              title={`${r.title} – ${r.stars_required} sterren`}
            >
              <span
                className={cx(
                  'grid size-11 place-items-center rounded-full border-[3px] border-white shadow-md transition',
                  claimed ? 'bg-positive-500 text-white' : unlocked ? 'animate-pop bg-brand-600 text-white' : 'bg-white text-slate-400',
                )}
              >
                {claimed ? <Check className="size-5" strokeWidth={3} /> : <AppIcon name={r.icon} fallback={Gift} className="size-5" />}
              </span>
              <span className={cx('mt-0.5 text-xs font-extrabold tabular', unlocked ? 'text-amber-700' : 'text-slate-400')}>
                {r.stars_required}
              </span>
            </div>
          )
        })}
    </div>
  )
}

