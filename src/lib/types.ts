/**
 * Gegevensmodel van Mijn Klas.
 *
 * Elke tabel heeft dezelfde synchronisatievelden (zie {@link SyncFields}).
 * De structuur komt één-op-één overeen met de Supabase-tabellen in
 * supabase/migrations, behalve owner_id dat enkel op de server bestaat.
 */

export type ISODate = string // 'YYYY-MM-DD'
export type ISODateTime = string // ISO 8601 in UTC, bv. '2026-12-19T10:00:00.000Z'

export interface SyncFields {
  id: string
  created_at: ISODateTime
  updated_at: ISODateTime
  deleted_at: ISODateTime | null
  /** Enkel ingevuld voor rijen die van de server kwamen. */
  server_updated_at?: string | null
}

export type Polarity = 'positive' | 'negative'
export type ScorePeriod = 'day' | 'week' | 'month' | 'schoolyear' | 'all'

export interface ClassroomSettings {
  /** Periode waarover de netto score op de leerlingkaarten berekend wordt. */
  scorePeriod?: ScorePeriod
  /** Startdag van het schooljaar, als 'MM-DD' (standaard 09-01). */
  schoolYearStart?: string
  /** Vraag een extra bevestiging bij elke registratie. */
  confirmRegistrations?: boolean
  /** Toon scores op de leerlingkaarten (uitzetten bij projectie op het bord). */
  showScores?: boolean
  /** Bewaartermijn van registraties en observaties in maanden (null = onbeperkt). */
  retentionMonths?: number | null
  /** Naam van de leerkracht, gebruikt in rapporten. */
  teacherName?: string
  /** Naam van de school, gebruikt in rapporten. */
  schoolName?: string
  /** Observaties opnemen in individuele rapporten. */
  reportIncludeObservations?: boolean
  /** Opmerkingen bij registraties opnemen in rapporten. */
  reportIncludeNotes?: boolean
  /** Id's van voorbeeldleerlingen (om ze in één keer te kunnen verwijderen). */
  demoStudentIds?: string[]
  /** Id's van voorbeeldsterren. */
  demoStarEventIds?: string[]
  /** Standaard sterrendoel voor een nieuwe spaarronde. */
  defaultStarTarget?: number
  /** Snelle redenen om klassterren toe te kennen. */
  starReasons?: string[]
}

export interface Classroom extends SyncFields {
  name: string
  school_year: string | null
  settings: ClassroomSettings
  sort_order: number
}

export type StudentStatus = 'active' | 'archived'

export interface Student extends SyncFields {
  classroom_id: string
  first_name: string
  last_name: string | null
  avatar_emoji: string | null
  avatar_color: string | null
  photo: string | null
  notes: string | null
  start_date: ISODate | null
  status: StudentStatus
  sort_order: number
}

export interface BehaviorCategory extends SyncFields {
  classroom_id: string
  name: string
  icon: string | null
  color: string | null
  sort_order: number
}

export interface Behavior extends SyncFields {
  classroom_id: string
  category_id: string | null
  name: string
  polarity: Polarity
  points: number
  icon: string | null
  color: string | null
  is_active: boolean
  sort_order: number
}

export interface Registration extends SyncFields {
  classroom_id: string
  student_id: string
  behavior_id: string | null
  behavior_name: string
  behavior_icon: string | null
  behavior_color: string | null
  category_name: string | null
  polarity: Polarity
  points: number
  note: string | null
  occurred_at: ISODateTime
  batch_id: string | null
}

export type ObservationTone = 'positive' | 'neutral' | 'attention'

export interface Observation extends SyncFields {
  classroom_id: string
  student_id: string
  body: string
  tone: ObservationTone
  occurred_at: ISODateTime
}

export interface StarRound extends SyncFields {
  classroom_id: string
  title: string
  target: number
  started_at: ISODateTime
  completed_at: ISODateTime | null
}

export interface StarEvent extends SyncFields {
  classroom_id: string
  round_id: string
  amount: number
  reason: string | null
  occurred_at: ISODateTime
}

export interface Reward extends SyncFields {
  classroom_id: string
  title: string
  description: string | null
  icon: string | null
  stars_required: number
  is_active: boolean
  sort_order: number
}

export interface RewardClaim extends SyncFields {
  classroom_id: string
  round_id: string
  reward_id: string | null
  reward_title: string
  reward_icon: string | null
  stars_required: number
  claimed_at: ISODateTime
}

export interface TableMap {
  classrooms: Classroom
  students: Student
  behavior_categories: BehaviorCategory
  behaviors: Behavior
  registrations: Registration
  observations: Observation
  star_rounds: StarRound
  star_events: StarEvent
  rewards: Reward
  reward_claims: RewardClaim
}

export type TableName = keyof TableMap

/**
 * Volgorde waarin tabellen gesynchroniseerd worden: ouders vóór kinderen,
 * zodat verwijzingen (foreign keys) op de server altijd geldig zijn.
 */
export const TABLES: TableName[] = [
  'classrooms',
  'students',
  'behavior_categories',
  'behaviors',
  'star_rounds',
  'rewards',
  'registrations',
  'observations',
  'star_events',
  'reward_claims',
]

/**
 * Velden met persoonsgegevens of vrije tekst die gewist worden wanneer een rij
 * verwijderd wordt. De rij blijft als "tombstone" bestaan zodat andere toestellen
 * de verwijdering ook kunnen verwerken.
 */
export const SCRUB_FIELDS: { [K in TableName]: Partial<TableMap[K]> } = {
  classrooms: { name: 'Verwijderd', school_year: null, settings: {} },
  students: { first_name: '', last_name: null, photo: null, notes: null, avatar_emoji: null, start_date: null },
  behavior_categories: {},
  behaviors: {},
  registrations: { note: null },
  observations: { body: '' },
  star_rounds: {},
  star_events: { reason: null },
  rewards: { description: null },
  reward_claims: {},
}
