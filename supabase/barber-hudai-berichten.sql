-- =====================================================================
-- Barber Hudai: berichten via het contactformulier
-- Voer eerst barber-hudai.sql en barber-hudai-mail.sql uit.
-- Dit script mag opnieuw uitgevoerd worden.
--
-- Elk bericht wordt bewaard (alleen zichtbaar voor beheerders) en gaat per
-- mail naar het adres in mail_instellingen.naar_email. Met "Beantwoorden"
-- in je mailbox antwoord je meteen naar de klant (als die een e-mail gaf).
-- =====================================================================

create table if not exists berichten (
  id         uuid primary key default gen_random_uuid(),
  naam       text not null,
  onderwerp  text,
  email      text,
  telefoon   text,
  bericht    text not null,
  aangemaakt timestamptz not null default now()
);

alter table berichten enable row level security;
drop policy if exists "beheerder leest berichten" on berichten;
create policy "beheerder leest berichten" on berichten for all using (is_beheerder()) with check (is_beheerder());
grant select, update, delete on berichten to authenticated;
revoke all on berichten from anon;

-- Bezoekers sturen een bericht ALLEEN via deze functie (gecontroleerd)
create or replace function stuur_bericht(
  p_naam text, p_bericht text,
  p_onderwerp text default null, p_email text default null, p_telefoon text default null
) returns void
language plpgsql security definer set search_path = public as $$
declare
  m mail_instellingen; sleutel text; v_naam text; v_bericht text; v_email text; v_tel text; v_onderwerp text;
begin
  v_naam      := left(trim(coalesce(p_naam, '')), 100);
  v_bericht   := left(trim(coalesce(p_bericht, '')), 3000);
  v_email     := nullif(left(trim(coalesce(p_email, '')), 200), '');
  v_tel       := nullif(left(trim(coalesce(p_telefoon, '')), 40), '');
  v_onderwerp := coalesce(nullif(left(trim(coalesce(p_onderwerp, '')), 60), ''), 'Algemene vraag');

  if v_naam = '' or v_bericht = '' then
    raise exception 'Vul je naam en je bericht in.';
  end if;
  if v_email is null and v_tel is null then
    raise exception 'Geef je e-mail of telefoonnummer, zodat we kunnen antwoorden.';
  end if;
  if v_email is not null and v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then
    raise exception 'Dat e-mailadres klopt niet.';
  end if;
  -- Rem tegen spam: niet meer dan 15 berichten per uur in totaal
  if (select count(*) from berichten where aangemaakt > now() - interval '1 hour') >= 15 then
    raise exception 'Er zijn net veel berichten binnengekomen. Probeer later opnieuw, of bel even.';
  end if;

  insert into berichten (naam, onderwerp, email, telefoon, bericht)
  values (v_naam, v_onderwerp, v_email, v_tel, v_bericht);

  -- Mail naar Hudai (een mailprobleem houdt het bericht niet tegen: het staat al in de tabel)
  begin
    select * into m from mail_instellingen where id = 1;
    select decrypted_secret into sleutel from vault.decrypted_secrets where name = 'resend_api_key' limit 1;
    if sleutel is not null and m.naar_email is not null then
      perform net.http_post(
        url     := 'https://api.resend.com/emails',
        headers := jsonb_build_object('Authorization', 'Bearer ' || sleutel, 'Content-Type', 'application/json'),
        body    := jsonb_strip_nulls(jsonb_build_object(
          'from', m.afzender,
          'to', jsonb_build_array(m.naar_email),
          'reply_to', v_email,
          'subject', 'Bericht via de website: ' || v_onderwerp || ' (' || v_naam || ')',
          'html', '<div style="font-family:Arial,sans-serif;color:#111"><h2 style="margin:0 0 12px">Nieuw bericht via de website</h2>'
            || '<table style="border-collapse:collapse;font-size:15px">'
            || '<tr><td style="padding:4px 16px 4px 0;color:#666">Naam</td><td><b>' || html_esc(v_naam) || '</b></td></tr>'
            || '<tr><td style="padding:4px 16px 4px 0;color:#666">Onderwerp</td><td>' || html_esc(v_onderwerp) || '</td></tr>'
            || coalesce('<tr><td style="padding:4px 16px 4px 0;color:#666">E-mail</td><td><a href="mailto:' || html_esc(v_email) || '">' || html_esc(v_email) || '</a></td></tr>', '')
            || coalesce('<tr><td style="padding:4px 16px 4px 0;color:#666">Telefoon</td><td><a href="tel:' || html_esc(v_tel) || '">' || html_esc(v_tel) || '</a></td></tr>', '')
            || '</table><p style="white-space:pre-wrap;font-size:15px;border-left:3px solid #111;padding-left:12px">'
            || html_esc(v_bericht) || '</p></div>'
        ))
      );
    end if;
  exception when others then
    raise warning 'Mail bij bericht mislukt: %', sqlerrm;
  end;
end $$;

revoke all on function stuur_bericht(text, text, text, text, text) from public;
grant execute on function stuur_bericht(text, text, text, text, text) to anon, authenticated;
