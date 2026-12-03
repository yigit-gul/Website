# Barber Hudai

| Pagina | Adres |
|---|---|
| Website | `/klanten/barber-hudai/` |
| Beheerpaneel (voor Hudai) | `/klanten/barber-hudai/beheer/` |

Zonder Supabase werkt de site gewoon. De boekknoppen bellen dan naar `telefoon` uit `config.js`.
Met Supabase krijg je online boeken en het beheerpaneel.

## Supabase koppelen (eenmalig, ±10 minuten)

1. **Account en project.** Ga naar https://supabase.com, log in met GitHub en klik op **New project**.
   - Naam: `barber-hudai`
   - Regio: **Central EU (Frankfurt)**
   - Kies een sterk databasewachtwoord en bewaar het goed.
2. **Database aanmaken.** Ga naar **SQL Editor**, klik op **New query**, plak de volledige inhoud van `supabase/barber-hudai.sql` en klik op **Run**.
3. **Inschrijven uitzetten.** Ga naar **Authentication → Sign In / Providers** en zet **Allow new users to sign up** uit. Zo kan niemand zelf een account aanmaken.
4. **Account voor Hudai.** Ga naar **Authentication → Users → Add user → Create new user**.
   - Vul zijn e-mailadres en een wachtwoord in.
   - Vink **Auto Confirm User** aan.
5. **Hudai beheerder maken.** Voer in de SQL Editor dit uit:
   ```sql
   insert into beheerders (email) values ('zijn@email.be');
   ```
6. **Sleutels invullen.** Ga naar **Project Settings → API**.
   - Kopieer de **Project URL** en de **anon public** key.
   - Vul ze in `config.js` in, in `supabaseUrl` en `supabaseAnonKey`.
7. **Online zetten.** Push de wijziging. Hudai logt in op `/beheer` en past daar zijn diensten, prijzen, uren en vakantie aan.

**Is de anon key geheim?** Nee, die is gemaakt om publiek te staan. De beveiliging zit in de database:
- Bezoekers kunnen enkel diensten en uren lezen, en boeken via een gecontroleerde functie.
- Afspraken zijn alleen zichtbaar voor beheerders.

**Nooit publiek zetten:** de **service_role** key en het databasewachtwoord.

**Gratis plan:** een Supabase-project wordt gepauzeerd als het 7 dagen niet gebruikt wordt. Een site waarop regelmatig geboekt wordt, blijft actief. Komt er een betalende klant, overweeg dan het Pro-plan.

## Mail bij nieuwe boeking (Resend)

1. **Resend-account.** Maak een account op https://resend.com met **exact het adres dat de meldingen moet krijgen**.
   - Zonder eigen domein mailt Resend *alleen* naar het adres van het account.
2. **Sleutel aanmaken.** Ga in Resend naar **API Keys → Create API Key** en kies **Sending access**.
3. **Mailscript uitvoeren.** Voer `supabase/barber-hudai-mail.sql` uit in de SQL Editor.
4. **Sleutel in de kluis zetten.** Voer dit uit in de SQL Editor (aanhalingstekens laten staan!):
   ```sql
   select vault.create_secret('re_SLEUTEL', 'resend_api_key');
   -- al een sleutel? dan:
   select vault.update_secret((select id from vault.secrets where name = 'resend_api_key'), 're_SLEUTEL');
   ```
5. **Adres instellen.** Vul in het beheer onder **Vakantie & melding** het adres in, of via SQL:
   ```sql
   update mail_instellingen set naar_email = 'adres@gmail.com' where id = 1;
   ```
6. **Klantbevestiging.** Die kan pas aan als er een eigen domein in Resend gekoppeld is. Zet daarna `afzender` op bv. `Barber Hudai <afspraken@barberhudai.be>`.

**Geen mail? Bekijk wat Resend antwoordde:**
```sql
select id, status_code, left(content, 300) from net._http_response order by id desc limit 3;
```
| Code | Betekenis |
|---|---|
| `200` | Verstuurd. Kijk in de spam. |
| `403` "only send testing emails to your own email address (x)" | `naar_email` moet exact `x` zijn. Dit zet het automatisch goed: `update mail_instellingen set naar_email = substring((select content from net._http_response order by id desc limit 1) from 'address \(([^)]+)\)') where id = 1;` |
| `401` | Verkeerde sleutel in de kluis. |
| geen rijen | `naar_email` is leeg, of de sleutel ontbreekt. |

## Contactformulier

1. Voer `supabase/barber-hudai-berichten.sql` uit in de SQL Editor (na het mailscript).
2. Elk bericht komt dan per mail naar `naar_email`, en wordt bewaard in de tabel `berichten` (Table Editor).
3. Antwoorden: klik in je mailbox op **Beantwoorden**, dan gaat je antwoord naar de klant (als die een e-mail invulde).

- Zolang het script niet uitgevoerd is, opent het formulier WhatsApp met het bericht al ingevuld.
- Tegen spam: een verborgen veld voor robots, en maximaal 15 berichten per uur.

## Tijd blokkeren (snel sluiten)

In het beheer: **Afspraken → ⛔ Tijd blokkeren**. Kies "Komend uur", "Komende 2 uur", "Rest van vandaag" of "Hele dag", of vul zelf de uren in.
Klanten kunnen dan in die periode niet online boeken. Met **Opheffen** wordt de periode weer vrij.
Voer eenmalig `supabase/barber-hudai-blokkeren.sql` uit, anders komt er bij elke blokkering een boekingsmail.

## Wat er beveiligd is (getest)

- **Geen dubbele boekingen:** twee afspraken kunnen nooit overlappen, ook niet als twee mensen tegelijk boeken.
- **Alleen geldige momenten:** boeken kan enkel binnen de openingsuren, niet in het verleden en niet tijdens de vakantie.
- **Grens per nummer:** maximaal 3 openstaande afspraken per telefoonnummer.
- **Afgeschermde afspraken:** bezoekers en andere ingelogde accounts zien geen afspraken en kunnen geen prijzen wijzigen.

## Nog in te vullen (zoek naar `TODO`)

- **Contact:** adres en gemeente, telefoon en WhatsApp (in `config.js`), Instagram en TikTok.
- **Foto's:** foto's van de zaak en van Hudai, een stukje tekst over hem, en echte Google-reviews.

## Video bovenaan (hero)

- **Bestanden:** de video staat in `video/`, in twee versies:
  - `hero-desktop` (liggend) en `hero-mobiel` (staand);
  - telkens als `.webm` (Chrome/Android) en `.mp4` (iPhone).
- **Aan of uit:** dat regel je in `config.js` onder `heroVideo`. Leeg = de foto's bewegen als achtergrond.
- **De huidige video** is een montage van de 3 foto's.
- **Echte video van Hudai** (bv. een Instagram-reel) vervangen:
  ```bash
  tools/maak-hero-video.sh reel.mp4 klanten/barber-hudai/video 0 15
  ```
  Dat maakt automatisch liggend en staand, zonder geluid en licht om te laden.
- **Geen video bij:** gsm's met "minder beweging" aan. Daar toont de site een stilstaande foto. De pauzeknop linksonder is er voor toegankelijkheid.

## Testsite en live site
- Deze map is de **testsite**: https://yigit-gul.github.io/Website/klanten/barber-hudai/ (oranje label "TESTSITE", verborgen voor Google).
- De **live site** is barberhb.be, in de repo `yigit-gul/BarberHB`.
- Werkwijze: eerst hier aanpassen en bekijken, pas na akkoord live zetten met
  `python3 tools/zet-live.py <pad-naar-BarberHB-repo>` en daarna in die repo committen en pushen.
- Alles tussen `<!-- TESTSITE -->` en `<!-- /TESTSITE -->` wordt bij het live zetten weggelaten.
- Let op: test en live gebruiken dezelfde Supabase-database (diensten, uren, melding, contactberichten).
