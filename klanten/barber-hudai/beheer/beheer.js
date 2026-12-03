/* Beheerpaneel BarberHB */
(function () {
  "use strict";
  var cfg = window.SITE_CONFIG || {};
  var DAGEN = ["zondag", "maandag", "dinsdag", "woensdag", "donderdag", "vrijdag", "zaterdag"];
  var $ = function (s, el) { return (el || document).querySelector(s); };
  var $$ = function (s, el) { return Array.prototype.slice.call((el || document).querySelectorAll(s)); };
  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }
  function hhmm(t) { return t ? String(t).slice(0, 5) : ""; }
  function lokaalNu() {
    var d = new Date();
    return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0") +
      "T" + String(d.getHours()).padStart(2, "0") + ":" + String(d.getMinutes()).padStart(2, "0");
  }
  /* ---------- Boekingen via Acuity: afspraken-tab en boekingsinstellingen verbergen ---------- */
  var ACUITY = !!cfg.acuityUrl;
  if (ACUITY) (function () {
    var weg = function (el) { if (el) el.style.display = "none"; };
    weg($('.tabs button[data-tab="afspraken"]'));
    weg($('section.tab[data-tab="afspraken"]'));
    $('.tabs button[data-tab="afspraken"]').classList.remove("actief");
    $('.tabs button[data-tab="diensten"]').classList.add("actief");
    $('section.tab[data-tab="diensten"]').hidden = false;
    $('.tabs button[data-tab="instellingen"]').textContent = "Melding & e-mail";
    $('section.tab[data-tab="instellingen"] h2').textContent = "Melding op de website";
    weg($("#i-van").closest(".twee"));
    weg($("#i-boeken").closest(".schakel"));
    weg($("#i-stap").closest(".twee"));
    var p = document.createElement("p");
    p.style.cssText = "font-size:.85rem;margin:0";
    p.innerHTML = 'Afspraken, vakantie en gesloten dagen beheer je in de <b>Acuity-app</b>. Hou de diensten, prijzen en openingsuren hier gelijk aan Acuity: die staan op de website.';
    $("#i-melding").closest(".veld").after(p);
    $("#mail-paneel h2").textContent = "E-mail bij nieuw contactbericht";
    weg($("#m-klant").closest(".schakel"));
    weg($("#m-klant").closest(".rij").querySelector("p"));
  })();

  function toon(id) { ["v-config", "v-login", "v-app"].forEach(function (v) { $("#" + v).hidden = v !== id; }); }

  var melding = $("#melding-app"), meldingTimer;
  function meld(tekst, ok) {
    melding.className = ok ? "melding-ok" : "melding-fout";
    melding.textContent = tekst;
    melding.hidden = false;
    clearTimeout(meldingTimer);
    meldingTimer = setTimeout(function () { melding.hidden = true; }, ok ? 2500 : 6000);
  }
  function foutTekst(e) {
    var m = (e && e.message) || "Onbekende fout";
    if (/geen_overlap|exclusion/i.test(m)) return "Dat tijdstip overlapt met een andere afspraak.";
    return m;
  }

  if (!cfg.supabaseUrl || !cfg.supabaseAnonKey || !window.supabase) { toon("v-config"); return; }
  var db = window.supabase.createClient(cfg.supabaseUrl, cfg.supabaseAnonKey);
  var diensten = [];

  /* ---------- Inloggen ---------- */
  var herstel = false; // via de link "wachtwoord vergeten" binnengekomen
  db.auth.onAuthStateChange(function (ev) { if (ev === "PASSWORD_RECOVERY") herstel = true; });
  db.auth.getSession().then(function (r) { r.data.session ? naLogin() : toon("v-login"); });

  $("#v-login").addEventListener("submit", function (e) {
    e.preventDefault();
    var f = $("#login-fout"); f.hidden = true; f.className = "melding-fout";
    db.auth.signInWithPassword({ email: $("#l-email").value.trim(), password: $("#l-ww").value }).then(function (r) {
      if (r.error) { f.textContent = "Inloggen mislukt: controleer e-mail en wachtwoord."; f.hidden = false; return; }
      naLogin();
    });
  });

  /* ---------- Wachtwoord ---------- */
  $("#ww-vergeten").addEventListener("click", function () {
    var f = $("#login-fout"), mail = $("#l-email").value.trim();
    if (!mail) { f.className = "melding-fout"; f.textContent = "Vul eerst je e-mailadres in en klik dan opnieuw op 'Wachtwoord vergeten?'."; f.hidden = false; return; }
    db.auth.resetPasswordForEmail(mail, { redirectTo: location.origin + location.pathname }).then(function (r) {
      f.className = r.error ? "melding-fout" : "melding-ok";
      f.textContent = r.error ? "Versturen mislukt: " + foutTekst(r.error) : "Als dit adres een account heeft, krijg je zo een e-mail met een link om een nieuw wachtwoord in te stellen.";
      f.hidden = false;
    });
  });
  function wwOpen(titel) {
    $("#ww-titel").textContent = titel || "Wachtwoord wijzigen";
    $("#ww-fout").hidden = true; $("#ww-1").value = ""; $("#ww-2").value = "";
    $("#ww-paneel").hidden = false; $("#ww-1").focus();
  }
  $("#ww-knop").addEventListener("click", function () { $("#ww-paneel").hidden ? wwOpen() : ($("#ww-paneel").hidden = true); });
  $("#ww-annuleer").addEventListener("click", function () { $("#ww-paneel").hidden = true; });
  $("#ww-paneel").addEventListener("submit", function (e) {
    e.preventDefault();
    var f = $("#ww-fout"), a = $("#ww-1").value, b = $("#ww-2").value;
    f.hidden = true;
    if (a.length < 8) { f.textContent = "Kies een wachtwoord van minstens 8 tekens."; f.hidden = false; return; }
    if (a !== b) { f.textContent = "De twee wachtwoorden zijn niet gelijk."; f.hidden = false; return; }
    db.auth.updateUser({ password: a }).then(function (r) {
      if (r.error) {
        var m = r.error.message || "";
        f.textContent = /different from the old|same/i.test(m) ? "Dit is al je huidige wachtwoord. Kies een ander." :
          /weak|short|characters/i.test(m) ? "Dit wachtwoord is te zwak. Kies een langer wachtwoord." : "Opslaan mislukt: " + m;
        f.hidden = false; return;
      }
      $("#ww-paneel").hidden = true;
      herstel = false;
      meld("Je nieuwe wachtwoord is opgeslagen.", true);
    });
  });

  $("#uitloggen").addEventListener("click", function () { db.auth.signOut().then(function () { toon("v-login"); }); });

  function naLogin() {
    db.rpc("is_beheerder").then(function (r) {
      if (!r.data) {
        db.auth.signOut();
        toon("v-login");
        var f = $("#login-fout"); f.className = "melding-fout"; f.textContent = "Dit account heeft geen toegang tot het beheer."; f.hidden = false;
        return;
      }
      toon("v-app");
      if (herstel) { wwOpen("Kies een nieuw wachtwoord"); if (location.hash) history.replaceState(null, "", location.pathname); }
      $("#n-datum").value = isoDag(plusDagen(0));
      laadDiensten().then(laadAfspraken);
    });
  }

  /* ---------- Tabs ---------- */
  $$(".tabs button").forEach(function (b) {
    b.addEventListener("click", function () {
      $$(".tabs button").forEach(function (x) { x.classList.toggle("actief", x === b); });
      $$("section.tab").forEach(function (s) { s.hidden = s.dataset.tab !== b.dataset.tab; });
      ({ afspraken: laadAfspraken, diensten: laadDiensten, uren: laadUren, instellingen: laadInstellingen })[b.dataset.tab]();
    });
  });

  /* ---------- Afspraken ---------- */
  var MAAND_KORT = ["jan", "feb", "mrt", "apr", "mei", "jun", "jul", "aug", "sep", "okt", "nov", "dec"];
  var afspraken = [], openUren = {}, openTijden = {}, gekozenDag = null, AANTAL_DAGEN = 21;
  var BLOK = "Geblokkeerd"; // afspraak zonder dienst = tijd geblokkeerd door de zaak
  function isBlok(a) { return !a.dienst_id && a.dienst_naam === BLOK; }

  function isoDag(d) { return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0"); }
  function plusDagen(n) { var d = new Date(); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() + n); return d; }
  function euro(n) { n = Number(n) || 0; return "€" + (n % 1 ? n.toFixed(2).replace(".", ",") : n); }
  function waNummer(t) {
    var n = String(t || "").replace(/[^\d+]/g, "");
    if (n.indexOf("+") === 0) n = n.slice(1);
    else if (n.indexOf("00") === 0) n = n.slice(2);
    else if (n.indexOf("0") === 0) n = "32" + n.slice(1);
    return n;
  }
  function dagNaam(iso) {
    var vandaag = isoDag(plusDagen(0)), morgen = isoDag(plusDagen(1));
    var d = new Date(iso + "T00:00:00");
    var lang = DAGEN[d.getDay()] + " " + d.getDate() + " " + MAAND_KORT[d.getMonth()];
    return iso === vandaag ? "Vandaag · " + lang : iso === morgen ? "Morgen · " + lang : lang.charAt(0).toUpperCase() + lang.slice(1);
  }
  function actief(a) { return !a.geannuleerd && !isBlok(a); }
  function totaal(lijst) { return lijst.reduce(function (s, a) { return s + (Number(a.prijs) || 0); }, 0); }
  function opDag(iso) { return afspraken.filter(function (a) { return a.start_tijd.slice(0, 10) === iso; }); }
  function aantalTekst(n) { return n === 1 ? "1 afspraak" : n + " afspraken"; }

  function laadAfspraken() {
    if (ACUITY) return Promise.resolve();
    var lijst = $("#afspraken-lijst");
    var van = isoDag(plusDagen(0)) + "T00:00";
    return Promise.all([
      db.from("afspraken").select("*").gte("start_tijd", van).order("start_tijd").limit(1000),
      db.from("openingsuren").select("*")
    ]).then(function (r) {
      if (r[0].error) { lijst.innerHTML = '<p class="leeg">Kon afspraken niet laden.</p>'; return; }
      afspraken = r[0].data || [];
      openUren = {}; openTijden = {};
      (r[1].data || []).forEach(function (u) { openUren[u.dag] = !!(u.open && u.sluit); openTijden[u.dag] = u; });
      if (!gekozenDag) gekozenDag = isoDag(plusDagen(0));
      renderAfspraken();
    });
  }

  function renderAfspraken() {
    var nu = lokaalNu();
    var vandaag = isoDag(plusDagen(0)), morgen = isoDag(plusDagen(1)), weekEind = isoDag(plusDagen(7));
    var act = afspraken.filter(actief);

    // Samenvatting
    function zet(id, l) { $("#" + id).textContent = l.length; $("#" + id + "-euro").textContent = l.length ? euro(totaal(l)) : "geen"; }
    zet("s-vandaag", act.filter(function (a) { return a.start_tijd.slice(0, 10) === vandaag; }));
    zet("s-morgen", act.filter(function (a) { return a.start_tijd.slice(0, 10) === morgen; }));
    zet("s-week", act.filter(function (a) { return a.start_tijd.slice(0, 10) < weekEind; }));

    // Volgende klant
    var volg = act.find(function (a) { return a.eind_tijd.slice(0, 16) > nu; });
    var vb = $("#volgende");
    if (volg) {
      var bezig = volg.start_tijd.slice(0, 16) <= nu;
      var min = Math.round((new Date(volg.start_tijd) - new Date(nu)) / 60000);
      var wanneer = bezig ? "nu bezig" : min < 60 ? "over " + min + " min" :
        volg.start_tijd.slice(0, 10) === vandaag ? "vandaag " + hhmm(volg.start_tijd.slice(11)) :
        dagNaam(volg.start_tijd.slice(0, 10)).replace(" · ", ", ") + " " + hhmm(volg.start_tijd.slice(11));
      vb.innerHTML = "<div><span>" + (bezig ? "Nu in de stoel" : "Volgende klant") + "</span><b>" + hhmm(volg.start_tijd.slice(11)) + " · " +
        esc(volg.naam) + "</b>" + esc(volg.dienst_naam) + "</div><em>" + wanneer + "</em>";
      vb.hidden = false;
    } else vb.hidden = true;

    // Dagenbalk
    var html = "";
    for (var i = 0; i < AANTAL_DAGEN; i++) {
      var d = plusDagen(i), iso = isoDag(d), n = act.filter(function (a) { return a.start_tijd.slice(0, 10) === iso; }).length;
      var dicht = openUren[d.getDay()] === false && !n;
      html += '<button type="button" class="dag' + (iso === gekozenDag ? " actief" : "") + (dicht ? " dicht" : "") + '" data-dag="' + iso + '">' +
        "<small>" + (i === 0 ? "Vandaag" : i === 1 ? "Morgen" : DAGEN[d.getDay()].slice(0, 2)) + "</small><b>" + d.getDate() + "</b>" +
        "<i" + (n ? ' class="vol"' : "") + ">" + (dicht ? "dicht" : n) + "</i></button>";
    }
    html += '<button type="button" class="dag' + (gekozenDag === "alles" ? " actief" : "") + '" data-dag="alles"><small>Alles</small><b>☰</b><i' +
      (act.length ? ' class="vol"' : "") + ">" + act.length + "</i></button>";
    $("#dagen").innerHTML = html;

    // Lijst
    var zoek = $("#zoek").value.trim().toLowerCase();
    var toonWeg = $("#toon-geannuleerd").checked;
    var lijst = afspraken.filter(function (a) {
      if (!toonWeg && a.geannuleerd) return false;
      if (zoek) return (a.naam + " " + a.telefoon).toLowerCase().indexOf(zoek) > -1;
      return gekozenDag === "alles" || a.start_tijd.slice(0, 10) === gekozenDag;
    });
    var zichtbaarActief = lijst.filter(actief);
    $("#lijst-titel").textContent = zoek ? "Zoekresultaten" : gekozenDag === "alles" ? "Alle komende afspraken" : dagNaam(gekozenDag);
    $("#lijst-som").textContent = zichtbaarActief.length ? aantalTekst(zichtbaarActief.length) + " · " + euro(totaal(zichtbaarActief)) : "";

    if (!lijst.length) {
      var d0 = gekozenDag !== "alles" && !zoek ? new Date(gekozenDag + "T00:00:00") : null;
      $("#afspraken-lijst").innerHTML = '<p class="leeg">' + (zoek ? "Niets gevonden." :
        d0 && openUren[d0.getDay()] === false ? "Gesloten op deze dag." : "Nog geen afspraken.") + "</p>";
      return;
    }
    var vorige = "", toonDagkop = zoek || gekozenDag === "alles";
    $("#afspraken-lijst").innerHTML = lijst.map(function (a) {
      var dag = a.start_tijd.slice(0, 10), kop = "";
      if (toonDagkop && dag !== vorige) { kop = '<div class="dagkop">' + dagNaam(dag) + "</div>"; vorige = dag; }
      var voorbij = a.eind_tijd.slice(0, 16) <= nu, bezig = !voorbij && a.start_tijd.slice(0, 16) <= nu;
      var klas = a.geannuleerd ? " geannuleerd" : bezig ? " bezig" : voorbij ? " voorbij" : "";
      var duur = Math.round((new Date(a.eind_tijd) - new Date(a.start_tijd)) / 60000);
      var tel = esc(a.telefoon);
      if (isBlok(a)) {
        return kop + '<div class="afspraak blok' + (a.geannuleerd ? " geannuleerd" : voorbij ? " voorbij" : "") + '">' +
          '<div class="uur">' + hhmm(a.start_tijd.slice(11)) + "<small>tot " + hhmm(a.eind_tijd.slice(11)) + "</small></div>" +
          '<div><div class="wie">⛔ Geblokkeerd</div>' +
          '<div class="wat">' + esc(a.naam) + ' <span class="label">' + duur + " min</span>" +
            (a.geannuleerd ? ' <span class="label weg">opgeheven</span>' : bezig ? ' <span class="label weg">nu gesloten</span>' : "") + "</div>" +
          '<div class="acties">' + (a.geannuleerd ? "" : voorbij ? "" : '<button class="knop grijs" data-vrij="' + a.id + '">Opheffen</button>') + "</div>" +
          "</div></div>";
      }
      return kop + '<div class="afspraak' + klas + '">' +
        '<div class="uur">' + hhmm(a.start_tijd.slice(11)) + "<small>tot " + hhmm(a.eind_tijd.slice(11)) + "</small></div>" +
        "<div>" +
          '<div class="wie">' + esc(a.naam) + "</div>" +
          '<div class="wat">' + esc(a.dienst_naam) + ' <span class="label">' + duur + " min</span>" +
            (a.prijs != null ? ' <span class="label">' + euro(a.prijs) + "</span>" : "") +
            (a.geannuleerd ? ' <span class="label weg">geannuleerd</span>' : bezig ? ' <span class="label nu">nu bezig</span>' : "") + "</div>" +
          (a.opmerking ? '<div class="opm">💬 ' + esc(a.opmerking) + "</div>" : "") +
          '<div class="acties">' +
            '<a class="knop grijs" href="tel:' + tel + '">📞 ' + tel + "</a>" +
            '<a class="knop grijs" href="https://wa.me/' + waNummer(a.telefoon) + '" target="_blank" rel="noopener">WhatsApp</a>' +
            (a.email ? '<a class="knop grijs" href="mailto:' + esc(a.email) + '">✉️ Mail</a>' : "") +
            (a.geannuleerd
              ? '<button class="knop grijs" data-herstel="' + a.id + '">Herstel</button>'
              : voorbij ? "" : '<button class="knop rood" data-annuleer="' + a.id + '">Annuleer</button>') +
          "</div>" +
        "</div></div>";
    }).join("");
  }

  $("#dagen").addEventListener("click", function (e) {
    var b = e.target.closest("[data-dag]"); if (!b) return;
    gekozenDag = b.dataset.dag;
    $("#zoek").value = "";
    if (gekozenDag !== "alles") $("#n-datum").value = gekozenDag;
    renderAfspraken();
  });
  $("#zoek").addEventListener("input", renderAfspraken);
  $("#toon-geannuleerd").addEventListener("change", renderAfspraken);

  // Automatisch vernieuwen: elke minuut, en als je terugkomt naar het scherm
  setInterval(function () { if (!$("#v-app").hidden && !$('section[data-tab="afspraken"]').hidden) laadAfspraken(); }, 60000);
  document.addEventListener("visibilitychange", function () { if (!document.hidden && !$("#v-app").hidden) laadAfspraken(); });

  $("#afspraken-lijst").addEventListener("click", function (e) {
    var b = e.target.closest("[data-annuleer],[data-herstel],[data-vrij]");
    if (!b) return;
    var vrij = !!b.dataset.vrij;
    var annuleer = !!b.dataset.annuleer || vrij;
    if (vrij && !confirm("Blokkering opheffen? Klanten kunnen dan weer boeken in die periode.")) return;
    if (!vrij && annuleer && !confirm("Deze afspraak annuleren? Het tijdstip komt dan weer vrij.")) return;
    db.from("afspraken").update({ geannuleerd: annuleer }).eq("id", b.dataset.annuleer || b.dataset.herstel || b.dataset.vrij).then(function (r) {
      if (r.error) return meld(foutTekst(r.error));
      meld(vrij ? "Blokkering opgeheven." : annuleer ? "Afspraak geannuleerd." : "Afspraak hersteld.", true);
      laadAfspraken();
    });
  });

  $("#nieuwe-afspraak").addEventListener("submit", function (e) {
    e.preventDefault();
    var d = diensten.find(function (x) { return x.id === Number($("#n-dienst").value); });
    var start = $("#n-datum").value + "T" + $("#n-tijd").value;
    var eind = new Date(start);
    eind.setMinutes(eind.getMinutes() + d.duur_min);
    var eindStr = isoDag(eind) + "T" + String(eind.getHours()).padStart(2, "0") + ":" + String(eind.getMinutes()).padStart(2, "0");
    db.from("afspraken").insert({
      dienst_id: d.id, dienst_naam: d.naam, prijs: d.prijs, start_tijd: start, eind_tijd: eindStr,
      naam: $("#n-naam").value.trim(), telefoon: $("#n-tel").value.trim(), opmerking: $("#n-opm").value.trim() || null
    }).then(function (r) {
      if (r.error) return meld(foutTekst(r.error));
      meld("Afspraak toegevoegd.", true);
      var dag = $("#n-datum").value;
      e.target.reset();
      $("#n-datum").value = dag;
      $("#nieuw-details").open = false;
      gekozenDag = dag;
      laadAfspraken();
    });
  });

  /* ---------- Tijd blokkeren (snel sluiten) ---------- */
  function hm(d) { return String(d.getHours()).padStart(2, "0") + ":" + String(d.getMinutes()).padStart(2, "0"); }
  function nuAfgerond() { var d = new Date(); d.setSeconds(0, 0); d.setMinutes(Math.floor(d.getMinutes() / 5) * 5); return d; }
  function blokDefaults() {
    var dag = gekozenDag && gekozenDag !== "alles" ? gekozenDag : isoDag(plusDagen(0));
    if (!$("#b-datum").value) $("#b-datum").value = dag;
  }
  $("#blok-details").addEventListener("toggle", function () { if (this.open) { $("#nieuw-details").open = false; blokDefaults(); } });
  $("#nieuw-details").addEventListener("toggle", function () { if (this.open) $("#blok-details").open = false; });

  $("#blok-form").addEventListener("click", function (e) {
    var b = e.target.closest("[data-snel]"); if (!b) return;
    var soort = b.dataset.snel, van = nuAfgerond(), vandaag = isoDag(plusDagen(0));
    var u = openTijden[van.getDay()] || {};
    if (soort === "dag") {
      var dag = $("#b-datum").value || vandaag;
      var ud = openTijden[new Date(dag + "T00:00:00").getDay()] || {};
      $("#b-van").value = hhmm(ud.open) || "09:00";
      $("#b-tot").value = hhmm(ud.sluit) || "19:00";
      return;
    }
    $("#b-datum").value = vandaag;
    var tot;
    if (soort === "rest") {
      tot = hhmm(u.sluit) || "23:55";
    } else {
      var t = new Date(van.getTime() + Number(soort) * 60000);
      tot = t.getDate() !== van.getDate() ? "23:55" : hm(t);
    }
    $("#b-van").value = hm(van);
    $("#b-tot").value = tot;
  });

  $("#blok-form").addEventListener("submit", function (e) {
    e.preventDefault();
    var dag = $("#b-datum").value, van = $("#b-van").value, tot = $("#b-tot").value;
    if (tot <= van) return meld("Het einduur moet na het beginuur liggen.");
    var start = dag + "T" + van, eind = dag + "T" + tot;
    // Staan er al klanten in die periode? Dan eerst melden (de database laat geen overlap toe).
    var botsing = afspraken.filter(function (a) {
      return !a.geannuleerd && a.start_tijd.slice(0, 16) < eind && a.eind_tijd.slice(0, 16) > start;
    });
    if (botsing.length) {
      return meld("In die periode staan al afspraken: " + botsing.map(function (a) {
        return hhmm(a.start_tijd.slice(11)) + " " + (isBlok(a) ? "(blokkering)" : a.naam);
      }).join(", ") + ". Annuleer of verplaats die eerst, of kies een andere periode.");
    }
    db.from("afspraken").insert({
      dienst_id: null, dienst_naam: BLOK, prijs: null, start_tijd: start, eind_tijd: eind,
      naam: $("#b-reden").value.trim() || "Gesloten", telefoon: "geblokkeerd"
    }).then(function (r) {
      if (r.error) return meld(foutTekst(r.error));
      meld("Geblokkeerd van " + van + " tot " + tot + ". Klanten kunnen dan niet boeken.", true);
      e.target.reset();
      $("#blok-details").open = false;
      gekozenDag = dag;
      laadAfspraken();
    });
  });

  /* ---------- Diensten ---------- */
  function laadDiensten() {
    return db.from("diensten").select("*").order("volgorde").then(function (r) {
      if (r.error) return meld(foutTekst(r.error));
      diensten = r.data;
      $("#n-dienst").innerHTML = diensten.filter(function (d) { return d.actief; }).map(function (d) {
        return '<option value="' + d.id + '">' + esc(d.naam) + " (" + d.duur_min + " min)</option>";
      }).join("");
      $("#diensten-beheer").innerHTML = diensten.map(dienstRij).join("");
    });
  }
  function dienstRij(d) {
    return '<div class="dienst-rij" data-id="' + (d.id || "") + '">' +
      '<label class="veld naamveld">Naam<input data-v="naam" value="' + esc(d.naam) + '" required></label>' +
      '<label class="veld">Prijs €<input data-v="prijs" type="number" min="0" step="0.5" value="' + esc(d.prijs) + '"></label>' +
      '<label class="veld">Duur (min)<input data-v="duur_min" type="number" min="5" max="240" step="5" value="' + esc(d.duur_min) + '"></label>' +
      '<label class="veld">Volgorde<input data-v="volgorde" type="number" value="' + esc(d.volgorde) + '"></label>' +
      '<label class="aan"><input data-v="actief" type="checkbox"' + (d.actief ? " checked" : "") + "> zichtbaar</label></div>";
  }
  $("#dienst-nieuw").addEventListener("click", function () {
    $("#diensten-beheer").insertAdjacentHTML("beforeend",
      dienstRij({ naam: "", prijs: 0, duur_min: 30, volgorde: diensten.length + 1, actief: true }));
    $("#diensten-beheer .dienst-rij:last-child input").focus();
  });
  $("#diensten-opslaan").addEventListener("click", function () {
    var bestaand = [], nieuw = [];
    $$("#diensten-beheer .dienst-rij").forEach(function (rij) {
      var v = function (k) { return $('[data-v="' + k + '"]', rij); };
      var obj = {
        naam: v("naam").value.trim(), prijs: Number(v("prijs").value), duur_min: Number(v("duur_min").value),
        volgorde: Number(v("volgorde").value) || 0, actief: v("actief").checked
      };
      if (!obj.naam) return;
      if (rij.dataset.id) { obj.id = Number(rij.dataset.id); bestaand.push(obj); } else nieuw.push(obj);
    });
    var werk = bestaand.map(function (o) { var id = o.id; delete o.id; return db.from("diensten").update(o).eq("id", id); });
    if (nieuw.length) werk.push(db.from("diensten").insert(nieuw));
    Promise.all(werk).then(function (res) {
      var f = res.find(function (r) { return r.error; });
      if (f) return meld(foutTekst(f.error));
      meld("Diensten opgeslagen. De website toont meteen de nieuwe prijzen.", true);
      laadDiensten();
    });
  });

  /* ---------- Openingsuren ---------- */
  function laadUren() {
    return db.from("openingsuren").select("*").then(function (r) {
      if (r.error) return meld(foutTekst(r.error));
      $("#uren-beheer").innerHTML = [1, 2, 3, 4, 5, 6, 0].map(function (dag) {
        var u = r.data.find(function (x) { return x.dag === dag; }) || { dag: dag };
        var dicht = !u.open;
        return '<div class="uur-rij" data-dag="' + dag + '"><strong>' + DAGEN[dag] + "</strong>" +
          '<input type="time" data-v="open" value="' + hhmm(u.open) + '"' + (dicht ? " disabled" : "") + ">" +
          '<input type="time" data-v="sluit" value="' + hhmm(u.sluit) + '"' + (dicht ? " disabled" : "") + ">" +
          '<label class="dicht"><input type="checkbox" data-v="dicht"' + (dicht ? " checked" : "") + "> gesloten</label></div>";
      }).join("");
    });
  }
  $("#uren-beheer").addEventListener("change", function (e) {
    if (e.target.dataset.v !== "dicht") return;
    var rij = e.target.closest(".uur-rij");
    $$('input[type="time"]', rij).forEach(function (i) { i.disabled = e.target.checked; });
  });
  $("#uren-opslaan").addEventListener("click", function () {
    var rijen = [], fout = "";
    $$("#uren-beheer .uur-rij").forEach(function (rij) {
      var dicht = $('[data-v="dicht"]', rij).checked;
      var open = $('[data-v="open"]', rij).value, sluit = $('[data-v="sluit"]', rij).value;
      if (!dicht && (!open || !sluit || sluit <= open)) fout = "Controleer de uren van " + DAGEN[rij.dataset.dag] + ".";
      rijen.push({ dag: Number(rij.dataset.dag), open: dicht ? null : open, sluit: dicht ? null : sluit });
    });
    if (fout) return meld(fout);
    db.from("openingsuren").upsert(rijen).then(function (r) {
      if (r.error) return meld(foutTekst(r.error));
      meld("Openingsuren opgeslagen.", true);
    });
  });

  /* ---------- Mail bij boeking (alleen als barber-hudai-mail.sql is uitgevoerd) ---------- */
  var mailBeschikbaar = false;
  function laadMail() {
    return db.from("mail_instellingen").select("*").eq("id", 1).maybeSingle().then(function (r) {
      mailBeschikbaar = !r.error && !!r.data;
      $("#mail-paneel").hidden = !mailBeschikbaar;
      if (!mailBeschikbaar) return;
      $("#m-naar").value = r.data.naar_email || "";
      $("#m-klant").checked = r.data.klant_bevestiging;
    });
  }
  $("#mail-opslaan").addEventListener("click", function () {
    db.from("mail_instellingen").update({
      naar_email: $("#m-naar").value.trim() || null, klant_bevestiging: $("#m-klant").checked
    }).eq("id", 1).then(function (r) {
      if (r.error) return meld(foutTekst(r.error));
      meld("Mailinstellingen opgeslagen.", true);
    });
  });

  /* ---------- Instellingen ---------- */
  function laadInstellingen() {
    laadMail();
    return db.from("instellingen").select("*").eq("id", 1).single().then(function (r) {
      if (r.error) return meld(foutTekst(r.error));
      var s = r.data;
      $("#i-melding").value = s.melding || "";
      $("#i-van").value = s.gesloten_van || "";
      $("#i-tot").value = s.gesloten_tot || "";
      $("#i-boeken").checked = s.boeken_aan;
      $("#i-stap").value = String(s.stap_min);
      $("#i-dagen").value = s.dagen_vooruit;
    });
  }
  $("#inst-opslaan").addEventListener("click", function () {
    var van = $("#i-van").value || null, tot = $("#i-tot").value || null;
    if (van && tot && tot < van) return meld("De einddatum ligt vóór de begindatum.");
    db.from("instellingen").update({
      melding: $("#i-melding").value.trim() || null, gesloten_van: van, gesloten_tot: tot || van,
      boeken_aan: $("#i-boeken").checked, stap_min: Number($("#i-stap").value),
      dagen_vooruit: Number($("#i-dagen").value) || 30
    }).eq("id", 1).then(function (r) {
      if (r.error) return meld(foutTekst(r.error));
      meld("Opgeslagen.", true);
    });
  });
})();
