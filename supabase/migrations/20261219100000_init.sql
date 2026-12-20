-- =====================================================================
-- Mijn Klas – databaseschema (Supabase / PostgreSQL)
--
-- Principes
--  * Elke rij hoort bij precies één leerkracht (owner_id = auth.uid()).
--    Row Level Security (RLS) garandeert dat een leerkracht uitsluitend
--    haar eigen gegevens kan lezen of wijzigen.
--  * Id's (uuid) worden op het toestel aangemaakt, zodat de app offline
--    kan werken en later veilig kan synchroniseren (idempotente upserts).
--  * Verwijderen gebeurt via een "tombstone": deleted_at wordt ingevuld en
--    alle persoonsgegevens in de rij worden gewist. Zo kan een ander toestel
--    de verwijdering ook verwerken. purge_tombstones() ruimt ze later op.
--  * server_updated_at wordt door de server gezet en dient als
--    synchronisatiecursor ("geef me alles wat sinds X gewijzigd is").
-- =====================================================================

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------------
-- Hulpfuncties
-- ---------------------------------------------------------------------
create or replace function public.set_server_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.server_updated_at := clock_timestamp();
  -- owner_id kan nooit door de client gewijzigd worden.
  if tg_op = 'UPDATE' then
    new.owner_id := old.owner_id;
  end if;
  return new;
end;
$$;

-- ---------------------------------------------------------------------
-- Klassen
-- ---------------------------------------------------------------------
create table public.classrooms (
  id                uuid primary key default gen_random_uuid(),
  owner_id          uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name              text not null check (char_length(name) between 1 and 80),
  school_year       text check (char_length(school_year) <= 20),
  settings          jsonb not null default '{}'::jsonb,
  sort_order        integer not null default 0,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now(),
  deleted_at        timestamptz,
  server_updated_at timestamptz not null default clock_timestamp()
);

-- ---------------------------------------------------------------------
-- Leerlingen
-- ---------------------------------------------------------------------
create table public.students (
  id                uuid primary key default gen_random_uuid(),
  owner_id          uuid not null default auth.uid() references auth.users (id) on delete cascade,
  classroom_id      uuid not null references public.classrooms (id) on delete cascade,
  first_name        text not null check (char_length(first_name) <= 60),
  last_name         text check (char_length(last_name) <= 80),
  avatar_emoji      text check (char_length(avatar_emoji) <= 16),
  avatar_color      text check (char_length(avatar_color) <= 20),
  -- Kleine, op het toestel gecomprimeerde foto (data-URL, max ±150 kB).
  photo             text check (photo is null or (photo like 'data:image/%' and char_length(photo) <= 200000)),
  notes             text check (char_length(notes) <= 4000),
  start_date        date,
  status            text not null default 'active' check (status in ('active', 'archived')),
  sort_order        integer not null default 0,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now(),
  deleted_at        timestamptz,
  server_updated_at timestamptz not null default clock_timestamp()
);

-- ---------------------------------------------------------------------
-- Gedragscategorieën en gedragingen
-- ---------------------------------------------------------------------
create table public.behavior_categories (
  id                uuid primary key default gen_random_uuid(),
  owner_id          uuid not null default auth.uid() references auth.users (id) on delete cascade,
  classroom_id      uuid not null references public.classrooms (id) on delete cascade,
  name              text not null check (char_length(name) between 1 and 60),
  icon              text check (char_length(icon) <= 40),
  color             text check (char_length(color) <= 20),
  sort_order        integer not null default 0,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now(),
  deleted_at        timestamptz,
  server_updated_at timestamptz not null default clock_timestamp()
);

create table public.behaviors (
  id                uuid primary key default gen_random_uuid(),
  owner_id          uuid not null default auth.uid() references auth.users (id) on delete cascade,
  classroom_id      uuid not null references public.classrooms (id) on delete cascade,
  category_id       uuid references public.behavior_categories (id) on delete set null,
  name              text not null check (char_length(name) between 1 and 80),
  polarity          text not null check (polarity in ('positive', 'negative')),
  points            integer not null check (points between -20 and 20),
  icon              text check (char_length(icon) <= 40),
  color             text check (char_length(color) <= 20),
  is_active         boolean not null default true,
  sort_order        integer not null default 0,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now(),
  deleted_at        timestamptz,
  server_updated_at timestamptz not null default clock_timestamp(),
  constraint behaviors_points_sign check (
    (polarity = 'positive' and points >= 0) or (polarity = 'negative' and points <= 0)
  )
);

-- ---------------------------------------------------------------------
-- Gedragsregistraties
-- (naam, icoon en kleur van de gedraging worden mee bewaard, zodat de
--  historiek correct blijft als een gedraging later wijzigt of verdwijnt)
-- ---------------------------------------------------------------------
create table public.registrations (
  id                uuid primary key default gen_random_uuid(),
  owner_id          uuid not null default auth.uid() references auth.users (id) on delete cascade,
  classroom_id      uuid not null references public.classrooms (id) on delete cascade,
  student_id        uuid not null references public.students (id) on delete cascade,
  behavior_id       uuid references public.behaviors (id) on delete set null,
  behavior_name     text not null check (char_length(behavior_name) <= 80),
  behavior_icon     text check (char_length(behavior_icon) <= 40),
  behavior_color    text check (char_length(behavior_color) <= 20),
  category_name     text check (char_length(category_name) <= 60),
  polarity          text not null check (polarity in ('positive', 'negative')),
  points            integer not null check (points between -20 and 20),
  note              text check (char_length(note) <= 2000),
  occurred_at       timestamptz not null default now(),
  batch_id          uuid,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now(),
  deleted_at        timestamptz,
  server_updated_at timestamptz not null default clock_timestamp(),
  constraint registrations_points_sign check (
    deleted_at is not null
    or (polarity = 'positive' and points >= 0)
    or (polarity = 'negative' and points <= 0)
  )
);

-- ---------------------------------------------------------------------
-- Persoonlijke observaties (zonder punten)
-- ---------------------------------------------------------------------
create table public.observations (
  id                uuid primary key default gen_random_uuid(),
  owner_id          uuid not null default auth.uid() references auth.users (id) on delete cascade,
  classroom_id      uuid not null references public.classrooms (id) on delete cascade,
  student_id        uuid not null references public.students (id) on delete cascade,
  body              text not null check (char_length(body) <= 4000),
  tone              text not null default 'neutral' check (tone in ('positive', 'neutral', 'attention')),
  occurred_at       timestamptz not null default now(),
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now(),
  deleted_at        timestamptz,
  server_updated_at timestamptz not null default clock_timestamp()
);

-- ---------------------------------------------------------------------
-- Gezamenlijke klasbeloning: spaarrondes, sterren en beloningen
-- ---------------------------------------------------------------------
create table public.star_rounds (
  id                uuid primary key default gen_random_uuid(),
  owner_id          uuid not null default auth.uid() references auth.users (id) on delete cascade,
  classroom_id      uuid not null references public.classrooms (id) on delete cascade,
  title             text not null check (char_length(title) between 1 and 80),
  target            integer not null check (target between 1 and 10000),
  started_at        timestamptz not null default now(),
  completed_at      timestamptz,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now(),
  deleted_at        timestamptz,
  server_updated_at timestamptz not null default clock_timestamp()
);

create table public.star_events (
  id                uuid primary key default gen_random_uuid(),
  owner_id          uuid not null default auth.uid() references auth.users (id) on delete cascade,
  classroom_id      uuid not null references public.classrooms (id) on delete cascade,
  round_id          uuid not null references public.star_rounds (id) on delete cascade,
  -- Uitsluitend positieve klasprestaties: sterren kunnen nooit afgetrokken worden.
  amount            integer not null check (amount between 1 and 100),
  reason            text check (char_length(reason) <= 200),
  occurred_at       timestamptz not null default now(),
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now(),
  deleted_at        timestamptz,
  server_updated_at timestamptz not null default clock_timestamp()
);

create table public.rewards (
  id                uuid primary key default gen_random_uuid(),
  owner_id          uuid not null default auth.uid() references auth.users (id) on delete cascade,
  classroom_id      uuid not null references public.classrooms (id) on delete cascade,
  title             text not null check (char_length(title) between 1 and 80),
  description       text check (char_length(description) <= 400),
  icon              text check (char_length(icon) <= 40),
  stars_required    integer not null check (stars_required between 1 and 10000),
  is_active         boolean not null default true,
  sort_order        integer not null default 0,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now(),
  deleted_at        timestamptz,
  server_updated_at timestamptz not null default clock_timestamp()
);

create table public.reward_claims (
  id                uuid primary key default gen_random_uuid(),
  owner_id          uuid not null default auth.uid() references auth.users (id) on delete cascade,
  classroom_id      uuid not null references public.classrooms (id) on delete cascade,
  round_id          uuid not null references public.star_rounds (id) on delete cascade,
  reward_id         uuid references public.rewards (id) on delete set null,
  reward_title      text not null check (char_length(reward_title) <= 80),
  reward_icon       text check (char_length(reward_icon) <= 40),
  stars_required    integer not null,
  claimed_at        timestamptz not null default now(),
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now(),
  deleted_at        timestamptz,
  server_updated_at timestamptz not null default clock_timestamp()
);

-- ---------------------------------------------------------------------
-- Indexen, triggers en Row Level Security voor alle tabellen
-- ---------------------------------------------------------------------
do $$
declare
  t text;
begin
  foreach t in array array[
    'classrooms', 'students', 'behavior_categories', 'behaviors', 'registrations',
    'observations', 'star_rounds', 'star_events', 'rewards', 'reward_claims'
  ]
  loop
    execute format('create index %1$s_owner_sync_idx on public.%1$I (owner_id, server_updated_at)', t);
    execute format(
      'create trigger %1$s_set_server_updated_at before insert or update on public.%1$I
         for each row execute function public.set_server_updated_at()', t);
    execute format('alter table public.%I enable row level security', t);
    execute format('alter table public.%I force row level security', t);
    execute format(
      'create policy "Eigen gegevens lezen" on public.%I for select to authenticated
         using ((select auth.uid()) = owner_id)', t);
    execute format(
      'create policy "Eigen gegevens toevoegen" on public.%I for insert to authenticated
         with check ((select auth.uid()) = owner_id)', t);
    execute format(
      'create policy "Eigen gegevens wijzigen" on public.%I for update to authenticated
         using ((select auth.uid()) = owner_id) with check ((select auth.uid()) = owner_id)', t);
    execute format(
      'create policy "Eigen gegevens verwijderen" on public.%I for delete to authenticated
         using ((select auth.uid()) = owner_id)', t);
    -- Anonieme bezoekers krijgen geen enkele toegang.
    execute format('revoke all on public.%I from anon', t);
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);
  end loop;
end;
$$;

create index students_classroom_idx on public.students (classroom_id);
create index registrations_student_idx on public.registrations (student_id, occurred_at);
create index registrations_classroom_idx on public.registrations (classroom_id, occurred_at);
create index observations_student_idx on public.observations (student_id, occurred_at);
create index star_events_round_idx on public.star_events (round_id);

-- Extra integriteit: verwijzingen moeten naar rijen van dezelfde leerkracht wijzen.
create or replace function public.assert_same_owner()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  parent_owner uuid;
begin
  if new.classroom_id is not null then
    select owner_id into parent_owner from public.classrooms where id = new.classroom_id;
    if parent_owner is distinct from new.owner_id then
      raise exception 'Ongeldige klasverwijzing' using errcode = '42501';
    end if;
  end if;
  if tg_table_name in ('registrations', 'observations') then
    select owner_id into parent_owner from public.students where id = new.student_id;
    if parent_owner is distinct from new.owner_id then
      raise exception 'Ongeldige leerlingverwijzing' using errcode = '42501';
    end if;
  end if;
  if tg_table_name in ('star_events', 'reward_claims') then
    select owner_id into parent_owner from public.star_rounds where id = new.round_id;
    if parent_owner is distinct from new.owner_id then
      raise exception 'Ongeldige spaarronde' using errcode = '42501';
    end if;
  end if;
  return new;
end;
$$;

do $$
declare
  t text;
begin
  foreach t in array array[
    'students', 'behavior_categories', 'behaviors', 'registrations',
    'observations', 'star_rounds', 'star_events', 'rewards', 'reward_claims'
  ]
  loop
    execute format(
      'create trigger %1$s_assert_same_owner before insert or update on public.%1$I
         for each row execute function public.assert_same_owner()', t);
  end loop;
end;
$$;

-- ---------------------------------------------------------------------
-- Privacy: alle eigen gegevens definitief wissen (GDPR – recht op vergetelheid)
-- ---------------------------------------------------------------------
create or replace function public.delete_all_my_data()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
begin
  if uid is null then
    raise exception 'Niet aangemeld' using errcode = '42501';
  end if;
  -- Volgorde respecteert de verwijzingen; cascades doen de rest.
  delete from public.classrooms where owner_id = uid;
end;
$$;

-- Account én alle gegevens definitief verwijderen.
create or replace function public.delete_my_account()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
begin
  if uid is null then
    raise exception 'Niet aangemeld' using errcode = '42501';
  end if;
  delete from public.classrooms where owner_id = uid;
  delete from auth.users where id = uid;
end;
$$;

-- Tombstones (verwijderde rijen zonder persoonsgegevens) ouder dan X dagen opruimen.
-- Kan periodiek uitgevoerd worden, bv. via pg_cron:
--   select cron.schedule('mijn-klas-opruimen', '0 3 * * *', $$select public.purge_tombstones(90)$$);
create or replace function public.purge_tombstones(older_than_days integer default 90)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  t text;
  cutoff timestamptz := now() - make_interval(days => greatest(older_than_days, 7));
  uid uuid := auth.uid();
begin
  foreach t in array array[
    'reward_claims', 'star_events', 'observations', 'registrations', 'rewards',
    'star_rounds', 'behaviors', 'behavior_categories', 'students', 'classrooms'
  ]
  loop
    -- Aangeroepen door een leerkracht: enkel eigen rijen. Via cron (geen auth): alles.
    if uid is null then
      execute format('delete from public.%I where deleted_at is not null and deleted_at < $1', t) using cutoff;
    else
      execute format('delete from public.%I where deleted_at is not null and deleted_at < $1 and owner_id = $2', t)
        using cutoff, uid;
    end if;
  end loop;
end;
$$;

revoke all on function public.delete_all_my_data() from public, anon;
revoke all on function public.delete_my_account() from public, anon;
revoke all on function public.purge_tombstones(integer) from public, anon;
grant execute on function public.delete_all_my_data() to authenticated;
grant execute on function public.delete_my_account() to authenticated;
grant execute on function public.purge_tombstones(integer) to authenticated;
