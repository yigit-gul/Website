// Markeert de dag van vandaag in de tabel met openingsuren
// en toont of de zaak nu open is.
(function () {
  var rijen = document.querySelectorAll(".uren tr[data-dag]");
  if (!rijen.length) return;
  var nu = new Date();
  var dag = nu.getDay(); // 0 = zondag
  var minuten = nu.getHours() * 60 + nu.getMinutes();
  var status = document.querySelector("[data-open-status]");

  rijen.forEach(function (rij) {
    if (Number(rij.dataset.dag) !== dag) return;
    rij.classList.add("vandaag");
    if (!status) return;
    // data-uren="09:00-18:00" of "11:00-14:00,17:00-22:00" of "" (gesloten)
    var open = (rij.dataset.uren || "").split(",").some(function (blok) {
      var d = blok.split("-");
      if (d.length !== 2) return false;
      var van = toMin(d[0]), tot = toMin(d[1]);
      if (tot <= van) tot += 24 * 60; // over middernacht
      return minuten >= van && minuten < tot;
    });
    status.textContent = open ? "● Nu open" : "● Nu gesloten";
    status.style.color = open ? "#16a34a" : "#dc2626";
  });

  function toMin(t) {
    var p = t.trim().split(":");
    return Number(p[0]) * 60 + Number(p[1] || 0);
  }

  var jaar = document.querySelector("[data-jaar]");
  if (jaar) jaar.textContent = nu.getFullYear();
})();
