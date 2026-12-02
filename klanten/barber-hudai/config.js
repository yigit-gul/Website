// Instellingen voor Barber Hudai.
// Laat supabaseUrl/supabaseAnonKey leeg → de site werkt gewoon, maar zonder online boeken
// (dan tonen de "Boek"-knoppen het telefoonnummer).
// De "anon key" is bedoeld om publiek te staan; de beveiliging zit in de database (RLS).
window.SITE_CONFIG = {
  supabaseUrl: "",       // bv. "https://abcdefgh.supabase.co"
  supabaseAnonKey: "",   // Supabase → Project Settings → API → anon public key
  telefoon: "+32000000000", // TODO: echt nummer, internationaal formaat
  whatsapp: "32000000000"   // TODO: zelfde nummer zonder +
};
