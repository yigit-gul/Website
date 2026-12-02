# Websites voor lokale zaken

Snelle, eenvoudige websites voor kleine lokale zaken (kappers, pittazaken, winkels, ...).
Gewone HTML/CSS: geen build-stap, gratis te hosten.

## Structuur

| Map | Wat |
|---|---|
| `sjabloon/` | Leeg startpunt voor een nieuwe klant |
| `demos/kapper/` | Voorbeeld: Kapsalon Bloom (fictief) |
| `demos/pitta/` | Voorbeeld: Pitta Tarik (fictief) |
| `index.html` | Overzicht van alle demo's, je portfolio om te tonen |
| `klanten/` | Echte klanten (één map per klant) |
| `supabase/` | Database-scripts voor klanten met online boeken |

## Nieuwe klant in 5 stappen

1. Kopieer `sjabloon/` naar een nieuwe map, bv. `klanten/kapsalon-x/`.
2. Pas de kleuren aan in het `<style>`-blok bovenaan `index.html` (`--accent`, ...).
3. Vervang alle `[...]` door de gegevens van de zaak: naam, teksten, prijzen, telefoon, adres.
4. Zet de openingsuren in de tabel (`data-uren` stuurt het "Nu open/gesloten"-label aan).
5. Voeg foto's van de zaak toe via `--hero-beeld` en `--over-beeld`.

## Online zetten (gratis)

- **Netlify Drop**: sleep de map van de klant naar https://app.netlify.com/drop.
- Of koppel deze GitHub-repo aan Netlify, Vercel of Cloudflare Pages.
- Eigen domein (bv. `kapsalonx.be`) koopt de klant of jij, ca. €10/jaar.

## Wat elke site heeft

- Mobielvriendelijk, met een vaste "Bellen / Route"-balk onderaan op de gsm
- Live "Nu open / Nu gesloten"-indicator
- Prijslijst of menu, reviews, openingsuren en een routeknop naar Google Maps
- SEO-basis: titel en omschrijving met naam en stad
