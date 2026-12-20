# Mijn Klas

Digitaal gedrags- en leerlingvolgsysteem voor de leerkracht van een lagere school.
Snel positief gedrag en aandachtspunten registreren, de evolutie per leerling opvolgen,
samen sterren sparen voor een klasbeloning en rapporten maken in PDF, Excel of CSV.

Enkel de leerkracht gebruikt de app. Leerlingen hebben geen account, er zijn geen
openbare profielen en geen ranglijsten.

---

## Inhoud

1. [Functies](#1-functies)
2. [Technologie](#2-technologie)
3. [Databankstructuur](#3-databankstructuur)
4. [De app starten en gebruiken](#4-de-app-starten-en-gebruiken)
5. [Online publiceren](#5-online-publiceren)
6. [Wat je zelf nog moet instellen](#6-wat-je-zelf-nog-moet-instellen)
7. [Privacy, GDPR en back-ups](#7-privacy-gdpr-en-back-ups)
8. [Testen](#8-testen)
9. [Beperkingen](#9-beperkingen)
10. [Projectstructuur](#10-projectstructuur)

---

## 1. Functies

**Aanmelden en klassen**
- Beveiligde aanmelding met e-mail en wachtwoord (min. 10 tekens), wachtwoord vergeten en wijzigen.
- Elke leerkracht ziet uitsluitend zijn of haar eigen gegevens (afgedwongen in de databank met Row Level Security).
- Meerdere klassen mogelijk, elk met eigen leerlingen, gedragingen, beloningen en instellingen.

**Leerlingen**
- Voornaam, optionele achternaam, avatar (figuurtje, initialen of foto), kleur, startdatum, persoonlijke opmerkingen, actief of gearchiveerd.
- Toevoegen, aanpassen, archiveren, terugzetten, definitief verwijderen (inclusief alle historiek), zoeken.
- Importeren uit Excel (.xlsx), CSV of een geplakte lijst, met voorbeeld en herkenning van dubbele namen.
- Leerling naar een andere klas verplaatsen (met historiek).
- Foto's worden op het toestel verkleind tot een kleine miniatuur.

**Klasoverzicht**
- Leerlingkaarten met avatar, naam, netto score, aantal positieve en aandachtspunten, minigrafiek van de laatste dagen en trendpijl.
- Registreren in twee tikken: kaart, dan gedrag. Kort "+2"-effect, melding met "Ongedaan maken".
- Meerdere leerlingen tegelijk selecteren, of de hele klas.
- Filters (vandaag geregistreerd, nog niets vandaag, recent positief, recent aandachtspunt), sorteren, zoeken.
- Scores verbergen met één tik (bv. als het bord geprojecteerd wordt). Geen ranglijst: standaard gesorteerd op naam.

**Gedragingen**
- De 12 positieve en 8 negatieve standaardgedragingen uit de opdracht, met punten, icoon en kleur.
- Alles aanpasbaar: toevoegen, wijzigen, punten, eigen categorieën, iconen, kleuren, volgorde, verbergen.
- Elke registratie bewaart leerling, gedrag, punten, tijdstip en optionele opmerking. Achteraf aanpassen of verwijderen kan.
- Optioneel: elke registratie extra laten bevestigen.
- Observaties: vrije notities zonder punten, enkel zichtbaar voor de leerkracht.

**Leerlingprofiel**
- Statistieken per periode (vandaag, week, maand, schooljaar, eigen periode, vorige/volgende).
- Gedragsevolutie, netto score doorheen de periode, verdeling positief/aandachtspunten.
- Meest voorkomend positief gedrag en aandachtspunten, chronologische historiek, observaties.
- Neutrale formuleringen: de app bestempelt leerlingen nooit als goed of slecht.

**Klasbeloningen (gedeeld sterrensysteem)**
- Gezamenlijke sterren met voortgangsbalk, doel en "nog X sterren".
- Beloningen bij drempels (standaard 20, 40, 60, 80 en 100), volledig aanpasbaar.
- Feestelijke animatie bij een nieuwe beloning, beloning markeren als behaald, nieuwe spaarronde, historiek.
- Individuele negatieve punten verlagen nooit de klassterren.

**Dashboard, historiek en rapporten**
- Dashboard: vandaag, deze week, sterren, opvallende vooruitgang en leerlingen die extra aandacht kunnen gebruiken (neutraal geformuleerd).
- Registratiehistoriek als lijst of kalender met dagoverzicht.
- Dag-, week-, maand-, schooljaar- en eigen rapporten voor de klas of één leerling.
- Export naar PDF (met grafiek), Excel (meerdere werkbladen) en CSV.

**Werking**
- Werkt op computer, tablet en smartphone. Installeerbaar als app (PWA).
- Werkt offline verder: registraties worden lokaal bewaard en gesynchroniseerd zodra er internet is.
- Instellingen: klasgegevens, gedragingen, beloningen, sterrendoel, bevestiging, scoreperiode, bewaartermijn, export, back-up, alles wissen, account verwijderen.

---

## 2. Technologie

| Onderdeel | Keuze |
|---|---|
| Frontend | React 19, TypeScript, Vite 8 |
| Opmaak | Tailwind CSS 4, lettertype Nunito, iconen Lucide |
| Routering | React Router |
| Cloud, databank en aanmelding | Supabase (PostgreSQL, Auth, Row Level Security) |
| Lokale opslag en offline | Dexie (IndexedDB) met een eigen synchronisatiemotor |
| Grafieken | Recharts |
| Export | jsPDF + jspdf-autotable, write-excel-file, CSV |
| Import | read-excel-file, PapaParse |
| PWA | vite-plugin-pwa (Workbox) |
| Tests | Vitest, Playwright |

**Hoe opslag werkt.** Elke wijziging wordt meteen in de databank van de browser opgeslagen en in een wachtrij gezet.
De app stuurt die wachtrij naar Supabase en haalt wijzigingen van andere toestellen op. Zo werkt registreren
ook zonder internet en blijft de app snel. Bij afmelden wordt de lokale kopie op dat toestel gewist.

---

## 3. Databankstructuur

Het volledige schema staat in [`supabase/migrations/20261219100000_init.sql`](supabase/migrations/20261219100000_init.sql).

| Tabel | Inhoud |
|---|---|
| `classrooms` | Klas: naam, schooljaar, instellingen (JSON) |
| `students` | Leerling: voornaam, achternaam, avatar/foto, kleur, opmerkingen, startdatum, gearchiveerd |
| `behavior_categories` | Eigen categorieën van gedragingen |
| `behaviors` | Gedraging: naam, positief/negatief, punten, icoon, kleur, volgorde, verborgen |
| `registrations` | Registratie: leerling, gedrag (naam en punten worden mee bewaard), tijdstip, opmerking |
| `observations` | Vrije observatie bij een leerling |
| `star_rounds` | Spaarronde: doel, start, einde |
| `star_events` | Verdiende sterren (altijd positief, 1 tot 100), reden |
| `rewards` | Klasbeloning: titel, aantal sterren, icoon |
| `reward_claims` | Behaalde beloning binnen een ronde |

Elke tabel heeft `id` (uuid), `owner_id` (de leerkracht), `created_at`, `updated_at`, `deleted_at` en `server_updated_at`.

Beveiliging in de databank:
- Row Level Security staat aan (en geforceerd) op alle tabellen: een leerkracht kan enkel eigen rijen lezen en schrijven.
- Niet-aangemelde gebruikers hebben geen enkele toegang.
- `owner_id` kan niet gewijzigd worden; een trigger controleert dat leerling, klas en ronde van dezelfde leerkracht zijn.
- Verwijderde rijen worden eerst "leeggemaakt" (persoonsgegevens gewist) zodat andere toestellen de verwijdering kunnen overnemen.

Functies: `delete_all_my_data()`, `delete_my_account()` en `purge_tombstones(dagen)` om verwijderde rijen definitief op te ruimen.

---

## 4. De app starten en gebruiken

### Vereisten
- [Node.js](https://nodejs.org) 20.19 of nieuwer (22 aanbevolen).

### Snel proberen zonder cloud (lokale modus)

```bash
npm install
npm run dev
```

Open http://localhost:5173. Zonder Supabase-instellingen draait de app in **lokale modus**:
geen aanmelding, alle gegevens blijven in deze browser. Kies bij de start "Met voorbeeldleerlingen"
om de app met 22 fictieve leerlingen te verkennen. Voorbeeldgegevens verwijder je later via
Instellingen → Privacy → Voorbeeldgegevens.

### Met Supabase (aanbevolen voor echt gebruik)

1. Maak een Supabase-project aan (zie [stap 6](#6-wat-je-zelf-nog-moet-instellen)).
2. Kopieer `.env.example` naar `.env.local` en vul `VITE_SUPABASE_URL` en `VITE_SUPABASE_ANON_KEY` in.
3. `npm run dev` en meld je aan.

### Dagelijks gebruik in het kort
- **Mijn klas**: tik op een leerling en kies een gedrag. Fout getikt? Tik op "Ongedaan maken" in de melding.
- **Meerdere leerlingen**: "Selecteren", tik de leerlingen aan, dan "Registreren". "Hele klas" selecteert iedereen.
- **Observatie**: tik op een leerling, tab "Observatie".
- **Sterren**: menu "Klasbeloningen", kies een reden en het aantal sterren.
- **Rapport**: menu "Rapporten", kies klas of leerling en de periode, en klik PDF, Excel of CSV.
- **Op een tablet of smartphone**: open de website en kies "Zet op beginscherm" (iPhone/iPad: deelknop; Android: menu).

### Handige commando's

| Commando | Wat |
|---|---|
| `npm run dev` | Ontwikkelserver |
| `npm run build` | Productieversie bouwen in `dist/` |
| `npm run preview` | Productieversie lokaal bekijken (met dezelfde beveiligingsheaders) |
| `npm run build:demo` | Demoversie als één HTML-bestand (`dist-demo/mijn-klas-demo.html`): fictieve leerlingen, zonder cloud, niets wordt bewaard |
| `npm test` | Unit tests |
| `npm run test:integration` | Synchronisatie- en beveiligingstests tegen Supabase |
| `npm run test:e2e` | Volledige browsertests |

---

## 5. Online publiceren

De app is een statische website. Je kan ze gratis hosten bij Cloudflare, Vercel of Netlify.
De configuratie (beveiligingsheaders, doorverwijzingen, caching) zit al in het project:
`wrangler.jsonc` en `public/_headers` (Cloudflare), `vercel.json` en `netlify.toml`.

### Vercel (aanbevolen, eenvoudigst)
1. Zet de code in een (privé) GitHub-repository.
2. Ga naar [vercel.com](https://vercel.com), kies "Add New → Project" en selecteer de repository.
3. Vul bij "Environment Variables" in:
   - `VITE_SUPABASE_URL` = de project-URL van Supabase
   - `VITE_SUPABASE_ANON_KEY` = de publieke (publishable/anon) sleutel
4. Klik "Deploy". Na een minuut krijg je een adres zoals `https://mijn-klas.vercel.app`.
5. Zet dat adres in Supabase onder Authentication → URL Configuration → **Site URL**, en voeg het toe bij **Redirect URLs** (nodig voor "wachtwoord vergeten").

### Cloudflare
Cloudflare heeft drie manieren. Ze leveren dezelfde app met dezelfde beveiligingsheaders;
alle onbekende adressen (bv. `/klas` na herladen) tonen automatisch de app.

**A. Slepen in het dashboard (Cloudflare Pages, zonder programmeren)**
1. Bouw de app met `npm run build` (of gebruik het kant-en-klare pakket `mijn-klas-cloudflare.zip`).
2. Ga naar [dash.cloudflare.com](https://dash.cloudflare.com) → **Workers & Pages** → **Create application**
   → bij Pages **Get started** naast **Drag and drop your files**.
3. Geef het project een naam, bv. `mijn-klas`, en klik **Create project**.
4. Sleep het zip-bestand (of de inhoud van de map `dist`) in het vak en klik **Deploy site**.
5. Je app staat op `https://mijn-klas.pages.dev` (of de naam die je koos).

Een nieuwe versie zet je online via het project → **Create deployment** → opnieuw slepen.
Met slepen kan je geen omgevingsvariabelen meegeven: Supabase-gegevens moeten dan al in de build
zitten (`.env.local` vóór `npm run build`). Zonder Supabase draait de app in lokale modus.

**B. Vanaf je computer met Wrangler**
1. `npx wrangler login` (eenmalig, opent de browser).
2. `npm run cloudflare:pages` (Cloudflare Pages) of `npm run cloudflare:workers` (Cloudflare Workers).
   Supabase-gegevens komen uit `.env.local`.

**C. Automatisch vanuit GitHub**
Workers & Pages → **Create application** → **Import a repository** en kies de repository.
- Bouwcommando: `npm run build`
- Bij Pages: publicatiemap `dist`. Bij Workers: deploycommando `npx wrangler deploy` (leest `wrangler.jsonc`).
- Zet `VITE_SUPABASE_URL` en `VITE_SUPABASE_ANON_KEY` bij de **build**-variabelen (niet als runtime-secret):
  Vite bakt ze tijdens het bouwen in de app.

Gebruik je Supabase, zet dan het Cloudflare-adres in Supabase bij **Site URL** en **Redirect URLs** (zie Vercel, stap 5).

> Koppel je later een eigen domein? Laat in Cloudflare dan **Rocket Loader**, **Email Address Obfuscation** en het automatisch invoegen van
> **Web Analytics** uit: die voegen scripts toe die de strenge beveiligingsinstellingen van de app blokkeren.

### GitHub Pages
De workflow `.github/workflows/github-pages.yml` bouwt en publiceert de app bij elke wijziging op `main`
op `https://<gebruiker>.github.io/<repository>/` (bv. `https://laurensver.github.io/mijn-klas/`).
1. Eenmalig: open de repository op GitHub → **Settings** → **Pages** → bij **Source** kies **GitHub Actions**.
   Op een gratis GitHub-account moet de repository daarvoor openbaar zijn (Pages voor privé-repositories vraagt GitHub Pro).
2. Start de workflow opnieuw via **Actions** → **GitHub Pages** → **Run workflow**, of stuur een nieuwe wijziging naar `main`.

De app draait op GitHub Pages in lokale modus (geen aanmelding, gegevens blijven in de browser van het toestel).
GitHub Pages ondersteunt geen eigen beveiligingsheaders: `public/_headers` wordt er genegeerd. Voor dagelijks gebruik
met leerlinggegevens blijft Cloudflare de aanbevolen hosting. Het basispad komt uit de variabele `BASE_PATH` bij het bouwen.

### Netlify
Zelfde werkwijze als Vercel: build-commando `npm run build`, publicatiemap `dist`, dezelfde twee omgevingsvariabelen.

Elke nieuwe versie die je naar GitHub stuurt, wordt automatisch gepubliceerd. Geopende apps tonen dan
"Er is een nieuwe versie van Mijn Klas".

> Gebruik je een eigen domein voor Supabase (geen `*.supabase.co`)? Voeg het dan toe aan `connect-src`
> in `security-headers.mjs` en draai `npm run hosting-config`.

---

## 6. Wat je zelf nog moet instellen

Er zijn geen betaalde diensten of API-sleutels van derden nodig. Je hebt enkel nodig:

**1. Een Supabase-account en -project** ([supabase.com](https://supabase.com), gratis plan volstaat)
- Kies bij het aanmaken een **regio in de EU** (bv. Frankfurt of Ierland) voor GDPR.
- Kies een sterk databankwachtwoord en bewaar het veilig.

**2. Het databankschema installeren**
- Open in Supabase de **SQL Editor**, plak de volledige inhoud van
  `supabase/migrations/20261219100000_init.sql` en klik "Run".
- (Of met de Supabase CLI: `npx supabase link` en `npx supabase db push`.)

**3. Je eigen leerkrachtaccount aanmaken**
- Authentication → Users → "Add user" → "Create new user", vul e-mail en wachtwoord in
  (min. 10 tekens) en vink **Auto Confirm User** aan.

**4. Nieuwe registraties uitschakelen**
- Authentication → Sign In / Providers → zet **Allow new users to sign up** uit.
  Zo kan niemand anders een account aanmaken. (De app toont standaard ook geen knop "Nieuw account".)

**5. De sleutels in de app zetten**
- Project Settings → API Keys (of de knop "Connect"): kopieer de **Project URL** en de
  **publishable** (of legacy **anon**) sleutel naar `.env.local` en naar je hosting.
- Gebruik nooit de `service_role`- of secret-sleutel in de app.

**6. Aanbevolen**
- Authentication → URL Configuration: Site URL en Redirect URLs (zie stap 5 van publiceren).
- Optioneel, periodiek opruimen van verwijderde rijen (Database → Extensions → `pg_cron` aanzetten, dan in de SQL Editor):
  ```sql
  select cron.schedule('mijn-klas-opruimen', '0 3 * * *', $$select public.purge_tombstones(90)$$);
  ```

---

## 7. Privacy, GDPR en back-ups

- **Toegang**: enkel de aangemelde leerkracht. Geen leerlingaccounts, geen openbare pagina's, niet vindbaar door zoekmachines.
- **Beveiliging**: HTTPS, Row Level Security, strikte Content-Security-Policy, geen trackers of externe scripts, lettertypen lokaal meegeleverd.
- **Minimale gegevens**: achternaam en foto zijn optioneel; bij opmerkingen staat een herinnering om geen medische of gevoelige gegevens te noteren.
- **Bewaartermijn**: instelbaar (Instellingen → Privacy). Oudere registraties en observaties worden automatisch gewist. Klassterren vallen hier niet onder.
- **Inzage en export**: alle gegevens als Excel of als volledige back-up (JSON).
- **Recht op vergetelheid**: een leerling definitief verwijderen wist ook alle historiek. "Alle gegevens verwijderen" en "Account verwijderen" wissen alles in de cloud en op het toestel.
- **Toestellen**: bij afmelden wordt de lokale kopie gewist. Meld je dus af op een gedeelde computer.

**Back-ups**
- Maak regelmatig een back-up via Instellingen → Privacy → "Volledige back-up downloaden" en bewaar die op een veilige plaats (bv. de schoolschijf). Zo'n back-up kan je terugzetten in dezelfde app.
- Het gratis Supabase-plan maakt zelf geen downloadbare dagelijkse back-ups; het Pro-plan wel.

> Overleg met je school (directie of DPO) over het gebruik: de school is verantwoordelijke voor de verwerking
> van leerlinggegevens. Supabase biedt een verwerkersovereenkomst (DPA) aan; zie hun juridische pagina's.

---

## 8. Testen

| Soort | Aantal | Wat |
|---|---|---|
| Unit (`npm test`) | 19 | Statistieken, trends, perioden, import van lijsten en bestanden, rapporten |
| Integratie (`npm run test:integration`) | 13 | Synchronisatie tussen twee toestellen, verwijderen, conflicten, foute rijen, afscherming tussen leerkrachten, rechten, alles wissen, account verwijderen |
| End-to-end (`npm run test:e2e`) | 15 | Volledige schooldag in Chrome: aanmelden, klas, import, registreren en ongedaan maken, meerdere leerlingen, observaties, aanpassen, eigen gedrag, sterren, offline werken, exports, kalender, opnieuw aanmelden, verwijderen, smartphone |

De integratie- en browsertests hebben een lokale Supabase nodig (Docker):

```bash
npx supabase start
export SUPABASE_TEST_URL=http://127.0.0.1:54321
export SUPABASE_TEST_ANON_KEY=<anon key uit "supabase status">
export SUPABASE_TEST_SERVICE_KEY=<service_role key uit "supabase status">
npm run test:integration
npx playwright install chromium   # eenmalig
npm run test:e2e
```

---

## 9. Beperkingen

- **Eén leerkracht per account.** Een klas delen met een duo-collega of zorgleerkracht kan nog niet; de databank is wel voorbereid op uitbreiding.
- **Gratis Supabase-plan pauzeert** na 7 dagen zonder gebruik (bv. in de zomervakantie). Je kan het project daarna met één klik in het dashboard hervatten; je gegevens blijven bewaard en staan ook nog op je toestel.
- **Offline**: de app werkt offline op een toestel waarop je al eens aangemeld was. Voor de eerste aanmelding is internet nodig. Wijzigt dezelfde registratie op twee toestellen terwijl beide offline zijn, dan wint de laatst gesynchroniseerde versie.
- **Foto's** worden als kleine miniatuur in de databank bewaard (geen aparte bestandsopslag). Grote fotoalbums zijn niet de bedoeling.
- **E-mails** (wachtwoord vergeten) lopen via de standaard e-mailserver van Supabase, die een laag limiet per uur heeft. Voor intensief gebruik kan je in Supabase een eigen SMTP-server instellen.
- **Back-ups terugzetten** kan enkel met back-ups uit Mijn Klas; er is geen import uit andere klasvolgsystemen.
- Een toestel dat meer dan 90 dagen offline bleef, kan na het opruimen van verwijderde rijen oude, elders verwijderde gegevens blijven tonen. Afmelden en opnieuw aanmelden lost dit op.

---

## 10. Projectstructuur

```
src/
  components/   herbruikbare onderdelen (kaarten, registratiepaneel, grafieken, dialogen)
  layout/       navigatie en schermindeling
  lib/          databank, synchronisatie, statistieken, export, import, back-up
  pages/        schermen (dashboard, klas, historiek, beloningen, leerlingen, rapporten, instellingen)
  state/        sessie, actieve klas, meldingen
supabase/
  migrations/   databankschema met beveiliging
tests/          unit-, integratie- en browsertests
security-headers.mjs   beveiligingsheaders voor hosting
wrangler.jsonc         Cloudflare-instellingen (Workers)
```
