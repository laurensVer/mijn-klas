import { useLiveQuery } from 'dexie-react-hooks'
import { subMonths } from 'date-fns'
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { getDb } from '../lib/db'
import { live, softDeleteMany, update } from '../lib/repo'
import { DEFAULT_SETTINGS } from '../lib/seed'
import type { Classroom, ClassroomSettings } from '../lib/types'

/**
 * De actieve klas en haar instellingen. De datastructuur ondersteunt meerdere
 * klassen; de leerkracht kan in de instellingen wisselen of een klas toevoegen.
 */

export type ResolvedSettings = typeof DEFAULT_SETTINGS & ClassroomSettings

interface ClassroomValue {
  classrooms: Classroom[]
  classroom: Classroom | null
  settings: ResolvedSettings
  loading: boolean
  setActiveClassroom: (id: string) => void
  updateSettings: (patch: Partial<ClassroomSettings>) => Promise<void>
}

const ClassroomContext = createContext<ClassroomValue | null>(null)
const ACTIVE_KEY = 'mijn-klas-actieve-klas'

export function ClassroomProvider({ children }: { children: ReactNode }) {
  const classrooms = useLiveQuery(async () => {
    const all = await getDb().classrooms.toArray()
    return live(all).sort((a, b) => a.sort_order - b.sort_order || a.created_at.localeCompare(b.created_at))
  }, [])
  const [activeId, setActiveId] = useState<string | null>(() => {
    try {
      return localStorage.getItem(ACTIVE_KEY)
    } catch {
      return null
    }
  })

  const classroom = useMemo(() => {
    if (!classrooms || classrooms.length === 0) return null
    return classrooms.find((c) => c.id === activeId) ?? classrooms[0]
  }, [classrooms, activeId])

  const settings = useMemo<ResolvedSettings>(
    () => ({ ...DEFAULT_SETTINGS, ...(classroom?.settings ?? {}) }),
    [classroom],
  )

  const setActiveClassroom = useCallback((id: string) => {
    try {
      localStorage.setItem(ACTIVE_KEY, id)
    } catch {
      // Opslag niet beschikbaar (bv. privévenster): enkel voor deze sessie onthouden.
    }
    setActiveId(id)
  }, [])

  const updateSettings = useCallback(
    async (patch: Partial<ClassroomSettings>) => {
      if (!classroom) return
      await update('classrooms', classroom.id, { settings: { ...classroom.settings, ...patch } })
    },
    [classroom],
  )

  // Bewaartermijn toepassen: oudere registraties en observaties automatisch wissen.
  const retention = settings.retentionMonths
  const classroomId = classroom?.id
  useEffect(() => {
    if (!classroomId || !retention) return
    void applyRetention(classroomId, retention)
  }, [classroomId, retention])

  const value = useMemo<ClassroomValue>(
    () => ({
      classrooms: classrooms ?? [],
      classroom,
      settings,
      loading: classrooms === undefined,
      setActiveClassroom,
      updateSettings,
    }),
    [classrooms, classroom, settings, setActiveClassroom, updateSettings],
  )
  return <ClassroomContext.Provider value={value}>{children}</ClassroomContext.Provider>
}

export async function applyRetention(classroomId: string, months: number): Promise<number> {
  const cutoff = subMonths(new Date(), months).toISOString()
  const db = getDb()
  const range = [
    [classroomId, ''],
    [classroomId, cutoff],
  ] as const
  const regs = live(
    await db.registrations.where('[classroom_id+occurred_at]').between(range[0], range[1], true, false).toArray(),
  )
  const obs = live(
    await db.observations.where('[classroom_id+occurred_at]').between(range[0], range[1], true, false).toArray(),
  )
  await softDeleteMany(
    'registrations',
    regs.map((r) => r.id),
  )
  await softDeleteMany(
    'observations',
    obs.map((r) => r.id),
  )
  // Klassterren bevatten geen persoonsgegevens en vallen buiten de bewaartermijn.
  return regs.length + obs.length
}

export function useClassroom(): ClassroomValue {
  const ctx = useContext(ClassroomContext)
  if (!ctx) throw new Error('useClassroom moet binnen ClassroomProvider gebruikt worden')
  return ctx
}

/** Handige variant voor pagina's die enkel renderen wanneer er een klas is. */
export function useActiveClassroom(): ClassroomValue & { classroom: Classroom } {
  const ctx = useClassroom()
  if (!ctx.classroom) throw new Error('Geen actieve klas')
  return ctx as ClassroomValue & { classroom: Classroom }
}
