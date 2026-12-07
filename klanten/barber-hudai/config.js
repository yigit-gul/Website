// Instellingen voor BarberHB.
// Laat supabaseUrl/supabaseAnonKey leeg → de site werkt gewoon, maar zonder online boeken
// (dan tonen de "Boek"-knoppen het telefoonnummer).
// De "anon key" is bedoeld om publiek te staan; de beveiliging zit in de database (RLS).
window.SITE_CONFIG = {
  supabaseUrl: "https://qgzkuwhovoeajwropkkt.supabase.co",
  supabaseAnonKey: "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InFnemt1d2hvdm9lYWp3cm9wa2t0Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTYyMzk0ODIsImV4cCI6MjExMTgxNTQ4Mn0.4G-5M8vD11pmOorYfAsviSjIO1isVA8Tb7RNyhkkd5U",
  // Online boeken aan/uit. false = alle boekknoppen worden "Bel"-knoppen (bv. tijdens renovatie of vakantie).
  boekenAan: true,
  // Online boeken via Acuity (app van Hudai). Leeg = eigen boekingssysteem (Supabase) gebruiken.
  acuityUrl: "https://app.acuityscheduling.com/schedule.php?owner=40999514",
  // Korte omschrijving onder elke dienst op de site. De naam moet precies gelijk zijn aan de dienst in /beheer.
  omschrijvingen: {
    "Herensnit": "Knippen en stylen van je haar, helemaal zoals jij het wilt (baardsnit en sik niet inbegrepen).",
    "Baardsnit": "Baard trimmen en aflijnen met scheermes, of gladscheren met scheermes.",
    "Herensnit + baardsnit": "Haar knippen en baard trimmen, contouren aflijnen met scheermes.",
    "Herensnit + baard trimmen": "Haar knippen en baard trimmen, contouren aflijnen met scheermes.",
    "Herensnit + baardsnit + hot towel": "Haar knippen en baard trimmen, aflijnen met scheermes en afgewerkt met een warme handdoek.",
    "Herensnit + sik/snor trimmen": "Haar knippen en je sik of snor netjes trimmen en aflijnen met scheermes.",
    "Baardsnit (hot towel inbegrepen)": "Baard trimmen en aflijnen met scheermes, afgewerkt met een warme handdoek.",
    "Wenkbrauwen waxen": "Wenkbrauwen netjes in vorm gebracht met wax.",
    "Kindersnit": "Een frisse coupe voor de kleine mannen."
  },
  telefoon: "+32487763552",
  whatsapp: "32487763552",
  // Exacte link naar zijn Google-bedrijfsprofiel (bv. via "Delen" in Google Maps). Leeg = geen Google-knop.
  googleReviews: "https://g.page/r/CcGWF8ir1OXPECE/review",
  // Video bovenaan: laat leeg zolang er geen video is (dan bewegen de foto's).
  // Bestanden maken met: tools/maak-hero-video.sh <video-van-hudai.mp4> klanten/barber-hudai/video
  heroVideo: {
    desktop: "video/hero-desktop",  // zonder extensie; liggend (.webm + .mp4)
    mobiel: "video/hero-mobiel",    // zonder extensie; staand (.webm + .mp4)
    poster: "fotos/1.jpg"
  }
};
