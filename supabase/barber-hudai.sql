-- =====================================================================
-- Barber Hudai: database voor online boeken + beheerpaneel
-- Plakken in Supabase → SQL Editor → Run. Mag opnieuw uitgevoerd worden.
-- Tijden zijn lokale Belgische tijd (Europe/Brussels).
-- =====================================================================

create extension if not exists btree_gist;

-- ---------- Tabellen ----------

-- Wie mag inloggen op het beheerpaneel (e-mailadres van Supabase Auth)
create table if not exists beheerders (
  email text primary key
);

create table if not exists diensten (
  id          bigint generated always as identity primary key,
  naam        text not null,
  prijs       numeric(6,2) not null check (prijs >= 0),
  duur_min    int not null check (duur_min between 5 and 240),
  volgorde    int not null default 0,
  actief      boolean not null default true
);

-- dag: 0 = zondag, 1 = maandag … 6 = zaterdag. open/sluit leeg = gesloten
create table if not exists openingsuren (
  dag    int primary key check (dag between 0 and 6),
  open   time,
  sluit  time,
  check ((open is null and sluit is null) or (open is not null and sluit is not null and sluit > open))
);

create table if not exists instellingen (
  id              int primary key default 1 check (id = 1),
  melding         text,              -- banner bovenaan de site, bv. "Gesloten wegens vakantie"
  gesloten_van    date,              -- geen boekingen tussen deze datums
  gesloten_tot    date,
  stap_min        int not null default 15 check (stap_min between 5 and 60),
  dagen_vooruit   int not null default 30 check (dagen_vooruit between 1 and 365),
  boeken_aan      boolean not null default true
);

create table if not exists afspraken (
  id           uuid primary key default gen_random_uuid(),
  dienst_id    bigint references diensten(id) on delete set null,
  dienst_naam  text not null,
  prijs        numeric(6,2),
  start_tijd   timestamp not null,
  eind_tijd    timestamp not null,
  naam         text not null check (length(naam) between 1 and 80),
  telefoon     text not null check (length(telefoon) between 6 and 30),
  email        text check (email is null or length(email) <= 120),
  opmerking    text check (opmerking is null or length(opmerking) <= 500),
  geannuleerd  boolean not null default false,
  aangemaakt   timestamptz not null default now(),
  check (eind_tijd > start_tijd)
);

-- Nooit twee (niet-geannuleerde) afspraken die overlappen
do $$ begin
  alter table afspraken add constraint geen_overlap
    exclude using gist (tsrange(start_tijd, eind_tijd) with &&) where (not geannuleerd);
exception when duplicate_object or duplicate_table then null; end $$;

create index if not exists afspraken_start_idx on afspraken (start_tijd);

-- ---------- Hulpfuncties ----------

create or replace function is_beheerder() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from beheerders where lower(email) = lower(auth.jwt() ->> 'email'));
$$;

create or replace function lokale_nu() returns timestamp
language sql stable as $$ select (now() at time zone 'Europe/Brussels')::timestamp $$;

-- Vrije starttijden voor een dienst op een dag
create or replace function beschikbare_tijden(p_dienst_id bigint, p_datum date)
returns setof time
language plpgsql stable security definer set search_path = public as $$
declare
  d diensten; u openingsuren; s instellingen;
  vandaag date := lokale_nu()::date;
begin
  select * into s from instellingen where id = 1;
  select * into d from diensten where id = p_dienst_id and actief;
  select * into u from openingsuren where dag = extract(dow from p_datum)::int;

  if s is null or not s.boeken_aan or d is null or u is null or u.open is null then return; end if;
  if p_datum < vandaag or p_datum > vandaag + s.dagen_vooruit then return; end if;
  if s.gesloten_van is not null and p_datum between s.gesloten_van and coalesce(s.gesloten_tot, s.gesloten_van) then return; end if;

  return query
    select t::time
    from generate_series(p_datum + u.open,
                         p_datum + u.sluit - make_interval(mins => d.duur_min),
                         make_interval(mins => s.stap_min)) as t
    where t > lokale_nu()
      and not exists (
        select 1 from afspraken a
        where not a.geannuleerd
          and tsrange(a.start_tijd, a.eind_tijd) && tsrange(t, t + make_interval(mins => d.duur_min))
      )
    order by 1;
end $$;

-- Afspraak boeken (enige manier waarop bezoekers iets kunnen wegschrijven)
create or replace function boek_afspraak(
  p_dienst_id bigint, p_datum date, p_tijd time,
  p_naam text, p_telefoon text, p_email text default null, p_opmerking text default null
) returns uuid
language plpgsql volatile security definer set search_path = public as $$
declare
  d diensten; nieuw uuid;
begin
  select * into d from diensten where id = p_dienst_id and actief;
  if d is null then raise exception 'Deze dienst bestaat niet (meer).'; end if;

  if not exists (select 1 from beschikbare_tijden(p_dienst_id, p_datum) t where t = p_tijd) then
    raise exception 'Dit tijdstip is niet (meer) beschikbaar. Kies een ander moment.';
  end if;

  -- Max. 3 openstaande afspraken per telefoonnummer (tegen misbruik)
  if (select count(*) from afspraken
      where telefoon = trim(p_telefoon) and not geannuleerd and start_tijd > lokale_nu()) >= 3 then
    raise exception 'Je hebt al meerdere afspraken staan. Bel ons even als je nog een afspraak wilt.';
  end if;

  insert into afspraken (dienst_id, dienst_naam, prijs, start_tijd, eind_tijd, naam, telefoon, email, opmerking)
  values (d.id, d.naam, d.prijs, p_datum + p_tijd, p_datum + p_tijd + make_interval(mins => d.duur_min),
          trim(p_naam), trim(p_telefoon), nullif(trim(p_email), ''), nullif(trim(p_opmerking), ''))
  returning id into nieuw;
  return nieuw;
exception
  when exclusion_violation then
    raise exception 'Dit tijdstip is net door iemand anders geboekt. Kies een ander moment.';
end $$;

-- ---------- Beveiliging (Row Level Security) ----------

alter table beheerders   enable row level security;
alter table diensten     enable row level security;
alter table openingsuren enable row level security;
alter table instellingen enable row level security;
alter table afspraken    enable row level security;

drop policy if exists "iedereen leest actieve diensten" on diensten;
create policy "iedereen leest actieve diensten" on diensten for select using (actief or is_beheerder());
drop policy if exists "beheerder beheert diensten" on diensten;
create policy "beheerder beheert diensten" on diensten for all using (is_beheerder()) with check (is_beheerder());

drop policy if exists "iedereen leest uren" on openingsuren;
create policy "iedereen leest uren" on openingsuren for select using (true);
drop policy if exists "beheerder beheert uren" on openingsuren;
create policy "beheerder beheert uren" on openingsuren for all using (is_beheerder()) with check (is_beheerder());

drop policy if exists "iedereen leest instellingen" on instellingen;
create policy "iedereen leest instellingen" on instellingen for select using (true);
drop policy if exists "beheerder beheert instellingen" on instellingen;
create policy "beheerder beheert instellingen" on instellingen for all using (is_beheerder()) with check (is_beheerder());

-- Afspraken: alleen de beheerder kan ze zien/wijzigen. Bezoekers boeken via boek_afspraak().
drop policy if exists "beheerder beheert afspraken" on afspraken;
create policy "beheerder beheert afspraken" on afspraken for all using (is_beheerder()) with check (is_beheerder());

drop policy if exists "beheerder ziet zichzelf" on beheerders;
create policy "beheerder ziet zichzelf" on beheerders for select using (is_beheerder());

-- Tabelrechten (nieuwere Supabase-projecten geven die niet meer automatisch).
-- RLS hierboven bepaalt daarna nog welke rijen iemand echt mag zien/wijzigen.
grant usage on schema public to anon, authenticated;
grant select on diensten, openingsuren, instellingen to anon, authenticated;
grant insert, update, delete on diensten, openingsuren, instellingen to authenticated;
grant select, insert, update, delete on afspraken to authenticated;
grant select on beheerders to authenticated;
revoke all on afspraken, beheerders from anon;

revoke all on function boek_afspraak(bigint, date, time, text, text, text, text) from public;
revoke all on function beschikbare_tijden(bigint, date) from public;
grant execute on function boek_afspraak(bigint, date, time, text, text, text, text) to anon, authenticated;
grant execute on function beschikbare_tijden(bigint, date) to anon, authenticated;
grant execute on function is_beheerder() to anon, authenticated;

-- ---------- Startgegevens (alleen als de tabellen nog leeg zijn) ----------

insert into instellingen (id) values (1) on conflict do nothing;

insert into openingsuren (dag, open, sluit) values
  (1, null, null), (2, '09:30', '19:00'), (3, '09:30', '19:00'), (4, '09:30', '19:00'),
  (5, '09:30', '19:00'), (6, '09:00', '17:00'), (0, null, null)
on conflict do nothing;

insert into diensten (naam, prijs, duur_min, volgorde)
select * from (values
  ('Herensnit', 20, 30, 1), ('Skin fade', 22, 40, 2), ('Baard trimmen', 12, 20, 3),
  ('Snit + baard', 30, 50, 4), ('Hot towel shave', 20, 30, 5), ('Kindersnit', 15, 25, 6)
) v where not exists (select 1 from diensten);

-- TODO: vervang door het e-mailadres waarmee Hudai inlogt op /beheer
-- insert into beheerders (email) values ('hudai@voorbeeld.be') on conflict do nothing;
