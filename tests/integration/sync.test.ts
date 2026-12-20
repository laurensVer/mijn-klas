/**
 * Integratietest tegen een lokale Supabase (npx supabase start).
 * Test synchronisatie tussen twee "toestellen", Row Level Security en de
 * privacyfuncties. Wordt overgeslagen wanneer er geen lokale Supabase draait.
 *
 *   SUPABASE_TEST_URL=http://127.0.0.1:54321 \
 *   SUPABASE_TEST_ANON_KEY=... SUPABASE_TEST_SERVICE_KEY=... npm run test:integration
 */
import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { getDb, openDb } from '../../src/lib/db'
import { insert, setOutboxEnabled, softDelete, update, deleteStudentsCompletely } from '../../src/lib/repo'
import { createClassroom } from '../../src/lib/seed'
import { SyncEngine } from '../../src/lib/sync'

const URL = process.env.SUPABASE_TEST_URL
const ANON = process.env.SUPABASE_TEST_ANON_KEY
const SERVICE = process.env.SUPABASE_TEST_SERVICE_KEY
const enabled = !!(URL && ANON && SERVICE)

const stamp = Date.now()
const users = [
  { email: `juf.a.${stamp}@example.com`, password: 'Test-wachtwoord-123' },
  { email: `meester.b.${stamp}@example.com`, password: 'Test-wachtwoord-456' },
]

function newClient(): SupabaseClient {
  return createClient(URL!, ANON!, { auth: { persistSession: false, autoRefreshToken: false } })
}

async function signedIn(i: number): Promise<SupabaseClient> {
  const c = newClient()
  const { error } = await c.auth.signInWithPassword(users[i])
  if (error) throw error
  return c
}

async function count(c: SupabaseClient, table: string, includeDeleted = false): Promise<number> {
  let q = c.from(table).select('id', { count: 'exact', head: true })
  if (!includeDeleted) q = q.is('deleted_at', null)
  const { count: n, error } = await q
  if (error) throw error
  return n ?? 0
}

describe.skipIf(!enabled)('synchronisatie en beveiliging met Supabase', () => {
  let admin: SupabaseClient
  let userIds: string[] = []
  let clientA: SupabaseClient
  let clientB: SupabaseClient
  let classroomId = ''

  beforeAll(async () => {
    admin = createClient(URL!, SERVICE!, { auth: { persistSession: false } })
    for (const u of users) {
      const { data, error } = await admin.auth.admin.createUser({ ...u, email_confirm: true })
      if (error) throw error
      userIds.push(data.user.id)
    }
    clientA = await signedIn(0)
    clientB = await signedIn(1)
    setOutboxEnabled(true)
  })

  afterAll(async () => {
    for (const id of userIds) await admin.auth.admin.deleteUser(id).catch(() => undefined)
    userIds = []
  })

  it('toestel 1: klas met voorbeeldgegevens aanmaken en naar de server sturen', async () => {
    openDb(`test-device1-${stamp}`)
    const c = await createClassroom({ name: 'Testklas', withDemo: true })
    classroomId = c.id
    const localRegs = await getDb().registrations.count()
    expect(localRegs).toBeGreaterThan(100)
    const engine = new SyncEngine(clientA)
    expect(await engine.syncNow()).toBe(true)
    expect(await getDb().outbox.count()).toBe(0)
    expect(await count(clientA, 'students')).toBe(22)
    expect(await count(clientA, 'registrations')).toBe(localRegs)
    expect(await count(clientA, 'behaviors')).toBe(20)
    expect(await count(clientA, 'rewards')).toBe(5)
  })

  it('toestel 2 (zelfde leerkracht): haalt alles op', async () => {
    openDb(`test-device2-${stamp}`)
    const engine = new SyncEngine(clientA)
    expect(await engine.syncNow()).toBe(true)
    const db = getDb()
    expect(await db.students.count()).toBe(22)
    expect(await db.registrations.count()).toBe(await count(clientA, 'registrations'))
    const cls = await db.classrooms.get(classroomId)
    expect(cls?.name).toBe('Testklas')
    expect(cls?.settings.demoStudentIds).toHaveLength(22)
  })

  it('wijzigingen en verwijderingen op toestel 2 komen aan op toestel 1', async () => {
    const db = getDb()
    const student = (await db.students.toArray())[0]
    const reg = (await db.registrations.where('student_id').equals(student.id).toArray())[0]
    await update('registrations', reg.id, { note: 'aangepast op toestel 2' })
    const victim = (await db.students.toArray())[1]
    await deleteStudentsCompletely([victim.id])
    await new SyncEngine(clientA).syncNow()
    expect(await db.outbox.count()).toBe(0)

    openDb(`test-device1-${stamp}`)
    await new SyncEngine(clientA).syncNow()
    const db1 = getDb()
    expect((await db1.registrations.get(reg.id))?.note).toBe('aangepast op toestel 2')
    const deleted = await db1.students.get(victim.id)
    expect(deleted?.deleted_at).toBeTruthy()
    // Persoonsgegevens zijn gewist in de tombstone, ook op de server.
    expect(deleted?.first_name).toBe('')
    const { data } = await clientA.from('students').select('first_name, deleted_at').eq('id', victim.id).single()
    expect(data?.first_name).toBe('')
    const { data: regsLeft } = await clientA.from('registrations').select('id').eq('student_id', victim.id).is('deleted_at', null)
    expect(regsLeft).toHaveLength(0)
  })

  it('lokale wijzigingen die nog niet verstuurd zijn worden niet overschreven door de server', async () => {
    const db = getDb()
    const s = (await db.students.toArray()).find((x) => !x.deleted_at)!
    // Server-wijziging via "ander toestel"
    await clientA.from('students').update({ notes: 'van de server', updated_at: new Date().toISOString() }).eq('id', s.id)
    // Lokale wijziging die nog in de outbox zit
    await update('students', s.id, { notes: 'lokaal' })
    const engine = new SyncEngine(clientA)
    await engine.pull()
    expect((await db.students.get(s.id))?.notes).toBe('lokaal')
    await engine.syncNow()
    const { data } = await clientA.from('students').select('notes').eq('id', s.id).single()
    expect(data?.notes).toBe('lokaal')
  })

  it('een ongeldige rij blokkeert de rest niet en wordt gemeld', async () => {
    const db = getDb()
    const s = (await db.students.toArray()).find((x) => !x.deleted_at)!
    const bad = await insert('observations', {
      classroom_id: classroomId,
      student_id: s.id,
      body: 'x'.repeat(5000), // te lang volgens de database
      tone: 'neutral',
      occurred_at: new Date().toISOString(),
    })
    const good = await insert('observations', {
      classroom_id: classroomId,
      student_id: s.id,
      body: 'Werkte vandaag zeer geconcentreerd.',
      tone: 'positive',
      occurred_at: new Date().toISOString(),
    })
    await new SyncEngine(clientA).syncNow()
    expect(await db.outbox.count()).toBe(0)
    const failures = await db.sync_failures.toArray()
    expect(failures.map((f) => f.id)).toContain(bad.id)
    const { data } = await clientA.from('observations').select('id').eq('id', good.id)
    expect(data).toHaveLength(1)
    await db.sync_failures.clear()
  })

  it('RLS: een andere leerkracht ziet niets en kan niets wijzigen', async () => {
    expect(await count(clientB, 'students', true)).toBe(0)
    expect(await count(clientB, 'registrations', true)).toBe(0)
    const { data: someStudent } = await clientA.from('students').select('*').is('deleted_at', null).limit(1).single()
    // Overschrijven via upsert met een bestaand id lukt niet.
    const { error: upErr } = await clientB.from('students').upsert({ ...someStudent, owner_id: undefined, first_name: 'Gehackt' })
    expect(upErr).toBeTruthy()
    const { data: still } = await clientA.from('students').select('first_name').eq('id', someStudent.id).single()
    expect(still?.first_name).not.toBe('Gehackt')
    // Een eigen rij die naar de klas van iemand anders verwijst, wordt geweigerd.
    const { error: refErr } = await clientB.from('students').insert({ classroom_id: classroomId, first_name: 'Indringer' })
    expect(refErr?.code).toBe('42501')
    // Updates en deletes op andermans rijen hebben geen effect.
    await clientB.from('students').update({ first_name: 'X' }).eq('id', someStudent.id)
    await clientB.from('students').delete().eq('id', someStudent.id)
    const { data: after } = await clientA.from('students').select('first_name').eq('id', someStudent.id).single()
    expect(after?.first_name).toBe(someStudent.first_name)
  })

  it('anonieme bezoekers hebben geen toegang', async () => {
    const anon = newClient()
    const { data, error } = await anon.from('students').select('id')
    expect((data ?? []).length === 0 || !!error).toBe(true)
    const { error: insErr } = await anon.from('classrooms').insert({ name: 'x' })
    expect(insErr).toBeTruthy()
    const { error: rpcErr } = await anon.rpc('delete_all_my_data')
    expect(rpcErr).toBeTruthy()
  })

  it('owner_id kan niet gewijzigd worden door de client', async () => {
    const { data: cls } = await clientA.from('classrooms').select('owner_id').eq('id', classroomId).single()
    await clientA.from('classrooms').update({ owner_id: userIds[1] }).eq('id', classroomId)
    const { data: after } = await clientA.from('classrooms').select('owner_id').eq('id', classroomId).single()
    expect(after?.owner_id).toBe(cls?.owner_id)
  })

  it('sterren kunnen nooit negatief zijn', async () => {
    const { data: round } = await clientA.from('star_rounds').select('id').eq('classroom_id', classroomId).limit(1).single()
    const { error } = await clientA.from('star_events').insert({ classroom_id: classroomId, round_id: round!.id, amount: -5 })
    expect(error).toBeTruthy()
  })

  it('alle gegevens verwijderen (GDPR) wist alles van deze leerkracht en niets van een ander', async () => {
    openDb(`test-device-b-${stamp}`)
    await createClassroom({ name: 'Klas B', withDemo: false })
    await new SyncEngine(clientB).syncNow()
    expect(await count(clientB, 'classrooms')).toBe(1)

    const { error } = await clientA.rpc('delete_all_my_data')
    expect(error).toBeNull()
    for (const t of ['classrooms', 'students', 'registrations', 'observations', 'star_events', 'rewards']) {
      expect(await count(clientA, t, true)).toBe(0)
    }
    expect(await count(clientB, 'classrooms')).toBe(1)
  })

  it('account verwijderen verwijdert ook de gebruiker', async () => {
    const { error } = await clientB.rpc('delete_my_account')
    expect(error).toBeNull()
    const { data } = await admin.auth.admin.getUserById(userIds[1])
    expect(data.user).toBeNull()
    const { count: left } = await admin.from('classrooms').select('id', { count: 'exact', head: true }).eq('owner_id', userIds[1])
    expect(left).toBe(0)
  })

  it('opruimen van tombstones', async () => {
    const { error } = await clientA.rpc('purge_tombstones', { older_than_days: 90 })
    expect(error).toBeNull()
  })

  it('soft delete van een registratie wordt correct gesynchroniseerd', async () => {
    openDb(`test-device3-${stamp}`)
    const c = await createClassroom({ name: 'Klas C', withDemo: false })
    const s = await insert('students', { classroom_id: c.id, first_name: 'Test', last_name: null, avatar_emoji: null, avatar_color: null, photo: null, notes: null, start_date: null, status: 'active', sort_order: 0 })
    const b = (await getDb().behaviors.toArray())[0]
    const r = await insert('registrations', { classroom_id: c.id, student_id: s.id, behavior_id: b.id, behavior_name: b.name, behavior_icon: b.icon, behavior_color: b.color, category_name: null, polarity: b.polarity, points: b.points, note: 'privé', occurred_at: new Date().toISOString(), batch_id: null })
    await new SyncEngine(clientA).syncNow()
    await softDelete('registrations', r.id)
    await new SyncEngine(clientA).syncNow()
    const { data } = await clientA.from('registrations').select('deleted_at, note').eq('id', r.id).single()
    expect(data?.deleted_at).toBeTruthy()
    expect(data?.note).toBeNull()
  })
})
