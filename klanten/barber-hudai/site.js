/* BarberHB: openingsstatus, animaties, fotoviewer, live gegevens en online boeken */
(function () {
  "use strict";

  /* Na herladen altijd bovenaan beginnen (ook als er nog een #sectie in het adres staat) */
  if ("scrollRestoration" in history) history.scrollRestoration = "manual";
  if (location.hash) history.replaceState(null, "", location.pathname + location.search);
  // Gebruik "auto" ("instant" is geen geldige ScrollBehavior-waarde in alle Safari-versies).
  function naarBoven() {
    try { window.scrollTo({ top: 0, left: 0, behavior: "auto" }); }
    catch (_) { window.scrollTo(0, 0); }
  }
  naarBoven();
  window.addEventListener("load", naarBoven);

  var cfg = window.SITE_CONFIG || {};
  var DAGEN = ["zondag", "maandag", "dinsdag", "woensdag", "donderdag", "vrijdag", "zaterdag"];
  var MAANDEN = ["jan", "feb", "mrt", "apr", "mei", "jun", "jul", "aug", "sep", "okt", "nov", "dec"];
  var $ = function (s, el) { return (el || document).querySelector(s); };
  var $$ = function (s, el) { return Array.prototype.slice.call((el || document).querySelectorAll(s)); };

  var db = null;          // Supabase-client (als geconfigureerd)
  var data = { diensten: [], uren: [], instellingen: null };

  /* ---------- Hulpjes ---------- */
  function toMin(t) { var p = String(t).split(":"); return Number(p[0]) * 60 + Number(p[1] || 0); }
  function hhmm(t) { return String(t).slice(0, 5); }
  function euro(n) { return "€" + (Number(n) % 1 ? Number(n).toFixed(2).replace(".", ",") : Number(n)); }
  function isoDatum(d) {
    return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
  }
  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }

  /* ---------- Jaartal + telefoonlinks ---------- */
  $$("[data-jaar]").forEach(function (el) { el.textContent = new Date().getFullYear(); });
  if (cfg.telefoon) $$("a[data-tel]").forEach(function (a) { a.href = "tel:" + cfg.telefoon; });
  if (cfg.whatsapp) $$("a[data-whatsapp]").forEach(function (a) { a.href = "https://wa.me/" + cfg.whatsapp; });
  if (cfg.googleReviews) $$("a[data-google-reviews]").forEach(function (a) { a.href = cfg.googleReviews; a.hidden = false; });

  /* ---------- Online boeken via Acuity ---------- */
  // boekenAan: false in config.js → geen online boeken, alle boekknoppen worden belknoppen
  var boekenUit = cfg.boekenAan === false;
  var acuity = boekenUit ? "" : (cfg.acuityUrl || "");
  if (acuity) (function () {
    var dlgA = $("#acuity-dialog"), frame = $("iframe", dlgA), geladen = false;
    function zetLinks() { $$("[data-boek]").forEach(function (a) { a.href = acuity; a.target = "_blank"; a.rel = "noopener"; }); }
    zetLinks();
    document.addEventListener("click", function (e) {
      var a = e.target.closest("[data-boek]");
      if (!a || e.ctrlKey || e.metaKey || e.shiftKey) return;
      if (!dlgA || !dlgA.showModal) return; // oude browser: gewoon de link in een nieuw tabblad
      e.preventDefault();
      if (!geladen) { frame.src = acuity + (acuity.indexOf("?") < 0 ? "?" : "&") + "ref=embedded_csp"; geladen = true; }
      dlgA.showModal();
    });
    $$("[data-sluit]", dlgA).forEach(function (b) { b.addEventListener("click", function () { dlgA.close(); }); });
    dlgA.addEventListener("click", function (e) { if (e.target === dlgA) dlgA.close(); });
    window.__acuityLinks = zetLinks; // na het opnieuw tekenen van de dienstenlijst
  })();

  /* ---------- Openingsstatus + vandaag markeren ---------- */
  function updateStatus() {
    var nu = new Date(), dag = nu.getDay(), min = nu.getHours() * 60 + nu.getMinutes();
    var open = false;
    $$(".uren tr[data-dag]").forEach(function (rij) {
      var isVandaag = Number(rij.dataset.dag) === dag;
      rij.classList.toggle("vandaag", isVandaag);
      if (!isVandaag) return;
      open = (rij.dataset.uren || "").split(",").some(function (blok) {
        var d = blok.split("-");
        return d.length === 2 && min >= toMin(d[0]) && min < toMin(d[1]);
      });
    });
    var st = $("[data-open-status]");
    if (st) {
      st.textContent = open ? "● Nu open" : "● Nu gesloten";
      st.style.color = open ? "#15803d" : "#b91c1c";
    }
  }
  updateStatus();

  /* ---------- Animaties bij scrollen ---------- */
  var reduce = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  if ("IntersectionObserver" in window && !reduce) {
    var io = new IntersectionObserver(function (items) {
      items.forEach(function (it) {
        if (it.isIntersecting) { it.target.classList.add("zichtbaar"); io.unobserve(it.target); }
      });
    }, { rootMargin: "0px 0px -8% 0px" });
    document.documentElement.classList.add("anim");
    $$("[data-anim]").forEach(function (el) { io.observe(el); });
  }

  /* ---------- Galerij: doorlopende fotorij ---------- */
  (function () {
    var g = $(".galerij");
    if (!g) return;
    var fotos = $$(".foto", g);
    if (fotos.length < 3) return;
    var KOPIEEN = 4; // genoeg om ook brede schermen te vullen; de animatie schuift precies 1 kopie op
    function rij(lijst, richting) {
      var r = document.createElement("div"), s = document.createElement("div");
      r.className = "rij " + richting;
      s.className = "spoor";
      for (var k = 0; k < KOPIEEN; k++) lijst.forEach(function (f) {
        var c = f.cloneNode(true);
        if (k || richting === "rechts") { c.setAttribute("aria-hidden", "true"); c.setAttribute("data-kloon", ""); }
        s.appendChild(c);
      });
      r.appendChild(s);
      return r;
    }
    g.innerHTML = "";
    g.classList.add("loop");
    var r = rij(fotos, "links"), spoor = r.firstChild;
    g.appendChild(r);

    // Pijltjes
    function pijl(kant, label, teken) {
      var b = document.createElement("button");
      b.type = "button"; b.className = "galerij-pijl " + kant; b.setAttribute("aria-label", label); b.textContent = teken;
      g.appendChild(b); return b;
    }
    var vorige = pijl("links", "Vorige foto's", "‹"), volgende = pijl("rechts", "Volgende foto's", "›");

    // Automatisch schuiven + zelf scrollen (swipen, slepen, pijltjes, muiswiel)
    var stil = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    var SNELHEID = 32;            // pixels per seconde
    var WACHT = 2500;             // ms na zelf scrollen voor het weer vanzelf gaat
    var pos = 0, gezet = 0, laatsteActie = 0, vast = false, hover = false, vorigeTijd = 0, wrapTimer;
    function breedte() { return spoor.scrollWidth / KOPIEEN; }
    function zet(x) { pos = x; r.scrollLeft = x; gezet = r.scrollLeft; }
    function omslaan() { // blijf in het midden van de kopieën, zodat het eindeloos doorgaat
      var w = breedte(); if (!w) return;
      var x = r.scrollLeft;
      if (x >= 2 * w) zet(x - w); else if (x < w * 0.5) zet(x + w);
    }
    function actie() { laatsteActie = Date.now(); }
    function stap(t) {
      var dt = vorigeTijd ? Math.min(t - vorigeTijd, 100) / 1000 : 0; vorigeTijd = t;
      if (!stil && !vast && !hover && Date.now() - laatsteActie > WACHT && !document.hidden) {
        if (Math.abs(r.scrollLeft - gezet) > 2) pos = r.scrollLeft; // gebruiker heeft intussen gescrold
        zet(pos + SNELHEID * dt);
        var w = breedte(); if (w && pos >= 2 * w) zet(pos - w);
      }
      requestAnimationFrame(stap);
    }
    function start() { zet(breedte()); requestAnimationFrame(stap); }
    if (document.readyState === "complete") start(); else window.addEventListener("load", start);
    setTimeout(function () { if (!pos) zet(breedte()); }, 300);

    r.addEventListener("scroll", function () {
      if (Math.abs(r.scrollLeft - gezet) > 2) actie();
      clearTimeout(wrapTimer); wrapTimer = setTimeout(omslaan, 150);
    }, { passive: true });
    ["touchstart", "wheel", "keydown"].forEach(function (ev) { r.addEventListener(ev, actie, { passive: true }); });
    r.addEventListener("touchend", actie, { passive: true });
    r.addEventListener("mouseenter", function () { hover = true; });
    r.addEventListener("mouseleave", function () { hover = false; actie(); });

    // Slepen met de muis (op gsm doet de browser het swipen zelf)
    var startX = 0, startScroll = 0, gesleept = false;
    r.addEventListener("pointerdown", function (e) {
      if (e.pointerType !== "mouse" || e.button !== 0) return;
      vast = true; gesleept = false; startX = e.clientX; startScroll = r.scrollLeft; actie();
    });
    window.addEventListener("pointermove", function (e) {
      if (!vast) return;
      var dx = e.clientX - startX;
      if (Math.abs(dx) > 5 && !gesleept) { gesleept = true; r.classList.add("sleept"); }
      r.scrollLeft = startScroll - dx;
    });
    window.addEventListener("pointerup", function () {
      if (!vast) return;
      vast = false; r.classList.remove("sleept"); actie(); omslaan();
    });
    r.addEventListener("click", function (e) { // na slepen geen foto openen
      if (gesleept) { e.stopPropagation(); e.preventDefault(); gesleept = false; }
    }, true);
    r.addEventListener("dragstart", function (e) { e.preventDefault(); });

    function schuif(richting) {
      actie();
      var f = $(".foto", spoor), stapje = f ? f.getBoundingClientRect().width + parseFloat(getComputedStyle(f).marginRight) : 300;
      r.scrollBy({ left: richting * stapje, behavior: "smooth" });
    }
    vorige.addEventListener("click", function () { schuif(-1); });
    volgende.addEventListener("click", function () { schuif(1); });
  })();

  /* ---------- Fotoviewer ---------- */
  var viewer = $("#viewer");
  $$(".galerij .foto").forEach(function (f) {
    var bg = f.style.backgroundImage;
    if (!bg || bg === "none") return; // nog geen echte foto
    f.classList.add("klikbaar");
    f.setAttribute("tabindex", "0");
    f.setAttribute("role", "button");
    function open() {
      $("img", viewer).src = bg.slice(5, -2).replace(/\\"/g, '"');
      viewer.showModal();
    }
    f.addEventListener("click", open);
    f.addEventListener("keydown", function (e) { if (e.key === "Enter") open(); });
  });
  if (viewer) viewer.addEventListener("click", function () { viewer.close(); });
  $$(".galerij [data-kloon]").forEach(function (f) { f.setAttribute("tabindex", "-1"); });

  /* ---------- Navigatie: zwart bij scrollen, gsm-menu, actieve link ---------- */
  (function () {
    var nav = $("#nav"); if (!nav) return;
    var menuKnop = $(".nav-menu", nav);
    function opScroll() { nav.classList.toggle("vast", window.scrollY > 40); }
    opScroll();
    window.addEventListener("scroll", opScroll, { passive: true });

    function zetMenu(open) {
      nav.classList.toggle("open", open);
      menuKnop.setAttribute("aria-expanded", String(open));
      menuKnop.setAttribute("aria-label", open ? "Menu sluiten" : "Menu openen");
      document.body.style.overflow = open ? "hidden" : "";
      document.body.classList.toggle("menu-open", open);
    }
    menuKnop.addEventListener("click", function () { zetMenu(!nav.classList.contains("open")); });
    $$(".nav-links a", nav).forEach(function (a) { a.addEventListener("click", function () { zetMenu(false); }); });
    document.addEventListener("keydown", function (e) { if (e.key === "Escape") zetMenu(false); });

    // Actieve link volgt de sectie die in beeld is
    var links = $$(".nav-links a", nav);
    var secties = links.map(function (a) { return document.querySelector(a.getAttribute("href")); }).filter(Boolean);
    if ("IntersectionObserver" in window) {
      var spy = new IntersectionObserver(function (items) {
        items.forEach(function (it) {
          if (!it.isIntersecting) return;
          links.forEach(function (a) { a.classList.toggle("actief", a.getAttribute("href") === "#" + it.target.id); });
        });
      }, { rootMargin: "-45% 0px -50% 0px" });
      secties.forEach(function (s) { spy.observe(s); });
    }
  })();

  /* ---------- Hero: video-achtergrond (of bewegende foto's als terugval) ---------- */
  (function () {
    var hero = $(".hero"), video = $(".hero-video"), knop = $(".hero-pauze");
    if (!hero) return;
    var hv = cfg.heroVideo || {};
    var mobiel = window.matchMedia ? window.matchMedia("(max-width: 640px)").matches : (window.innerWidth <= 640);
    var src = (mobiel && hv.mobiel) || hv.desktop || hv.mobiel;
    var gepauzeerd = false;

    if (video && src && !reduce) {
      if (hv.poster) video.poster = hv.poster;
      // src zonder extensie: we bieden .webm (Chrome/Android) en .mp4 (iPhone/Safari) aan
      ["webm", "mp4"].forEach(function (ext) {
        var s = document.createElement("source");
        s.src = src + "." + ext; s.type = "video/" + ext;
        video.appendChild(s);
      });
      video.load();
      video.addEventListener("playing", function () { hero.classList.add("met-video"); }, { once: true });
      video.addEventListener("error", function () { hero.classList.remove("met-video"); });
      var p = video.play();
      if (p && p.catch) p.catch(function () { /* autoplay geblokkeerd: foto's blijven bewegen */ });
    }

    if (knop) knop.addEventListener("click", function () {
      gepauzeerd = !gepauzeerd;
      hero.classList.toggle("gepauzeerd", gepauzeerd);
      knop.setAttribute("aria-pressed", String(gepauzeerd));
      knop.setAttribute("aria-label", gepauzeerd ? "Achtergrond afspelen" : "Achtergrond pauzeren");
      knop.firstElementChild.textContent = gepauzeerd ? "▶" : "❚❚";
      if (video && video.currentSrc) { if (gepauzeerd) video.pause(); else video.play(); }
    });
  })();

  /* ---------- Contactformulier: naar de mail van de zaak, anders via WhatsApp ---------- */
  (function () {
    var form = $("#contact-form"); if (!form) return;
    var melding = $(".form-melding", form), knop = $("button[type=submit]", form);
    function toon(tekst, soort) { melding.textContent = tekst; melding.className = "form-melding vol " + soort; melding.hidden = false; }
    function viaWhatsApp(v) {
      var tekst = "Hallo, ik ben " + v.naam + " (" + v.onderwerp + ").\n\n" + v.bericht +
        (v.email ? "\n\nE-mail: " + v.email : "") + (v.telefoon ? "\nTel: " + v.telefoon : "");
      var url = "https://wa.me/" + (cfg.whatsapp || "") + "?text=" + encodeURIComponent(tekst);
      var w = window.open(url, "_blank");
      if (w) w.opener = null; else window.location.href = url; // pop-up geblokkeerd: gewoon doorsturen
      toon("WhatsApp is geopend met je bericht. Druk daar nog op verzenden.", "ok");
    }
    form.addEventListener("submit", function (e) {
      e.preventDefault();
      if (form.website.value) return; // spam-robot
      var v = {
        naam: form.naam.value.trim(), onderwerp: form.onderwerp.value, email: form.email.value.trim(),
        telefoon: form.telefoon.value.trim(), bericht: form.bericht.value.trim()
      };
      if (!form.checkValidity()) { form.reportValidity(); return; }
      if (!v.email && !v.telefoon) { toon("Geef je e-mail of telefoonnummer, zodat we kunnen antwoorden.", "fout"); form.email.focus(); return; }
      if (!db) { viaWhatsApp(v); return; }
      knop.disabled = true; knop.textContent = "Versturen...";
      db.rpc("stuur_bericht", { p_naam: v.naam, p_bericht: v.bericht, p_onderwerp: v.onderwerp, p_email: v.email || null, p_telefoon: v.telefoon || null })
        .then(function (r) {
          if (r.error) {
            // Functie bestaat (nog) niet: val terug op WhatsApp. Anders: toon de uitleg van de database.
            if (/stuur_bericht|function|schema cache/i.test(r.error.message || "")) { viaWhatsApp(v); return; }
            toon(r.error.message, "fout"); return;
          }
          form.reset();
          toon("Bedankt " + v.naam.split(" ")[0] + "! Je bericht is verstuurd. We antwoorden zo snel mogelijk.", "ok");
        })
        .catch(function () { viaWhatsApp(v); })
        .then(function () { knop.disabled = false; knop.textContent = "Bericht versturen"; });
    });
  })();

  /* ---------- Supabase: live gegevens ---------- */
  if (!cfg.supabaseUrl || !cfg.supabaseAnonKey) {
    // Geen online boeken: boekknoppen bellen gewoon
    belKnoppen();
    return;
  }

  var s = document.createElement("script");
  s.src = "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.45.4/dist/umd/supabase.js";
  s.onload = start;
  s.onerror = function () { console.warn("Supabase kon niet laden; statische gegevens blijven staan."); belKnoppen(); };
  document.head.appendChild(s);

  // Terugval: boekknoppen bellen gewoon als online boeken niet beschikbaar is
  function belKnoppen() {
    if (acuity) { window.__acuityLinks(); return; }
    $$("[data-boek]").forEach(function (a) {
      if (cfg.telefoon) a.href = "tel:" + cfg.telefoon;
      if (boekenUit) {
        a.removeAttribute("target");
        a.textContent = a.classList.contains("boek") ? "Bel →" : a.classList.contains("nav-boek") ? "Bel ons" : "Bel voor een afspraak";
      }
    });
  }
  if (boekenUit) belKnoppen();

  function start() {
    db = window.supabase.createClient(cfg.supabaseUrl, cfg.supabaseAnonKey);
    Promise.all([
      db.from("diensten").select("id,naam,prijs,duur_min").eq("actief", true).order("volgorde"),
      db.from("openingsuren").select("*"),
      db.from("instellingen").select("*").eq("id", 1).maybeSingle()
    ]).then(function (r) {
      if (r[0].error || r[1].error) throw r[0].error || r[1].error;
      data.diensten = r[0].data || [];
      data.uren = r[1].data || [];
      data.instellingen = r[2].data || {};
      renderDiensten();
      renderUren();
      renderMelding();
      updateStatus();
      if (data.diensten.length) koppelBoekknoppen(); else belKnoppen();
    }).catch(function (e) { console.warn("Gegevens laden mislukt:", e); belKnoppen(); });
  }

  function renderDiensten() {
    var lijst = $("#diensten-lijst");
    if (!lijst || !data.diensten.length) return;
    var oms = cfg.omschrijvingen || {};
    lijst.innerHTML = data.diensten.map(function (d) {
      return '<div class="dienst"><h3>' + esc(d.naam) + '</h3><span class="prijs">' + euro(d.prijs) +
        '</span>' + (oms[d.naam] ? '<p class="omschr">' + esc(oms[d.naam]) + '</p>' : '') + '<span class="duur">' + d.duur_min + ' min</span><a class="boek" href="#" data-boek="' + d.id + '">Boek →</a></div>';
    }).join("");
  }

  function renderUren() {
    var tabel = $("#uren-tabel");
    if (!tabel || !data.uren.length) return;
    var volgorde = [1, 2, 3, 4, 5, 6, 0];
    tabel.innerHTML = volgorde.map(function (dag) {
      var u = data.uren.find(function (x) { return x.dag === dag; });
      if (!u || !u.open) return '<tr data-dag="' + dag + '" data-uren=""><td>' + DAGEN[dag] + "</td><td>gesloten</td></tr>";
      return '<tr data-dag="' + dag + '" data-uren="' + hhmm(u.open) + "-" + hhmm(u.sluit) + '"><td>' + DAGEN[dag] +
        "</td><td>" + hhmm(u.open) + " — " + hhmm(u.sluit) + "</td></tr>";
    }).join("");
  }

  function renderMelding() {
    var m = data.instellingen && data.instellingen.melding;
    var el = $("#melding");
    if (!el) return;
    if (m) { el.textContent = m; el.hidden = false; } else { el.hidden = true; }
  }

  /* ---------- Online boeken ---------- */
  var dlg = $("#boek-dialog");
  var keuze = { dienst: null, datum: null, tijd: null };

  function koppelBoekknoppen() {
    if (acuity) { window.__acuityLinks(); return; }
    if (boekenUit) { belKnoppen(); return; }
    if (data.instellingen && data.instellingen.boeken_aan === false) { belKnoppen(); return; }
    document.addEventListener("click", function (e) {
      var a = e.target.closest("[data-boek]");
      if (!a) return;
      e.preventDefault();
      openBoeken(a.dataset.boek ? Number(a.dataset.boek) : null);
    });
  }

  function stap(n) {
    $$(".stap", dlg).forEach(function (el) { el.hidden = el.dataset.stap !== String(n); });
    $(".boek-fout", dlg).hidden = true;
    dlg.scrollTop = 0;
  }
  function fout(msg) { var f = $(".boek-fout", dlg); f.textContent = msg; f.hidden = false; }

  function openBoeken(dienstId) {
    keuze = { dienst: null, datum: null, tijd: null };
    $("#boek-diensten").innerHTML = data.diensten.map(function (d) {
      return '<button type="button" class="keuze" data-id="' + d.id + '"><span><strong>' + esc(d.naam) +
        '</strong><small>' + d.duur_min + ' min</small></span><span class="prijs">' + euro(d.prijs) + "</span></button>";
    }).join("");
    dlg.showModal();
    var d = dienstId && data.diensten.find(function (x) { return x.id === dienstId; });
    if (d) kiesDienst(d); else stap(1);
  }

  $("#boek-diensten").addEventListener("click", function (e) {
    var b = e.target.closest(".keuze");
    if (!b) return;
    kiesDienst(data.diensten.find(function (x) { return x.id === Number(b.dataset.id); }));
  });

  function kiesDienst(d) {
    keuze.dienst = d;
    $("#boek-gekozen").textContent = d.naam + " · " + d.duur_min + " min · " + euro(d.prijs);
    renderDagen();
    stap(2);
  }

  function dagOpen(datum) {
    var ins = data.instellingen || {};
    var iso = isoDatum(datum);
    if (ins.gesloten_van && iso >= ins.gesloten_van && iso <= (ins.gesloten_tot || ins.gesloten_van)) return false;
    var u = data.uren.find(function (x) { return x.dag === datum.getDay(); });
    return !!(u && u.open);
  }

  function renderDagen() {
    var max = Math.min((data.instellingen && data.instellingen.dagen_vooruit) || 30, 60);
    var html = "", eerste = null, d = new Date();
    for (var i = 0; i <= max; i++) {
      var dag = new Date(d.getFullYear(), d.getMonth(), d.getDate() + i);
      if (!dagOpen(dag)) continue;
      if (i === 0) { // vandaag alleen tonen als er nog tijd is vóór sluiten
        var uv = data.uren.find(function (x) { return x.dag === dag.getDay(); });
        if (d.getHours() * 60 + d.getMinutes() > toMin(uv.sluit) - keuze.dienst.duur_min) continue;
      }
      var iso = isoDatum(dag);
      if (!eerste) eerste = iso;
      html += '<button type="button" class="dag" data-datum="' + iso + '"><small>' +
        (i === 0 ? "vandaag" : i === 1 ? "morgen" : DAGEN[dag.getDay()].slice(0, 2)) +
        "</small><strong>" + dag.getDate() + "</strong><small>" + MAANDEN[dag.getMonth()] + "</small></button>";
    }
    $("#boek-dagen").innerHTML = html || "<p>Er zijn momenteel geen dagen beschikbaar.</p>";
    if (eerste) kiesDag(eerste);
  }

  $("#boek-dagen").addEventListener("click", function (e) {
    var b = e.target.closest(".dag");
    if (b) kiesDag(b.dataset.datum);
  });

  function kiesDag(iso) {
    keuze.datum = iso;
    $$("#boek-dagen .dag").forEach(function (b) { b.classList.toggle("actief", b.dataset.datum === iso); });
    var tijden = $("#boek-tijden");
    tijden.innerHTML = '<p class="laden">Beschikbare tijden laden…</p>';
    db.rpc("beschikbare_tijden", { p_dienst_id: keuze.dienst.id, p_datum: iso }).then(function (r) {
      if (keuze.datum !== iso) return; // intussen andere dag gekozen
      if (r.error) { tijden.innerHTML = "<p>Kon de tijden niet laden. Probeer opnieuw.</p>"; return; }
      var lijst = (r.data || []).map(function (x) { return hhmm(typeof x === "string" ? x : x.beschikbare_tijden); });
      tijden.innerHTML = lijst.length
        ? lijst.map(function (t) { return '<button type="button" class="tijd" data-tijd="' + t + '">' + t + "</button>"; }).join("")
        : "<p>Geen vrije momenten meer op deze dag. Kies een andere dag.</p>";
    });
  }

  $("#boek-tijden").addEventListener("click", function (e) {
    var b = e.target.closest(".tijd");
    if (!b) return;
    keuze.tijd = b.dataset.tijd;
    var d = new Date(keuze.datum + "T00:00:00");
    $("#boek-samenvatting").innerHTML = "<strong>" + esc(keuze.dienst.naam) + "</strong><br>" +
      DAGEN[d.getDay()] + " " + d.getDate() + " " + MAANDEN[d.getMonth()] + " om " + keuze.tijd +
      " · " + euro(keuze.dienst.prijs);
    stap(3);
    $("#b-naam").focus();
  });

  $$("[data-terug]", dlg).forEach(function (b) {
    b.addEventListener("click", function () { stap(Number(b.dataset.terug)); });
  });
  $$("[data-sluit]", dlg).forEach(function (b) { b.addEventListener("click", function () { dlg.close(); }); });

  $("#boek-form").addEventListener("submit", function (e) {
    e.preventDefault();
    var knop = $("button[type=submit]", e.target);
    knop.disabled = true; knop.textContent = "Bezig…";
    db.rpc("boek_afspraak", {
      p_dienst_id: keuze.dienst.id, p_datum: keuze.datum, p_tijd: keuze.tijd,
      p_naam: $("#b-naam").value, p_telefoon: $("#b-tel").value,
      p_email: $("#b-email").value || null, p_opmerking: $("#b-opmerking").value || null
    }).then(function (r) {
      knop.disabled = false; knop.textContent = "Afspraak bevestigen";
      if (r.error) {
        fout(r.error.message || "Er ging iets mis. Probeer opnieuw of bel ons.");
        if (/beschikbaar|geboekt/.test(r.error.message || "")) { kiesDag(keuze.datum); stap(2); fout(r.error.message); }
        return;
      }
      $("#boek-bevestiging").innerHTML = $("#boek-samenvatting").innerHTML;
      e.target.reset();
      stap(4);
    });
  });
})();
