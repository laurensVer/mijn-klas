import { Check, Flag, Gift, History, Lock, PartyPopper, Plus, Settings2, Sparkles, Star, Trash2, Trophy } from 'lucide-react'
import { useMemo, useRef, useState } from 'react'
import { Modal } from '../components/Modal'
import { StarProgress, celebrate } from '../components/StarProgress'
import { RewardsManager } from '../components/RewardsManager'
import { Badge, Button, Card, CardHeader, EmptyState, Field, IconButton, Input, PageHeader, Spinner, cx } from '../components/ui'
import { addStars, claimReward, startNewRound } from '../lib/actions'
import { fmt } from '../lib/dates'
import { useActiveRound, useRewardClaims, useRewards, useStarEvents, useStarRounds } from '../lib/hooks'
import { AppIcon } from '../lib/icons'
import { softDelete } from '../lib/repo'
import type { Reward, StarRound } from '../lib/types'
import { useActiveClassroom } from '../state/classroom'
import { useFeedback } from '../state/feedback'

export function RewardsPage() {
  const { classroom, settings } = useActiveClassroom()
  const round = useActiveRound(classroom.id)
  const rounds = useStarRounds(classroom.id)
  const rewards = useRewards(classroom.id)
  const claims = useRewardClaims(classroom.id)
  const events = useStarEvents(round?.id)
  const { toast, confirm } = useFeedback()
  const [reason, setReason] = useState<string | null>(null)
  const [custom, setCustom] = useState('')
  const [unlocked, setUnlocked] = useState<Reward | null>(null)
  const [goalReached, setGoalReached] = useState(false)
  const [newRoundOpen, setNewRoundOpen] = useState(false)
  const [manageOpen, setManageOpen] = useState(false)
  const busy = useRef(false)

  const total = useMemo(() => (events ?? []).reduce((a, e) => a + e.amount, 0), [events])
  const roundClaims = useMemo(() => (claims ?? []).filter((c) => c.round_id === round?.id), [claims, round])
  const claimedIds = useMemo(() => new Set(roundClaims.map((c) => c.reward_id ?? '')), [roundClaims])
  const nextReward = (rewards ?? []).find((r) => r.stars_required > total)
  const target = round?.target ?? settings.defaultStarTarget

  const give = async (amount: number) => {
    if (!round || busy.current) return
    busy.current = true
    try {
      const before = total
      const id = await addStars({ classroomId: classroom.id, roundId: round.id, amount, reason })
      const after = before + amount
      toast({
        tone: 'star',
        title: `+${amount} ${amount === 1 ? 'ster' : 'sterren'} voor de klas`,
        description: reason ?? undefined,
        undo: () => softDelete('star_events', id),
      })
      setReason(null)
      const crossed = (rewards ?? []).filter((r) => before < r.stars_required && after >= r.stars_required)
      if (crossed.length > 0) {
        setUnlocked(crossed[crossed.length - 1])
        celebrate()
      } else if (before < target && after >= target) {
        setGoalReached(true)
        celebrate()
      }
    } finally {
      busy.current = false
    }
  }

  const claim = async (r: Reward) => {
    if (!round) return
    await claimReward({ classroomId: classroom.id, round, reward: r })
    toast({ title: `“${r.title}” is behaald`, description: 'Toegevoegd aan de historiek van beloningen' })
  }

  if (round === undefined || !rewards) return <Spinner className="py-20" />

  if (round === null) {
    return (
      <div>
        <PageHeader title="Klasbeloningen" />
        <Card>
          <EmptyState
            icon={Star}
            title="Nog geen spaarronde"
            action={<Button variant="primary" icon={Plus} onClick={() => setNewRoundOpen(true)}>Spaarronde starten</Button>}
          >
            Start een spaarronde: de klas verzamelt samen sterren voor leuke beloningen.
          </EmptyState>
        </Card>
        <NewRoundDialog open={newRoundOpen} onClose={() => setNewRoundOpen(false)} current={null} />
      </div>
    )
  }

  const remaining = Math.max(0, target - total)
  const reasons = settings.starReasons

  return (
    <div>
      <PageHeader
        title="Klasbeloningen"
        subtitle="Samen sparen voor een klasbeloning. Enkel positieve klasprestaties tellen mee."
        actions={
          <>
            <Button icon={Settings2} onClick={() => setManageOpen(true)}>
              Beloningen beheren
            </Button>
            <Button icon={Flag} onClick={() => setNewRoundOpen(true)}>
              Nieuwe spaarronde
            </Button>
          </>
        }
      />

      {/* Grote voortgangskaart */}
      <Card className="mb-5 overflow-hidden">
        <div className="bg-gradient-to-br from-star-100 via-white to-brand-50 p-5 sm:p-7">
          <div className="mb-5 flex flex-wrap items-end justify-between gap-4">
            <div>
              <p className="text-sm font-bold text-amber-700">{round.title}</p>
              <p className="flex items-baseline gap-2">
                <span className="text-5xl font-black text-slate-900 tabular sm:text-6xl" data-testid="star-total">
                  {total}
                </span>
                <span className="text-xl font-extrabold text-slate-400">/ {target}</span>
                <Star className="size-8 fill-star-400 text-star-500" aria-hidden="true" />
              </p>
            </div>
            <div className="text-right">
              {remaining > 0 ? (
                <>
                  <p className="text-lg font-extrabold text-slate-800">Nog {remaining} sterren tot het doel</p>
                  {nextReward && (
                    <p className="text-sm font-semibold text-slate-500">
                      Nog {nextReward.stars_required - total} tot <strong className="text-slate-700">{nextReward.title}</strong>
                    </p>
                  )}
                </>
              ) : (
                <p className="flex items-center gap-2 text-lg font-extrabold text-positive-700">
                  <Trophy className="size-5" aria-hidden="true" /> Doel bereikt!
                </p>
              )}
            </div>
          </div>
          <StarProgress total={total} target={target} rewards={rewards} claimedIds={claimedIds} />
        </div>

        {/* Sterren toekennen */}
        <div className="border-t border-amber-100 p-5 sm:p-6">
          <p className="mb-2 text-sm font-bold text-slate-700">Waarvoor verdient de klas sterren? <span className="font-semibold text-slate-400">(optioneel)</span></p>
          <div className="mb-4 flex flex-wrap gap-2">
            {reasons.map((r) => (
              <button
                key={r}
                type="button"
                aria-pressed={reason === r}
                onClick={() => setReason((cur) => (cur === r ? null : r))}
                className={cx(
                  'rounded-full px-3.5 py-2 text-sm font-semibold ring-1 transition',
                  reason === r ? 'bg-amber-500 text-white ring-amber-500' : 'bg-white text-slate-600 ring-slate-200 hover:ring-amber-300',
                )}
              >
                {r}
              </button>
            ))}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {[1, 2, 3, 5].map((n) => (
              <Button key={n} variant="star" size="lg" className="min-w-20 text-lg" onClick={() => void give(n)} data-testid={`add-stars-${n}`}>
                +{n} <Star className="size-5 fill-current" aria-hidden="true" />
              </Button>
            ))}
            <div className="flex items-center gap-2">
              <Input
                type="number"
                min={1}
                max={100}
                inputMode="numeric"
                value={custom}
                onChange={(e) => setCustom(e.target.value)}
                placeholder="Aantal"
                aria-label="Ander aantal sterren"
                className="h-13 w-24"
              />
              <Button
                size="lg"
                onClick={() => {
                  const n = Math.round(Number(custom))
                  if (n >= 1 && n <= 100) {
                    void give(n)
                    setCustom('')
                  }
                }}
                disabled={!(Number(custom) >= 1 && Number(custom) <= 100)}
              >
                Toevoegen
              </Button>
            </div>
          </div>
        </div>
      </Card>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader title="Beloningen in deze ronde" icon={Gift} />
          <ul className="divide-y divide-slate-100 px-5 pb-4">
            {rewards.length === 0 && (
              <EmptyState icon={Gift} title="Nog geen beloningen" action={<Button onClick={() => setManageOpen(true)}>Beloningen toevoegen</Button>} />
            )}
            {rewards.map((r) => {
              const isUnlocked = total >= r.stars_required
              const claimed = claimedIds.has(r.id)
              return (
                <li key={r.id} className="flex items-center gap-3 py-3" data-testid="reward-row">
                  <span
                    className={cx(
                      'grid size-11 shrink-0 place-items-center rounded-2xl',
                      claimed ? 'bg-positive-100 text-positive-700' : isUnlocked ? 'bg-brand-100 text-brand-700' : 'bg-slate-100 text-slate-400',
                    )}
                  >
                    <AppIcon name={r.icon} fallback={Gift} className="size-5" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className={cx('font-bold', isUnlocked ? 'text-slate-800' : 'text-slate-500')}>{r.title}</p>
                    <p className="text-xs text-slate-500">
                      {r.stars_required} sterren
                      {!isUnlocked && ` · nog ${r.stars_required - total}`}
                    </p>
                  </div>
                  {claimed ? (
                    <Badge tone="positive">
                      <Check className="size-3.5" aria-hidden="true" /> Behaald
                    </Badge>
                  ) : isUnlocked ? (
                    <Button size="sm" variant="primary" icon={PartyPopper} onClick={() => void claim(r)}>
                      Markeer als behaald
                    </Button>
                  ) : (
                    <Lock className="size-4 text-slate-300" aria-label="Nog niet ontgrendeld" />
                  )}
                </li>
              )
            })}
          </ul>
        </Card>

        <Card>
          <CardHeader title="Verdiende sterren in deze ronde" icon={Sparkles} subtitle={`Gestart op ${fmt.date(round.started_at)}`} />
          <ul className="max-h-96 divide-y divide-slate-100 overflow-y-auto px-5 pb-4">
            {(events ?? []).length === 0 && <p className="py-6 text-center text-sm text-slate-400">Nog geen sterren verdiend in deze ronde</p>}
            {(events ?? []).map((e) => (
              <li key={e.id} className="flex items-center gap-3 py-2.5 text-sm">
                <span className="w-12 shrink-0 font-black text-amber-500 tabular">+{e.amount} ★</span>
                <span className="min-w-0 flex-1 truncate text-slate-700">{e.reason ?? 'Klasprestatie'}</span>
                <span className="shrink-0 text-xs text-slate-400">{fmt.relative(e.occurred_at)}</span>
                <IconButton
                  icon={Trash2}
                  label="Verwijderen"
                  size="sm"
                  className="hover:bg-rose-50 hover:text-rose-600"
                  onClick={async () => {
                    const ok = await confirm({ title: `${e.amount} ster(ren) verwijderen?`, message: 'Gebruik dit om een vergissing te corrigeren.', confirmLabel: 'Verwijderen', danger: true })
                    if (ok) await softDelete('star_events', e.id)
                  }}
                />
              </li>
            ))}
          </ul>
        </Card>

        <Card className="lg:col-span-2">
          <CardHeader title="Historiek van behaalde beloningen" icon={History} />
          <HistoryList rounds={rounds ?? []} claims={claims ?? []} />
        </Card>
      </div>

      {/* Ontgrendeling */}
      <Modal open={!!unlocked} onClose={() => setUnlocked(null)} title="Beloning ontgrendeld!" size="sm">
        {unlocked && (
          <div className="flex flex-col items-center py-2 text-center">
            <span className="mb-3 grid size-20 animate-pop place-items-center rounded-3xl bg-gradient-to-br from-star-300 to-star-500 text-white shadow-lg shadow-amber-400/40">
              <AppIcon name={unlocked.icon} fallback={Gift} className="size-10" />
            </span>
            <p className="text-2xl font-black text-slate-900">{unlocked.title}</p>
            <p className="mt-1 text-slate-500">De klas heeft samen {unlocked.stars_required} sterren verzameld. Proficiat!</p>
            <div className="mt-5 flex flex-wrap justify-center gap-2">
              <Button variant="ghost" onClick={() => setUnlocked(null)}>
                Later
              </Button>
              <Button
                variant="primary"
                icon={PartyPopper}
                onClick={() => {
                  void claim(unlocked)
                  setUnlocked(null)
                }}
              >
                Markeer als behaald
              </Button>
            </div>
          </div>
        )}
      </Modal>

      <Modal open={goalReached} onClose={() => setGoalReached(false)} title="Spaardoel bereikt!" size="sm">
        <div className="flex flex-col items-center py-2 text-center">
          <Trophy className="mb-3 size-16 animate-pop text-amber-500" aria-hidden="true" />
          <p className="text-slate-600">De klas heeft het doel van {target} sterren gehaald. Wil je meteen een nieuwe spaarronde starten?</p>
          <div className="mt-5 flex gap-2">
            <Button variant="ghost" onClick={() => setGoalReached(false)}>
              Later
            </Button>
            <Button
              variant="primary"
              onClick={() => {
                setGoalReached(false)
                setNewRoundOpen(true)
              }}
            >
              Nieuwe spaarronde
            </Button>
          </div>
        </div>
      </Modal>

      <NewRoundDialog open={newRoundOpen} onClose={() => setNewRoundOpen(false)} current={round} />
      <Modal open={manageOpen} onClose={() => setManageOpen(false)} title="Beloningen beheren" subtitle="Bepaal zelf welke beloningen er zijn en hoeveel sterren ze kosten." size="lg">
        <RewardsManager />
      </Modal>
    </div>
  )
}

function HistoryList({ rounds, claims }: { rounds: StarRound[]; claims: { id: string; round_id: string; reward_title: string; reward_icon: string | null; stars_required: number; claimed_at: string }[] }) {
  if (claims.length === 0 && rounds.filter((r) => r.completed_at).length === 0)
    return <p className="px-5 pb-6 text-center text-sm text-slate-400">Nog geen beloningen behaald. Dat komt eraan!</p>
  return (
    <div className="space-y-4 px-5 pb-5">
      {rounds.map((r) => {
        const list = claims.filter((c) => c.round_id === r.id)
        if (list.length === 0 && !r.completed_at) return null
        return (
          <div key={r.id}>
            <p className="mb-2 text-sm font-extrabold text-slate-700">
              {r.title}{' '}
              <span className="font-semibold text-slate-400">
                · {fmt.date(r.started_at)}
                {r.completed_at ? ` – ${fmt.date(r.completed_at)}` : ' – nu'} · doel {r.target} ★
              </span>
            </p>
            {list.length === 0 ? (
              <p className="text-sm text-slate-400">Geen beloningen behaald in deze ronde.</p>
            ) : (
              <div className="flex flex-wrap gap-2">
                {list.map((c) => (
                  <span key={c.id} className="inline-flex items-center gap-2 rounded-2xl bg-positive-50 px-3 py-2 text-sm ring-1 ring-positive-100">
                    <AppIcon name={c.reward_icon} fallback={Gift} className="size-4 text-positive-700" />
                    <span className="font-bold text-slate-800">{c.reward_title}</span>
                    <span className="text-xs text-slate-500">{fmt.date(c.claimed_at)}</span>
                  </span>
                ))}
              </div>
            )}
          </div>
        )
      })}
    </div>
  )
}

function NewRoundDialog({ open, onClose, current }: { open: boolean; onClose: () => void; current: StarRound | null }) {
  const { classroom, settings, updateSettings } = useActiveClassroom()
  const rounds = useStarRounds(classroom.id)
  const { toast } = useFeedback()
  const [title, setTitle] = useState('')
  const [target, setTarget] = useState(settings.defaultStarTarget)
  const [busy, setBusy] = useState(false)
  const n = (rounds?.length ?? 0) + 1
  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Nieuwe spaarronde starten"
      subtitle={current ? `“${current.title}” wordt afgesloten en bewaard in de historiek.` : undefined}
      size="sm"
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Annuleren
          </Button>
          <Button
            variant="primary"
            loading={busy}
            onClick={async () => {
              setBusy(true)
              try {
                await startNewRound({ classroomId: classroom.id, current, title: title || `Spaarronde ${n}`, target })
                if (target !== settings.defaultStarTarget) await updateSettings({ defaultStarTarget: target })
                toast({ title: 'Nieuwe spaarronde gestart', description: `Doel: ${target} sterren` })
                setTitle('')
                onClose()
              } finally {
                setBusy(false)
              }
            }}
          >
            Starten
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <Field label="Naam" htmlFor="round-title">
          <Input id="round-title" value={title} placeholder={`Spaarronde ${n}`} maxLength={80} onChange={(e) => setTitle(e.target.value)} />
        </Field>
        <Field label="Doel (aantal sterren)" htmlFor="round-target">
          <Input id="round-target" type="number" min={1} max={10000} inputMode="numeric" value={target} onChange={(e) => setTarget(Math.max(1, Number(e.target.value) || 1))} />
        </Field>
      </div>
    </Modal>
  )
}

