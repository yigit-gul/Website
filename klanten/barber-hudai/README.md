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

## Wat er beveiligd is (getest)

- **Geen dubbele boekingen:** twee afspraken kunnen nooit overlappen, ook niet als twee mensen tegelijk boeken.
- **Alleen geldige momenten:** boeken kan enkel binnen de openingsuren, niet in het verleden en niet tijdens de vakantie.
- **Grens per nummer:** maximaal 3 openstaande afspraken per telefoonnummer.
- **Afgeschermde afspraken:** bezoekers en andere ingelogde accounts zien geen afspraken en kunnen geen prijzen wijzigen.

## Nog in te vullen (zoek naar `TODO`)

- **Contact:** adres en gemeente, telefoon en WhatsApp (in `config.js`), Instagram en TikTok.
- **Foto's:** foto's van de zaak en van Hudai, een stukje tekst over hem, en echte Google-reviews.
- **Contactformulier:** een Formspree-ID, of het formulier weglaten.
