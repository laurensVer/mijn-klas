import { ArrowDown, ArrowUp, Eye, EyeOff, FolderPlus, Pencil, Plus, Tag, Trash2 } from 'lucide-react'
import { useEffect, useState } from 'react'
import { countBehaviorUsage } from '../lib/actions'
import { SWATCHES, swatch } from '../lib/colors'
import { useBehaviors, useCategories } from '../lib/hooks'
import { AppIcon } from '../lib/icons'
import { insert, softDelete, update, updateMany } from '../lib/repo'
import { formatPoints } from '../lib/stats'
import type { Behavior, BehaviorCategory, Polarity } from '../lib/types'
import { useActiveClassroom } from '../state/classroom'
import { useFeedback } from '../state/feedback'
import { Modal } from './Modal'
import { IconPicker } from './RewardsManager'
import { Badge, Button, Field, IconButton, Input, Segmented, Select, cx } from './ui'

/** Beheer van gedragingen (punten, iconen, kleuren) en eigen categorieën. */
export function BehaviorsManager() {
  const { classroom } = useActiveClassroom()
  const behaviors = useBehaviors(classroom.id, { includeInactive: true })
  const categories = useCategories(classroom.id)
  const { confirm, toast } = useFeedback()
  const [polarity, setPolarity] = useState<Polarity>('positive')
  const [editing, setEditing] = useState<Behavior | 'new' | null>(null)
  const [editingCat, setEditingCat] = useState<BehaviorCategory | 'new' | null>(null)

  const list = (behaviors ?? []).filter((b) => b.polarity === polarity)
  const catName = (id: string | null) => categories?.find((c) => c.id === id)?.name

  const move = async (b: Behavior, dir: -1 | 1) => {
    const idx = list.findIndex((x) => x.id === b.id)
    const other = list[idx + dir]
    if (!other) return
    // Herschrijf de volgorde zodat ze altijd uniek en opeenvolgend is.
    const order = [...list]
    order[idx] = other
    order[idx + dir] = b
    await Promise.all(order.map((x, i) => (x.sort_order !== i ? update('behaviors', x.id, { sort_order: i }) : null)))
  }

  const remove = async (b: Behavior) => {
    const used = await countBehaviorUsage(b.id)
    const ok = await confirm({
      title: `“${b.name}” verwijderen?`,
      message:
        used > 0
          ? `Deze gedraging werd al ${used} keer geregistreerd. Die registraties blijven bewaard in de historiek. Wil je ze enkel verbergen in het snelmenu? Kies dan voor "verbergen".`
          : 'De gedraging verdwijnt uit het snelmenu.',
      confirmLabel: 'Verwijderen',
      danger: true,
    })
    if (!ok) return
    await softDelete('behaviors', b.id)
    toast({ tone: 'info', title: 'Gedraging verwijderd' })
  }

  const removeCategory = async (c: BehaviorCategory) => {
    const ok = await confirm({
      title: `Categorie “${c.name}” verwijderen?`,
      message: 'De gedragingen in deze categorie blijven bestaan, maar zonder categorie.',
      confirmLabel: 'Verwijderen',
      danger: true,
    })
    if (!ok) return
    const ids = (behaviors ?? []).filter((b) => b.category_id === c.id).map((b) => b.id)
    await updateMany('behaviors', ids, { category_id: null })
    await softDelete('behavior_categories', c.id)
  }

  return (
    <div className="space-y-6">
      <div>
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <Segmented<Polarity>
            value={polarity}
            onChange={setPolarity}
            options={[
              { value: 'positive', label: `Positief (${(behaviors ?? []).filter((b) => b.polarity === 'positive').length})` },
              { value: 'negative', label: `Aandachtspunten (${(behaviors ?? []).filter((b) => b.polarity === 'negative').length})` },
            ]}
          />
          <Button variant="primary" icon={Plus} onClick={() => setEditing('new')}>
            Gedraging toevoegen
          </Button>
        </div>
        <ul className="divide-y divide-slate-100 rounded-2xl ring-1 ring-slate-100">
          {list.map((b, i) => {
            const sw = swatch(b.color, b.polarity === 'positive' ? 'emerald' : 'amber')
            return (
              <li key={b.id} className={cx('flex items-center gap-3 px-3 py-2.5', !b.is_active && 'opacity-50')}>
                <span className="grid size-10 shrink-0 place-items-center rounded-xl" style={{ background: sw.bg, color: sw.fg }}>
                  <AppIcon name={b.icon} className="size-5" />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate font-bold text-slate-800">{b.name}</p>
                  <p className="truncate text-xs text-slate-500">
                    {catName(b.category_id) ?? 'Geen categorie'}
                    {!b.is_active && ' · verborgen in het snelmenu'}
                  </p>
                </div>
                <Badge tone={b.polarity === 'positive' ? 'positive' : 'negative'}>{formatPoints(b.points)}</Badge>
                <div className="flex items-center">
                  <IconButton icon={ArrowUp} label="Hoger plaatsen" size="sm" disabled={i === 0} onClick={() => void move(b, -1)} />
                  <IconButton icon={ArrowDown} label="Lager plaatsen" size="sm" disabled={i === list.length - 1} onClick={() => void move(b, 1)} />
                  <IconButton
                    icon={b.is_active ? Eye : EyeOff}
                    label={b.is_active ? 'Verbergen in het snelmenu' : 'Tonen in het snelmenu'}
                    size="sm"
                    onClick={() => void update('behaviors', b.id, { is_active: !b.is_active })}
                  />
                  <IconButton icon={Pencil} label="Aanpassen" size="sm" onClick={() => setEditing(b)} />
                  <IconButton icon={Trash2} label="Verwijderen" size="sm" className="hover:bg-rose-50 hover:text-rose-600" onClick={() => void remove(b)} />
                </div>
              </li>
            )
          })}
          {list.length === 0 && <li className="p-6 text-center text-sm text-slate-400">Nog geen gedragingen.</li>}
        </ul>
      </div>

      <div>
        <div className="mb-2 flex items-center justify-between">
          <h3 className="font-extrabold text-slate-800">Eigen categorieën</h3>
          <Button size="sm" icon={FolderPlus} onClick={() => setEditingCat('new')}>
            Categorie toevoegen
          </Button>
        </div>
        <div className="flex flex-wrap gap-2">
          {categories?.map((c) => {
            const sw = swatch(c.color, 'slate')
            return (
              <span key={c.id} className="inline-flex items-center gap-1 rounded-full py-1 pr-1 pl-3 text-sm font-bold" style={{ background: sw.bg, color: sw.fg }}>
                <AppIcon name={c.icon} fallback={Tag} className="size-4" />
                <span className="ml-1">{c.name}</span>
                <button type="button" className="grid size-7 place-items-center rounded-full hover:bg-white/60" aria-label={`${c.name} aanpassen`} onClick={() => setEditingCat(c)}>
                  <Pencil className="size-3.5" aria-hidden="true" />
                </button>
                <button type="button" className="grid size-7 place-items-center rounded-full hover:bg-white/60" aria-label={`${c.name} verwijderen`} onClick={() => void removeCategory(c)}>
                  <Trash2 className="size-3.5" aria-hidden="true" />
                </button>
              </span>
            )
          })}
        </div>
      </div>

      <BehaviorDialog
        behavior={editing}
        defaultPolarity={polarity}
        categories={categories ?? []}
        classroomId={classroom.id}
        nextOrder={list.length}
        onClose={() => setEditing(null)}
      />
      <CategoryDialog category={editingCat} classroomId={classroom.id} onClose={() => setEditingCat(null)} />
    </div>
  )
}

function ColorPicker({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  return (
    <div>
      <p className="mb-2 text-sm font-semibold text-slate-700">Kleur</p>
      <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label="Kleur">
        {SWATCHES.map((s) => (
          <button
            key={s.key}
            type="button"
            role="radio"
            aria-checked={value === s.key}
            aria-label={s.label}
            onClick={() => onChange(s.key)}
            className={cx('size-8 rounded-full ring-offset-2 transition', value === s.key && 'ring-2 ring-brand-500')}
            style={{ backgroundColor: s.bg, boxShadow: `inset 0 0 0 2px ${s.ring}` }}
          />
        ))}
      </div>
    </div>
  )
}

function BehaviorDialog({
  behavior,
  defaultPolarity,
  categories,
  classroomId,
  nextOrder,
  onClose,
}: {
  behavior: Behavior | 'new' | null
  defaultPolarity: Polarity
  categories: BehaviorCategory[]
  classroomId: string
  nextOrder: number
  onClose: () => void
}) {
  const { toast } = useFeedback()
  const [name, setName] = useState('')
  const [polarity, setPolarity] = useState<Polarity>('positive')
  const [points, setPoints] = useState(1)
  const [categoryId, setCategoryId] = useState('')
  const [icon, setIcon] = useState('star')
  const [color, setColor] = useState('emerald')
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!behavior) return
    setError(null)
    if (behavior === 'new') {
      setName('')
      setPolarity(defaultPolarity)
      setPoints(1)
      setCategoryId('')
      setIcon(defaultPolarity === 'positive' ? 'thumbs-up' : 'triangle-alert')
      setColor(defaultPolarity === 'positive' ? 'emerald' : 'amber')
    } else {
      setName(behavior.name)
      setPolarity(behavior.polarity)
      setPoints(Math.abs(behavior.points))
      setCategoryId(behavior.category_id ?? '')
      setIcon(behavior.icon ?? 'star')
      setColor(behavior.color ?? 'emerald')
    }
  }, [behavior, defaultPolarity])

  const save = async () => {
    if (!name.trim()) {
      setError('Geef de gedraging een naam.')
      return
    }
    const abs = Math.max(0, Math.min(20, Math.round(points) || 0))
    const data = {
      name: name.trim().slice(0, 80),
      polarity,
      points: polarity === 'positive' ? abs : -abs,
      category_id: categoryId || null,
      icon,
      color,
    }
    if (behavior === 'new') {
      await insert('behaviors', { ...data, classroom_id: classroomId, is_active: true, sort_order: nextOrder })
      toast({ title: 'Gedraging toegevoegd' })
    } else if (behavior) {
      await update('behaviors', behavior.id, data)
      toast({ title: 'Gedraging aangepast', description: 'Eerdere registraties behouden hun oorspronkelijke punten.' })
    }
    onClose()
  }

  return (
    <Modal
      open={!!behavior}
      onClose={onClose}
      title={behavior === 'new' ? 'Nieuwe gedraging' : 'Gedraging aanpassen'}
      size="lg"
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Annuleren
          </Button>
          <Button variant="primary" onClick={save}>
            Opslaan
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <Segmented<Polarity>
          value={polarity}
          onChange={(p) => {
            setPolarity(p)
            setColor(p === 'positive' ? 'emerald' : 'amber')
          }}
          options={[
            { value: 'positive', label: 'Positief gedrag (+)' },
            { value: 'negative', label: 'Aandachtspunt (−)' },
          ]}
        />
        <div className="grid gap-4 sm:grid-cols-[1fr_120px]">
          <Field label="Naam" htmlFor="bh-name" error={error}>
            <Input id="bh-name" value={name} maxLength={80} onChange={(e) => setName(e.target.value)} placeholder="Bv. netjes opgeruimd" data-autofocus />
          </Field>
          <Field label={polarity === 'positive' ? 'Punten (+)' : 'Punten (−)'} htmlFor="bh-pts" hint="0 tot 20">
            <Input id="bh-pts" type="number" min={0} max={20} inputMode="numeric" value={points} onChange={(e) => setPoints(Number(e.target.value))} />
          </Field>
        </div>
        <Field label="Categorie" htmlFor="bh-cat">
          <Select id="bh-cat" value={categoryId} onChange={(e) => setCategoryId(e.target.value)}>
            <option value="">Geen categorie</option>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </Select>
        </Field>
        <IconPicker value={icon} onChange={setIcon} groups={polarity === 'positive' ? ['Positief', 'Beloningen'] : ['Aandachtspunten', 'Positief']} />
        <ColorPicker value={color} onChange={setColor} />
      </div>
    </Modal>
  )
}

function CategoryDialog({ category, classroomId, onClose }: { category: BehaviorCategory | 'new' | null; classroomId: string; onClose: () => void }) {
  const [name, setName] = useState('')
  const [icon, setIcon] = useState('star')
  const [color, setColor] = useState('indigo')
  useEffect(() => {
    if (!category) return
    if (category === 'new') {
      setName('')
      setIcon('star')
      setColor('indigo')
    } else {
      setName(category.name)
      setIcon(category.icon ?? 'star')
      setColor(category.color ?? 'indigo')
    }
  }, [category])
  const save = async () => {
    if (!name.trim()) return
    if (category === 'new') await insert('behavior_categories', { classroom_id: classroomId, name: name.trim().slice(0, 60), icon, color, sort_order: 99 })
    else if (category) await update('behavior_categories', category.id, { name: name.trim().slice(0, 60), icon, color })
    onClose()
  }
  return (
    <Modal
      open={!!category}
      onClose={onClose}
      title={category === 'new' ? 'Nieuwe categorie' : 'Categorie aanpassen'}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Annuleren
          </Button>
          <Button variant="primary" onClick={save} disabled={!name.trim()}>
            Opslaan
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <Field label="Naam" htmlFor="cat-name">
          <Input id="cat-name" value={name} maxLength={60} onChange={(e) => setName(e.target.value)} placeholder="Bv. Taal, Wiskunde, Speeltijd" data-autofocus />
        </Field>
        <IconPicker value={icon} onChange={setIcon} />
        <ColorPicker value={color} onChange={setColor} />
      </div>
    </Modal>
  )
}
