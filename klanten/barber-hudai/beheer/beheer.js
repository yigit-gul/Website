/* Beheerpaneel Barber Hudai */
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
  db.auth.getSession().then(function (r) { r.data.session ? naLogin() : toon("v-login"); });

  $("#v-login").addEventListener("submit", function (e) {
    e.preventDefault();
    var f = $("#login-fout"); f.hidden = true;
    db.auth.signInWithPassword({ email: $("#l-email").value.trim(), password: $("#l-ww").value }).then(function (r) {
      if (r.error) { f.textContent = "Inloggen mislukt: controleer e-mail en wachtwoord."; f.hidden = false; return; }
      naLogin();
    });
  });

  $("#uitloggen").addEventListener("click", function () { db.auth.signOut().then(function () { toon("v-login"); }); });

  function naLogin() {
    db.rpc("is_beheerder").then(function (r) {
      if (!r.data) {
        db.auth.signOut();
        toon("v-login");
        var f = $("#login-fout"); f.textContent = "Dit account heeft geen toegang tot het beheer."; f.hidden = false;
        return;
      }
      toon("v-app");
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
  function laadAfspraken() {
    var lijst = $("#afspraken-lijst");
    var q = db.from("afspraken").select("*").gte("eind_tijd", lokaalNu()).order("start_tijd").limit(300);
    if (!$("#toon-geannuleerd").checked) q = q.eq("geannuleerd", false);
    return q.then(function (r) {
      if (r.error) { lijst.innerHTML = '<p class="leeg">Kon afspraken niet laden.</p>'; return; }
      if (!r.data.length) { lijst.innerHTML = '<p class="leeg">Geen komende afspraken.</p>'; return; }
      var html = "", vorigeDag = "";
      r.data.forEach(function (a) {
        var dag = a.start_tijd.slice(0, 10);
        if (dag !== vorigeDag) {
          var d = new Date(dag + "T00:00:00");
          html += '<div class="dagkop">' + DAGEN[d.getDay()] + " " + d.toLocaleDateString("nl-BE", { day: "numeric", month: "long" }) + "</div>";
          vorigeDag = dag;
        }
        html += '<div class="afspraak' + (a.geannuleerd ? " geannuleerd" : "") + '">' +
          '<div class="uur">' + hhmm(a.start_tijd.slice(11)) + "</div>" +
          '<div><div class="wie">' + esc(a.naam) + " · " + esc(a.dienst_naam) + "</div>" +
          '<div class="det"><a href="tel:' + esc(a.telefoon) + '">' + esc(a.telefoon) + "</a>" +
          (a.email ? " · " + esc(a.email) : "") + " · tot " + hhmm(a.eind_tijd.slice(11)) +
          (a.opmerking ? "<br>“" + esc(a.opmerking) + "”" : "") + "</div></div>" +
          (a.geannuleerd
            ? '<button class="knop grijs klein" data-herstel="' + a.id + '">Herstel</button>'
            : '<button class="knop rood klein" data-annuleer="' + a.id + '">Annuleer</button>') +
          "</div>";
      });
      lijst.innerHTML = html;
    });
  }
  $("#toon-geannuleerd").addEventListener("change", laadAfspraken);

  $("#afspraken-lijst").addEventListener("click", function (e) {
    var b = e.target.closest("[data-annuleer],[data-herstel]");
    if (!b) return;
    var annuleer = !!b.dataset.annuleer;
    if (annuleer && !confirm("Deze afspraak annuleren? Het tijdstip komt dan weer vrij.")) return;
    db.from("afspraken").update({ geannuleerd: annuleer }).eq("id", b.dataset.annuleer || b.dataset.herstel).then(function (r) {
      if (r.error) return meld(foutTekst(r.error));
      meld(annuleer ? "Afspraak geannuleerd." : "Afspraak hersteld.", true);
      laadAfspraken();
    });
  });

  $("#nieuwe-afspraak").addEventListener("submit", function (e) {
    e.preventDefault();
    var d = diensten.find(function (x) { return x.id === Number($("#n-dienst").value); });
    var start = $("#n-datum").value + "T" + $("#n-tijd").value;
    var eind = new Date(start);
    eind.setMinutes(eind.getMinutes() + d.duur_min);
    var eindStr = eind.getFullYear() + "-" + String(eind.getMonth() + 1).padStart(2, "0") + "-" + String(eind.getDate()).padStart(2, "0") +
      "T" + String(eind.getHours()).padStart(2, "0") + ":" + String(eind.getMinutes()).padStart(2, "0");
    db.from("afspraken").insert({
      dienst_id: d.id, dienst_naam: d.naam, prijs: d.prijs, start_tijd: start, eind_tijd: eindStr,
      naam: $("#n-naam").value.trim(), telefoon: $("#n-tel").value.trim()
    }).then(function (r) {
      if (r.error) return meld(foutTekst(r.error));
      meld("Afspraak toegevoegd.", true);
      e.target.reset();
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
