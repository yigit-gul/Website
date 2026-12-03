-- =====================================================================
-- Barber Hudai: e-mail bij elke nieuwe boeking (via Resend)
-- Voer eerst barber-hudai.sql uit. Dit script mag opnieuw uitgevoerd worden.
-- De Resend-sleutel zelf zet je APART in de Vault (zie README), nooit hier.
-- =====================================================================

create extension if not exists pg_net;

-- Mailinstellingen: alleen zichtbaar voor beheerders (niet publiek zoals 'instellingen')
create table if not exists mail_instellingen (
  id                 int primary key default 1 check (id = 1),
  naar_email         text,                                         -- wie krijgt de melding (Hudai)
  afzender           text not null default 'Barber Hudai <onboarding@resend.dev>',
  klant_bevestiging  boolean not null default false               -- pas aanzetten met eigen domein
);
insert into mail_instellingen (id) values (1) on conflict do nothing;

alter table mail_instellingen enable row level security;
drop policy if exists "beheerder beheert mail" on mail_instellingen;
create policy "beheerder beheert mail" on mail_instellingen for all using (is_beheerder()) with check (is_beheerder());
grant select, update on mail_instellingen to authenticated;
revoke all on mail_instellingen from anon;

-- Tekst veilig in HTML zetten
create or replace function html_esc(t text) returns text language sql immutable as $$
  select replace(replace(replace(replace(coalesce(t, ''), '&', '&amp;'), '<', '&lt;'), '>', '&gt;'), '"', '&quot;')
$$;

-- "dinsdag 8 december om 10:30"
create or replace function nl_moment(t timestamp) returns text language sql immutable as $$
  select (array['zondag','maandag','dinsdag','woensdag','donderdag','vrijdag','zaterdag'])[extract(dow from t)::int + 1]
      || ' ' || extract(day from t)::int || ' '
      || (array['januari','februari','maart','april','mei','juni','juli','augustus','september','oktober','november','december'])[extract(month from t)::int]
      || ' om ' || to_char(t, 'HH24:MI')
$$;

create or replace function stuur_mail(p_sleutel text, p_van text, p_naar text, p_onderwerp text, p_html text)
returns void language plpgsql security definer set search_path = public as $$
begin
  perform net.http_post(
    url     := 'https://api.resend.com/emails',
    headers := jsonb_build_object('Authorization', 'Bearer ' || p_sleutel, 'Content-Type', 'application/json'),
    body    := jsonb_build_object('from', p_van, 'to', jsonb_build_array(p_naar), 'subject', p_onderwerp, 'html', p_html)
  );
end $$;
revoke all on function stuur_mail(text, text, text, text, text) from public, anon, authenticated;

create or replace function mail_bij_boeking() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  m mail_instellingen; sleutel text; moment text; blok text;
begin
  select * into m from mail_instellingen where id = 1;
  select decrypted_secret into sleutel from vault.decrypted_secrets where name = 'resend_api_key' limit 1;
  if sleutel is null then return new; end if;

  moment := nl_moment(new.start_tijd);
  blok := '<table style="border-collapse:collapse;font-size:15px">'
       || '<tr><td style="padding:4px 16px 4px 0;color:#666">Dienst</td><td><b>' || html_esc(new.dienst_naam) || '</b>'
       || coalesce(' (€' || case when new.prijs = trunc(new.prijs) then trunc(new.prijs)::text
                                 else replace(to_char(new.prijs, 'FM9990.00'), '.', ',') end || ')', '') || '</td></tr>'
       || '<tr><td style="padding:4px 16px 4px 0;color:#666">Wanneer</td><td><b>' || moment || '</b></td></tr>';

  -- 1. Melding naar Hudai
  if m.naar_email is not null then
    perform stuur_mail(sleutel, m.afzender, m.naar_email,
      'Nieuwe afspraak: ' || new.naam || ', ' || moment,
      '<div style="font-family:Arial,sans-serif;color:#111"><h2 style="margin:0 0 12px">Nieuwe afspraak</h2>' || blok
      || '<tr><td style="padding:4px 16px 4px 0;color:#666">Naam</td><td>' || html_esc(new.naam) || '</td></tr>'
      || '<tr><td style="padding:4px 16px 4px 0;color:#666">Telefoon</td><td><a href="tel:' || html_esc(new.telefoon) || '">' || html_esc(new.telefoon) || '</a></td></tr>'
      || coalesce('<tr><td style="padding:4px 16px 4px 0;color:#666">E-mail</td><td>' || html_esc(new.email) || '</td></tr>', '')
      || coalesce('<tr><td style="padding:4px 16px 4px 0;color:#666">Opmerking</td><td>' || html_esc(new.opmerking) || '</td></tr>', '')
      || '</table></div>');
  end if;

  -- 2. Bevestiging naar de klant (alleen met eigen domein bij Resend)
  if m.klant_bevestiging and new.email is not null then
    perform stuur_mail(sleutel, m.afzender, new.email,
      'Bevestiging afspraak Barber Hudai: ' || moment,
      '<div style="font-family:Arial,sans-serif;color:#111"><h2 style="margin:0 0 12px">Tot dan, ' || html_esc(new.naam) || '!</h2>'
      || '<p>Je afspraak bij Barber Hudai is bevestigd.</p>' || blok || '</table>'
      || '<p style="color:#666;font-size:14px">Kan je toch niet komen? Laat het ons zo snel mogelijk weten.</p></div>');
  end if;

  return new;
exception when others then
  -- Een mailprobleem mag een boeking nooit tegenhouden
  raise warning 'Mail bij boeking mislukt: %', sqlerrm;
  return new;
end $$;

drop trigger if exists mail_na_boeking on afspraken;
create trigger mail_na_boeking after insert on afspraken
  for each row when (not (new.dienst_id is null and new.dienst_naam = 'Geblokkeerd'))  -- geen mail bij "tijd blokkeren"
  execute function mail_bij_boeking();
