import { addMinutes, isWeekend, setHours, setMinutes, startOfDay, subDays } from 'date-fns'
import { colorForText } from './colors'
import { schoolYearLabel } from './dates'
import { insert, insertMany, newId, update } from './repo'
import type {
  Behavior,
  Classroom,
  ClassroomSettings,
  Observation,
  Polarity,
  Registration,
  StarEvent,
} from './types'

/** Standaardinstellingen voor een nieuwe klas. */
export const DEFAULT_SETTINGS: Required<Omit<ClassroomSettings, 'demoStudentIds' | 'demoStarEventIds' | 'teacherName' | 'schoolName'>> = {
  scorePeriod: 'week',
  schoolYearStart: '09-01',
  confirmRegistrations: false,
  showScores: true,
  retentionMonths: null,
  reportIncludeObservations: true,
  reportIncludeNotes: true,
  defaultStarTarget: 100,
  starReasons: [
    'Iedereen heeft goed samengewerkt',
    'De klas was bijzonder rustig',
    'Iedereen heeft goed meegedaan',
    'De leerlingen hebben elkaar geholpen',
    'Gezamenlijk doel bereikt',
    'Iedereen heeft goed geluisterd',
  ],
}

interface CategorySeed {
  key: string
  name: string
  icon: string
  color: string
}

const CATEGORIES: CategorySeed[] = [
  { key: 'werk', name: 'Werkhouding', icon: 'pencil', color: 'sky' },
  { key: 'sociaal', name: 'Sociaal', icon: 'heart-handshake', color: 'pink' },
  { key: 'gedrag', name: 'Gedrag en luisteren', icon: 'ear', color: 'violet' },
]

interface BehaviorSeed {
  name: string
  points: number
  polarity: Polarity
  icon: string
  color: string
  cat: string
}

export const DEFAULT_BEHAVIORS: BehaviorSeed[] = [
  { name: 'Goed gewerkt', points: 1, polarity: 'positive', icon: 'thumbs-up', color: 'emerald', cat: 'werk' },
  { name: 'Extra inspanning geleverd', points: 2, polarity: 'positive', icon: 'mountain', color: 'emerald', cat: 'werk' },
  { name: 'Andere leerling geholpen', points: 2, polarity: 'positive', icon: 'hand-helping', color: 'teal', cat: 'sociaal' },
  { name: 'Zeer goed samengewerkt', points: 2, polarity: 'positive', icon: 'users', color: 'teal', cat: 'sociaal' },
  { name: 'Zelfstandig gewerkt', points: 1, polarity: 'positive', icon: 'user-check', color: 'emerald', cat: 'werk' },
  { name: 'Goed geluisterd', points: 1, polarity: 'positive', icon: 'ear', color: 'lime', cat: 'gedrag' },
  { name: 'Extra taak uitgevoerd', points: 2, polarity: 'positive', icon: 'clipboard-check', color: 'emerald', cat: 'werk' },
  { name: 'Uitstekend gedrag', points: 3, polarity: 'positive', icon: 'trophy', color: 'lime', cat: 'gedrag' },
  { name: 'Eigen initiatief genomen', points: 2, polarity: 'positive', icon: 'lightbulb', color: 'emerald', cat: 'werk' },
  { name: 'Doorzettingsvermogen getoond', points: 2, polarity: 'positive', icon: 'flame', color: 'emerald', cat: 'werk' },
  { name: 'Respectvol gedrag', points: 1, polarity: 'positive', icon: 'heart', color: 'teal', cat: 'sociaal' },
  { name: 'Creatief meegedacht', points: 2, polarity: 'positive', icon: 'palette', color: 'emerald', cat: 'werk' },
  { name: 'Niet geluisterd', points: -1, polarity: 'negative', icon: 'ear', color: 'amber', cat: 'gedrag' },
  { name: 'Andere leerlingen gestoord', points: -1, polarity: 'negative', icon: 'volume-2', color: 'amber', cat: 'gedrag' },
  { name: 'Niet aan de opdracht gewerkt', points: -1, polarity: 'negative', icon: 'hourglass', color: 'orange', cat: 'werk' },
  { name: 'Herhaaldelijk door de les gepraat', points: -1, polarity: 'negative', icon: 'message-circle-off', color: 'amber', cat: 'gedrag' },
  { name: 'Respectloos gedrag', points: -2, polarity: 'negative', icon: 'shield-alert', color: 'rose', cat: 'sociaal' },
  { name: 'Herhaaldelijk regels overtreden', points: -2, polarity: 'negative', icon: 'ban', color: 'rose', cat: 'gedrag' },
  { name: 'Materiaal verkeerd gebruikt', points: -1, polarity: 'negative', icon: 'scissors', color: 'orange', cat: 'werk' },
  { name: 'Andere leerlingen lastiggevallen', points: -2, polarity: 'negative', icon: 'hand', color: 'rose', cat: 'sociaal' },
]

export const DEFAULT_REWARDS = [
  { title: '10 minuten extra speeltijd', stars_required: 20, icon: 'sun' },
  { title: 'Spelletjesmoment', stars_required: 40, icon: 'dices' },
  { title: 'Buitenles', stars_required: 60, icon: 'tree-pine' },
  { title: 'Filmnamiddag', stars_required: 80, icon: 'popcorn' },
  { title: 'Speciale klasactiviteit', stars_required: 100, icon: 'party-popper' },
]

const DEMO_STUDENTS: [string, string, string][] = [
  ['Emma', 'Peeters', '🦊'],
  ['Noah', 'Janssens', '🐼'],
  ['Olivia', 'Maes', '🦄'],
  ['Liam', 'Jacobs', '🦁'],
  ['Louise', 'Mertens', '🦋'],
  ['Arthur', 'Willems', '🐯'],
  ['Mila', 'Claes', '🐰'],
  ['Jules', 'Goossens', '🐸'],
  ['Elena', 'Wouters', '🌻'],
  ['Lucas', 'De Smet', '🚀'],
  ['Nora', 'Dubois', '🐨'],
  ['Adam', 'Hermans', '⚽'],
  ['Marie', 'Aerts', '🐞'],
  ['Victor', 'Lambrechts', '🦖'],
  ['Lena', 'Martens', '🐧'],
  ['Finn', 'Verstraete', '🐻'],
  ['Ella', 'Van den Broeck', '🦩'],
  ['Mohamed', 'El Amrani', '🦉'],
  ['Lotte', 'Vermeulen', '🐝'],
  ['Seppe', 'Pauwels', '🐢'],
  ['Yasmine', 'Benali', '🐬'],
  ['Wout', 'Desmet', '🦔'],
]

const DEMO_OBSERVATIONS: [string, Observation['tone']][] = [
  ['Had vandaag moeite met concentreren tijdens wiskunde.', 'attention'],
  ['Heeft spontaan een klasgenoot geholpen met de leesopdracht.', 'positive'],
  ['Had een moeilijke ochtend, na de speeltijd ging het beter.', 'neutral'],
  ['Grote vooruitgang bij het zelfstandig plannen van het weekwerk.', 'positive'],
  ['Werkt rustiger wanneer hij/zij vooraan zit.', 'neutral'],
  ['Vertelde trots over het spreekbeurtonderwerp.', 'positive'],
]

/** Eenvoudige, deterministische pseudo-randomgenerator voor voorbeeldgegevens. */
function rng(seed: number) {
  let s = seed >>> 0
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0
    return s / 2 ** 32
  }
}

export interface SeedOptions {
  name: string
  schoolYear?: string
  teacherName?: string
  withDemo: boolean
}

/** Maakt een nieuwe klas aan met standaardgedragingen, beloningen en een eerste spaarronde. */
export async function createClassroom(opts: SeedOptions): Promise<Classroom> {
  const classroom = await insert('classrooms', {
    name: opts.name.trim() || 'Mijn klas',
    school_year: opts.schoolYear ?? schoolYearLabel(),
    settings: { ...DEFAULT_SETTINGS, teacherName: opts.teacherName },
    sort_order: 0,
  })
  const cid = classroom.id

  const catIds = new Map<string, string>()
  await insertMany(
    'behavior_categories',
    CATEGORIES.map((c, i) => {
      const id = newId()
      catIds.set(c.key, id)
      return { id, classroom_id: cid, name: c.name, icon: c.icon, color: c.color, sort_order: i }
    }),
  )

  const behaviors = await insertMany(
    'behaviors',
    DEFAULT_BEHAVIORS.map((b, i) => ({
      classroom_id: cid,
      category_id: catIds.get(b.cat) ?? null,
      name: b.name,
      polarity: b.polarity,
      points: b.points,
      icon: b.icon,
      color: b.color,
      is_active: true,
      sort_order: i,
    })),
  )

  await insertMany(
    'rewards',
    DEFAULT_REWARDS.map((r, i) => ({
      classroom_id: cid,
      title: r.title,
      description: null,
      icon: r.icon,
      stars_required: r.stars_required,
      is_active: true,
      sort_order: i,
    })),
  )

  const round = await insert('star_rounds', {
    classroom_id: cid,
    title: 'Spaarronde 1',
    target: DEFAULT_SETTINGS.defaultStarTarget,
    started_at: new Date().toISOString(),
    completed_at: null,
  })

  if (opts.withDemo) {
    const demo = await seedDemoData(classroom, behaviors, round.id)
    const settings = { ...classroom.settings, demoStudentIds: demo.studentIds, demoStarEventIds: demo.starEventIds }
    await update('classrooms', cid, { settings })
    return { ...classroom, settings }
  }
  return classroom
}

/** Voegt realistische voorbeeldleerlingen met enkele weken historiek toe. */
export async function seedDemoData(
  classroom: Classroom,
  behaviors: Behavior[],
  roundId: string,
): Promise<{ studentIds: string[]; starEventIds: string[] }> {
  const rand = rng(20261219)
  const now = new Date()
  const cid = classroom.id
  const students = await insertMany(
    'students',
    DEMO_STUDENTS.map(([first, last, emoji], i) => ({
      classroom_id: cid,
      first_name: first,
      last_name: last,
      avatar_emoji: emoji,
      avatar_color: colorForText(first),
      photo: null,
      notes: null,
      start_date: null,
      status: 'active' as const,
      sort_order: i,
    })),
  )

  const pos = behaviors.filter((b) => b.polarity === 'positive')
  const neg = behaviors.filter((b) => b.polarity === 'negative')
  const regs: Omit<Registration, 'updated_at' | 'deleted_at'>[] = []
  students.forEach((s, idx) => {
    // Elke leerling krijgt een eigen profiel: sommigen vaker positief, enkelen
    // met wat meer aandachtspunten, en enkelen met een duidelijke vooruitgang.
    const posRate = 0.6 + rand() * 1.2
    const negRate = idx % 7 === 3 ? 0.9 : idx % 5 === 1 ? 0.45 : 0.12 + rand() * 0.2
    const improving = idx % 6 === 2
    for (let d = 34; d >= 0; d--) {
      const day = startOfDay(subDays(now, d))
      if (isWeekend(day)) continue
      const factor = improving ? (d < 7 ? 1.8 : 0.6) : 1
      const nPos = Math.floor(posRate * factor + rand())
      const nNeg = Math.floor((improving && d < 7 ? negRate * 0.3 : negRate) + rand() * 0.6)
      const make = (b: Behavior) => {
        let t = setMinutes(setHours(day, 8), 40)
        t = addMinutes(t, Math.floor(rand() * 400))
        if (t > now) return
        const id = newId()
        regs.push({
          id,
          classroom_id: cid,
          student_id: s.id,
          behavior_id: b.id,
          behavior_name: b.name,
          behavior_icon: b.icon,
          behavior_color: b.color,
          category_name: null,
          polarity: b.polarity,
          points: b.points,
          note: null,
          occurred_at: t.toISOString(),
          batch_id: null,
          created_at: t.toISOString(),
        })
      }
      for (let k = 0; k < nPos; k++) make(pos[Math.floor(rand() * pos.length)])
      for (let k = 0; k < nNeg; k++) make(neg[Math.floor(rand() * neg.length)])
    }
  })
  await insertMany('registrations', regs as never)

  const obs: Omit<Observation, 'updated_at' | 'deleted_at'>[] = []
  students.forEach((s, i) => {
    if (i % 3 !== 0) return
    const [body, tone] = DEMO_OBSERVATIONS[i % DEMO_OBSERVATIONS.length]
    const t = setMinutes(setHours(startOfDay(subDays(now, 1 + (i % 9))), 11), 15)
    obs.push({
      id: newId(),
      classroom_id: cid,
      student_id: s.id,
      body,
      tone,
      occurred_at: t.toISOString(),
      created_at: t.toISOString(),
    })
  })
  await insertMany('observations', obs as never)

  const reasons = DEFAULT_SETTINGS.starReasons
  const events: Omit<StarEvent, 'updated_at' | 'deleted_at'>[] = []
  for (let d = 20; d >= 1; d--) {
    const day = startOfDay(subDays(now, d))
    if (isWeekend(day)) continue
    const t = setMinutes(setHours(day, 15), 10)
    events.push({
      id: newId(),
      classroom_id: cid,
      round_id: roundId,
      amount: 1 + Math.floor(rand() * 3),
      reason: reasons[Math.floor(rand() * reasons.length)],
      occurred_at: t.toISOString(),
      created_at: t.toISOString(),
    })
  }
  await insertMany('star_events', events as never)
  if (events.length) await update('star_rounds', roundId, { started_at: events[0].occurred_at })

  return { studentIds: students.map((s) => s.id), starEventIds: events.map((e) => e.id) }
}

