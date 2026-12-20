import { Gift, Pencil, Plus, Trash2 } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useRewards } from '../lib/hooks'
import { AppIcon, ICON_GROUPS } from '../lib/icons'
import { insert, softDelete, update } from '../lib/repo'
import type { Reward } from '../lib/types'
import { useActiveClassroom } from '../state/classroom'
import { useFeedback } from '../state/feedback'
import { Modal } from './Modal'
import { Button, EmptyState, Field, IconButton, Input, Textarea, cx } from './ui'

/** Beheer van de beloningsbibliotheek (titel, icoon en benodigde sterren). */
export function RewardsManager() {
  const { classroom } = useActiveClassroom()
  const rewards = useRewards(classroom.id)
  const { confirm, toast } = useFeedback()
  const [editing, setEditing] = useState<Reward | 'new' | null>(null)

  const remove = async (r: Reward) => {
    const ok = await confirm({
      title: `“${r.title}” verwijderen?`,
      message: 'Eerder behaalde beloningen blijven zichtbaar in de historiek.',
      confirmLabel: 'Verwijderen',
      danger: true,
    })
    if (!ok) return
    await softDelete('rewards', r.id)
    toast({ tone: 'info', title: 'Beloning verwijderd' })
  }

  return (
    <div>
      {rewards && rewards.length === 0 ? (
        <EmptyState icon={Gift} title="Nog geen beloningen" />
      ) : (
        <ul className="divide-y divide-slate-100">
          {rewards?.map((r) => (
            <li key={r.id} className="flex items-center gap-3 py-2.5">
              <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-star-100 text-amber-600">
                <AppIcon name={r.icon} fallback={Gift} className="size-5" />
              </span>
              <div className="min-w-0 flex-1">
                <p className="truncate font-bold text-slate-800">{r.title}</p>
                {r.description && <p className="truncate text-xs text-slate-500">{r.description}</p>}
              </div>
              <span className="shrink-0 rounded-full bg-star-100 px-2.5 py-1 text-sm font-extrabold text-amber-800 tabular">
                {r.stars_required} ★
              </span>
              <IconButton icon={Pencil} label="Aanpassen" size="sm" onClick={() => setEditing(r)} />
              <IconButton icon={Trash2} label="Verwijderen" size="sm" className="hover:bg-rose-50 hover:text-rose-600" onClick={() => void remove(r)} />
            </li>
          ))}
        </ul>
      )}
      <Button className="mt-3" icon={Plus} onClick={() => setEditing('new')}>
        Beloning toevoegen
      </Button>
      <RewardDialog reward={editing} classroomId={classroom.id} onClose={() => setEditing(null)} />
    </div>
  )
}

function RewardDialog({ reward, classroomId, onClose }: { reward: Reward | 'new' | null; classroomId: string; onClose: () => void }) {
  const { toast } = useFeedback()
  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')
  const [stars, setStars] = useState(20)
  const [icon, setIcon] = useState('gift')
  useEffect(() => {
    if (!reward) return
    if (reward === 'new') {
      setTitle('')
      setDescription('')
      setStars(20)
      setIcon('gift')
    } else {
      setTitle(reward.title)
      setDescription(reward.description ?? '')
      setStars(reward.stars_required)
      setIcon(reward.icon ?? 'gift')
    }
  }, [reward])

  const save = async () => {
    if (!title.trim()) return
    const data = {
      title: title.trim().slice(0, 80),
      description: description.trim() || null,
      stars_required: Math.max(1, Math.min(10000, Math.round(stars) || 1)),
      icon,
    }
    if (reward === 'new') {
      await insert('rewards', { ...data, classroom_id: classroomId, is_active: true, sort_order: 0 })
      toast({ title: 'Beloning toegevoegd' })
    } else if (reward) {
      await update('rewards', reward.id, data)
      toast({ title: 'Beloning aangepast' })
    }
    onClose()
  }

  return (
    <Modal
      open={!!reward}
      onClose={onClose}
      title={reward === 'new' ? 'Nieuwe beloning' : 'Beloning aanpassen'}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Annuleren
          </Button>
          <Button variant="primary" onClick={save} disabled={!title.trim()}>
            Opslaan
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-[1fr_140px]">
          <Field label="Beloning" htmlFor="rw-title">
            <Input id="rw-title" value={title} maxLength={80} onChange={(e) => setTitle(e.target.value)} placeholder="Bv. filmnamiddag" data-autofocus />
          </Field>
          <Field label="Aantal sterren" htmlFor="rw-stars">
            <Input id="rw-stars" type="number" min={1} max={10000} inputMode="numeric" value={stars} onChange={(e) => setStars(Number(e.target.value))} />
          </Field>
        </div>
        <Field label="Omschrijving (optioneel)" htmlFor="rw-desc">
          <Textarea id="rw-desc" rows={2} maxLength={400} value={description} onChange={(e) => setDescription(e.target.value)} />
        </Field>
        <IconPicker value={icon} onChange={setIcon} groups={['Beloningen', 'Positief']} />
      </div>
    </Modal>
  )
}

export function IconPicker({ value, onChange, groups }: { value: string; onChange: (v: string) => void; groups?: string[] }) {
  const list = ICON_GROUPS.filter((g) => !groups || groups.includes(g.label))
  return (
    <div>
      <p className="mb-2 text-sm font-semibold text-slate-700">Icoon</p>
      <div className="max-h-48 space-y-2 overflow-y-auto rounded-2xl bg-slate-50 p-2">
        {list.map((g) => (
          <div key={g.label}>
            <p className="mb-1 px-1 text-[11px] font-bold tracking-wide text-slate-400 uppercase">{g.label}</p>
            <div className="grid grid-cols-8 gap-1 sm:grid-cols-10">
              {[...new Set(g.keys)].map((k) => (
                <button
                  key={k}
                  type="button"
                  onClick={() => onChange(k)}
                  aria-label={`Icoon ${k}`}
                  aria-pressed={value === k}
                  className={cx(
                    'grid aspect-square place-items-center rounded-xl transition',
                    value === k ? 'bg-brand-600 text-white' : 'bg-white text-slate-600 hover:bg-brand-50 hover:text-brand-700',
                  )}
                >
                  <AppIcon name={k} className="size-5" />
                </button>
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}
