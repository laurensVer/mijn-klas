/**
 * Een volledige schooldag als leerkracht: aanmelden, klas inrichten,
 * registreren (ook offline), observaties, sterren, rapporten en opnieuw aanmelden.
 */
import { createClient } from '@supabase/supabase-js'
import { expect, test, type Page } from '@playwright/test'
import fs from 'node:fs'

const URL = process.env.SUPABASE_TEST_URL ?? 'http://127.0.0.1:54321'
const SERVICE = process.env.SUPABASE_TEST_SERVICE_KEY ?? ''
const email = `juf.e2e.${Date.now()}@example.com`
const password = 'Veilig-wachtwoord-2026'
const admin = createClient(URL, SERVICE, { auth: { persistSession: false } })
let userId = ''

async function serverCount(table: string, filter?: (q: any) => any): Promise<number> {
  let q = admin.from(table).select('id', { count: 'exact', head: true }).eq('owner_id', userId).is('deleted_at', null)
  if (filter) q = filter(q)
  const { count, error } = await q
  if (error) throw error
  return count ?? 0
}

async function waitSynced(page: Page) {
  await expect(page.getByTestId('sync-badge').first()).toHaveAttribute('data-pending', '0', { timeout: 15_000 })
  await expect(page.getByTestId('sync-badge').first()).not.toHaveAttribute('data-state', 'syncing', { timeout: 15_000 })
}

async function login(page: Page) {
  await page.goto('/')
  await page.getByLabel('E-mailadres').fill(email)
  await page.getByLabel('Wachtwoord').fill(password)
  await page.getByRole('button', { name: 'Aanmelden' }).click()
}

function card(page: Page, name: string) {
  return page.locator(`[data-testid=student-card][data-student="${name}"]`)
}

test.describe.serial('Mijn Klas – dagelijks gebruik', () => {
  let page: Page

  test.beforeAll(async ({ browser }) => {
    test.skip(!SERVICE, 'SUPABASE_TEST_SERVICE_KEY ontbreekt')
    const { data, error } = await admin.auth.admin.createUser({ email, password, email_confirm: true })
    if (error) throw error
    userId = data.user.id
    page = await browser.newPage({ viewport: { width: 1280, height: 860 } })
  })

  test.afterAll(async () => {
    if (userId) await admin.auth.admin.deleteUser(userId).catch(() => undefined)
  })

  test('foutief wachtwoord geeft een duidelijke melding', async () => {
    await page.goto('/')
    await page.getByLabel('E-mailadres').fill(email)
    await page.getByLabel('Wachtwoord').fill('fout-wachtwoord')
    await page.getByRole('button', { name: 'Aanmelden' }).click()
    await expect(page.getByRole('alert')).toContainText('niet correct')
  })

  test('aanmelden en een lege klas aanmaken', async () => {
    await login(page)
    await expect(page.getByRole('heading', { name: 'Welkom bij Mijn Klas' })).toBeVisible()
    await page.getByLabel('Naam van de klas').fill('3B – De Vossen')
    await page.getByLabel('Jouw naam (voor rapporten)').fill('juf Lies')
    await page.getByRole('button', { name: 'Klas aanmaken' }).click()
    await expect(page.getByRole('heading', { name: /juf Lies/ })).toBeVisible()
    await waitSynced(page)
    expect(await serverCount('classrooms')).toBe(1)
    expect(await serverCount('behaviors')).toBe(20)
  })

  test('leerling toevoegen via formulier en een lijst plakken', async () => {
    await page.goto('/leerlingen')
    await page.getByRole('button', { name: 'Leerling toevoegen' }).first().click()
    await page.getByLabel('Voornaam').fill('Emma')
    await page.getByLabel('Achternaam (optioneel)').fill('Peeters')
    await page.getByRole('button', { name: 'Toevoegen', exact: true }).click()
    await expect(page.getByText('Emma Peeters')).toBeVisible()

    await page.getByRole('button', { name: 'Importeren' }).first().click()
    await page.getByRole('tab', { name: 'Lijst plakken' }).click()
    await page.getByLabel('Lijst met namen').fill('Noah Janssens\nOlivia Maes\nLiam Jacobs\nEmma Peeters\nMila')
    await page.getByRole('button', { name: 'Lijst controleren' }).click()
    await expect(page.getByText('bestaat al')).toBeVisible()
    await page.getByRole('button', { name: '4 leerlingen importeren' }).click()
    await expect(page.getByText('5 actieve leerlingen')).toBeVisible()
    await waitSynced(page)
    expect(await serverCount('students')).toBe(5)
  })

  test('positief gedrag registreren in twee tikken, met ongedaan maken', async () => {
    await page.goto('/klas')
    await card(page, 'Emma').click()
    await page.getByTestId('behavior-tile').filter({ hasText: 'Extra inspanning geleverd' }).click()
    await expect(page.getByText('Extra inspanning geleverd +2')).toBeVisible()
    await expect(card(page, 'Emma')).toContainText('+2')

    // Vergissing: ongedaan maken
    await card(page, 'Noah').click()
    await page.getByTestId('behavior-tile').filter({ hasText: 'Uitstekend gedrag' }).click()
    await expect(card(page, 'Noah')).toContainText('+3')
    await page.getByRole('button', { name: 'Ongedaan maken' }).last().click()
    await expect(card(page, 'Noah')).toContainText('0')
    await waitSynced(page)
    expect(await serverCount('registrations')).toBe(1)
  })

  test('meerdere leerlingen tegelijk een aandachtspunt geven, met opmerking', async () => {
    await page.getByRole('button', { name: 'Selecteren' }).click()
    await card(page, 'Liam').click()
    await card(page, 'Mila').click()
    await card(page, 'Olivia').click()
    await expect(page.getByText('3 geselecteerd')).toBeVisible()
    await page.getByRole('button', { name: 'Registreren', exact: true }).click()
    await page.getByRole('tab', { name: 'Aandachtspunt' }).click()
    await page.getByRole('button', { name: 'Opmerking toevoegen' }).click()
    await page.getByLabel('Opmerking bij de registratie').fill('Tijdens de leesles')
    await page.getByTestId('behavior-tile').filter({ hasText: 'Niet geluisterd' }).click()
    await expect(page.getByText('voor 3 leerlingen')).toBeVisible()
    for (const n of ['Liam', 'Mila', 'Olivia']) await expect(card(page, n)).toContainText('−1')
    await waitSynced(page)
    expect(await serverCount('registrations', (q) => q.eq('note', 'Tijdens de leesles'))).toBe(3)
  })

  test('observatie toevoegen en terugvinden in het profiel', async () => {
    await card(page, 'Emma').click()
    await page.getByRole('tab', { name: 'Observatie' }).click()
    await page.getByLabel('Observatie', { exact: true }).fill('Heeft spontaan een klasgenoot geholpen.')
    await page.getByRole('button', { name: 'Observatie bewaren' }).click()
    await expect(page.getByText('Observatie bewaard')).toBeVisible()
    await page.goto('/leerlingen')
    await page.getByText('Emma Peeters').click()
    await page.getByRole('tab', { name: /Observaties/ }).click()
    await expect(page.getByText('Heeft spontaan een klasgenoot geholpen.')).toBeVisible()
  })

  test('registratie corrigeren: punten aanpassen', async () => {
    await page.getByRole('tab', { name: /Historiek/ }).click()
    await page.getByRole('button', { name: 'Registratie aanpassen' }).first().click()
    await page.getByLabel('Punten (+)').fill('4')
    await page.getByRole('button', { name: 'Opslaan' }).click()
    await expect(page.getByText('Registratie aangepast')).toBeVisible()
    await page.getByRole('tab', { name: 'Evolutie' }).click()
    await expect(page.getByText('Positieve punten').locator('..')).toContainText('+4')
  })

  test('eigen gedraging toevoegen en meteen gebruiken', async () => {
    await page.goto('/instellingen?tab=gedrag')
    await page.getByRole('button', { name: 'Gedraging toevoegen' }).click()
    await page.getByLabel('Naam').fill('Klas netjes opgeruimd')
    await page.getByLabel('Punten (+)').fill('3')
    await page.getByRole('button', { name: 'Opslaan' }).click()
    await expect(page.getByText('Klas netjes opgeruimd')).toBeVisible()
    await page.goto('/klas')
    await card(page, 'Mila').click()
    await page.getByTestId('behavior-tile').filter({ hasText: 'Klas netjes opgeruimd' }).click()
    await expect(card(page, 'Mila')).toContainText('+2')
  })

  test('klassterren verzamelen tot een beloning ontgrendelt', async () => {
    await page.goto('/beloningen')
    await expect(page.getByTestId('star-total')).toHaveText('0')
    await page.getByRole('button', { name: 'De klas was bijzonder rustig' }).click()
    for (let i = 0; i < 4; i++) await page.getByTestId('add-stars-5').click()
    await expect(page.getByRole('heading', { name: 'Beloning ontgrendeld!' })).toBeVisible()
    await expect(page.getByRole('dialog')).toContainText('10 minuten extra speeltijd')
    await page.getByRole('dialog').getByRole('button', { name: 'Markeer als behaald' }).click()
    await expect(page.getByTestId('star-total')).toHaveText('20')
    await expect(page.getByTestId('reward-row').first()).toContainText('Behaald')
    await waitSynced(page)
    expect(await serverCount('star_events')).toBe(4)
    expect(await serverCount('reward_claims')).toBe(1)
  })

  test('offline registreren en automatisch synchroniseren', async () => {
    await page.goto('/klas')
    await waitSynced(page)
    await page.context().setOffline(true)
    await card(page, 'Olivia').click()
    await page.getByTestId('behavior-tile').filter({ hasText: 'Goed gewerkt' }).click()
    await expect(card(page, 'Olivia')).toContainText('0') // −1 + 1
    await expect(page.getByTestId('sync-badge').first()).toHaveAttribute('data-state', 'offline', { timeout: 10_000 })
    const before = await serverCount('registrations')
    await page.context().setOffline(false)
    await page.evaluate(() => window.dispatchEvent(new Event('online')))
    await waitSynced(page)
    expect(await serverCount('registrations')).toBe(before + 1)
  })

  test('rapporten exporteren naar PDF, Excel en CSV', async () => {
    await page.goto('/rapporten')
    await expect(page.getByTestId('report')).toContainText('Overzicht per leerling')
    for (const [label, ext] of [['PDF', '.pdf'], ['Excel', '.xlsx'], ['CSV', '.csv']] as const) {
      const [dl] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: label, exact: true }).click()])
      expect(dl.suggestedFilename()).toMatch(new RegExp(`${ext.replace('.', '\\.')}$`))
      const path = await dl.path()
      const size = fs.statSync(path!).size
      expect(size).toBeGreaterThan(300)
      if (ext === '.csv') {
        const text = fs.readFileSync(path!, 'utf8')
        expect(text).toContain('Tijdens de leesles')
        expect(text).toContain('Niet geluisterd')
      }
      if (ext === '.pdf') expect(fs.readFileSync(path!).subarray(0, 4).toString()).toBe('%PDF')
    }
    // Individueel leerlingrapport
    await page.getByRole('tab', { name: 'Leerlingrapport' }).click()
    await page.getByLabel('Leerling', { exact: true }).selectOption({ label: 'Emma Peeters' })
    await expect(page.getByTestId('report')).toContainText('Individueel leerlingrapport – Emma')
    const [dl] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'PDF', exact: true }).click()])
    expect(dl.suggestedFilename()).toContain('emma')
  })

  test('kalender toont de registraties van vandaag', async () => {
    await page.goto('/registraties?weergave=kalender')
    await expect(page.getByText('Betrokken leerlingen (4)')).toBeVisible()
  })

  test('gegevens blijven bewaard na herladen en na opnieuw aanmelden', async () => {
    await page.reload()
    await page.goto('/klas')
    await expect(card(page, 'Emma')).toContainText('+4')
    // Afmelden wist de lokale gegevens; opnieuw aanmelden haalt alles terug van de server.
    await page.getByRole('button', { name: 'Afmelden' }).first().click()
    await page.getByRole('dialog').getByRole('button', { name: 'Afmelden' }).click()
    await expect(page.getByRole('button', { name: 'Aanmelden' })).toBeVisible()
    const dbs = await page.evaluate(async () => (await indexedDB.databases()).map((d) => d.name))
    expect(dbs.filter((n) => n?.startsWith('mijn-klas-'))).toHaveLength(0)
    await login(page)
    await expect(page.getByRole('heading', { name: /juf Lies/ })).toBeVisible()
    await page.getByRole('link', { name: 'Mijn klas' }).first().click()
    await expect(card(page, 'Emma')).toContainText('+4')
    await expect(card(page, 'Mila')).toContainText('+2')
    await page.goto('/beloningen')
    await expect(page.getByTestId('star-total')).toHaveText('20')
  })

  test('leerling definitief verwijderen wist ook de historiek', async () => {
    await page.goto('/leerlingen')
    await page.getByRole('button', { name: 'Definitief verwijderen' }).nth(2).click()
    await page.getByRole('dialog').getByRole('button', { name: 'Definitief verwijderen' }).click()
    await expect(page.getByText('4 actieve leerlingen')).toBeVisible()
    await waitSynced(page)
    expect(await serverCount('students')).toBe(4)
  })

  test('smartphone: navigatie onderaan en registreren met één hand', async ({ browser }) => {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, storageState: await page.context().storageState() })
    const m = await ctx.newPage()
    await m.goto('/klas')
    await expect(m.getByRole('navigation', { name: 'Hoofdnavigatie' }).last()).toBeVisible()
    await card(m, 'Emma').tap()
    await expect(m.getByRole('dialog')).toBeVisible()
    await m.screenshot({ path: 'test-results/smartphone-snelmenu.png' })
    await m.getByTestId('behavior-tile').filter({ hasText: 'Goed geluisterd' }).tap()
    await expect(card(m, 'Emma')).toContainText('+5')
    await m.getByRole('button', { name: 'Meer' }).tap()
    await m.getByRole('link', { name: 'Rapporten en statistieken' }).tap()
    await expect(m.getByRole('heading', { name: 'Rapporten en statistieken' })).toBeVisible()
    await ctx.close()
  })
})
