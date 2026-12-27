// Service Worker: macht die App offlinefähig. Cacht NUR eigene Dateien (gleiche Herkunft),
// nie Antworten von AniList/TVmaze/TMDB und nie config.local.js (Schlüssel).
const CACHE = "mymedialog-0.19.0";
const KERN = ["./", "index.html", "styles.css", "manifest.webmanifest", "icons/icon-192.png", "icons/icon-512.png", "icons/icon-maskable-192.png", "icons/icon-maskable-512.png", "icons/tmdb-logo.svg",
  "src/ui/app.js", "src/ui/dom.js", "src/ui/regler.js", "src/ui/bewertungsart.js", "src/ui/hand.js", "src/ui/bildsuche.js", "src/sources/titelbilder.js", "src/ui/treffer.js", "src/ui/reihe.js", "src/ui/entdecken.js", "src/suchwert.js", "src/gruppen.js", "src/rueckgaengig.js", "src/suchtext.js", "src/paketfehler.js", "src/ui/rueckgaengig.js", "src/sources/bundle.js", "src/sources/dnb.js", "src/sources/rechtschreibung.js", "src/sources/entdecken.js", "src/ui/bibliothek.js", "src/ui/hinzufuegen.js", "src/ui/profil.js", "src/ui/eigener-titel.js",
  "src/ui/sicherung.js", "src/ui/bildwahl.js", "src/ui/entwurf-ui.js", "src/ui/sprache.js", "src/ui/diktat.js", "src/ui/teilen.js", "src/ui/profile.js", "src/paket.js", "src/teilen.js", "src/abgleich.js", "src/uebernehmen.js", "src/laufend.js", "src/qr.js", "src/qrlesen.js", "src/ui/scanner.js", "src/ui/vorschau.js", "src/ui/update.js", "src/appupdate.js", "src/ui/sicherungsleiste.js", "src/ui/erinnerung.js", "src/ui/mehrfach.js", "src/sources/spieleliste.js", "src/sicherungshinweis.js", "src/autosicherung.js", "src/ui/autosicherung.js", "src/ui/ansicht.js", "src/ui/vergleich.js", "src/ui/staffeln.js", "src/sources/folgen.js", "src/vendor/jsQR.js", "src/vendor/qrcode.mjs",
  "src/store.js", "src/zusammenfuehren.js", "src/model.js", "src/categories.js", "src/arten.js", "src/sortierung.js", "src/genres.js", "src/exportimport.js", "src/sicherungsdatei.js", "src/pdf.js", "src/liste-pdf.js", "src/ui/pdf-ausgabe.js", "src/eigen.js",
  "src/bild.js", "src/entwurf.js", "src/folgennotiz.js", "src/sources/suche.js", "src/sources/gemeinsam.js", "src/sources/anilist.js", "src/sources/tvmaze.js", "src/sources/tmdb.js", "src/sources/openlibrary.js", "src/sources/spiele.js", "src/sources/rawg.js", "src/sources/beschreibung.js", "src/status.js", "src/ui/fortschritt.js", "src/statistik.js", "src/ui/statistik.js", "src/ui/einfuehrung.js", "src/ui/ziehen.js", "src/webversion.js", "src/filter.js", "src/aussehen.js", "src/genreliste.js", "src/kategorienliste.js", "src/ui/wahlliste.js", "src/ui/kategorienwahl.js", "src/ui/symbole.js", "src/ui/titelbild.js", "src/ui/genrewahl.js", "src/ui/quellen.js", "src/ui/aussehen.js"];

self.addEventListener("install", (e) => { e.waitUntil(caches.open(CACHE).then((c) => c.addAll(KERN.map((u) => new Request(u, { cache: "reload" }))))); });
self.addEventListener("message", (e) => { if (e.data === "aktualisieren") self.skipWaiting(); });
self.addEventListener("activate", (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener("fetch", (e) => {
  const req = e.request;
  const url = new URL(req.url);
  if (req.method !== "GET" || url.origin !== self.location.origin || url.pathname.endsWith("/config.local.js")) return;
  // Zuerst aus dem eigenen Cache (startet sofort, auch bei schwachem Netz; neue Dateien kommen mit der naechsten Cache-Version).
  // Auf dem Entwicklungsrechner zuerst das Netz, damit Aenderungen sofort sichtbar sind.
  const lokal = url.hostname === "127.0.0.1" || url.hostname === "localhost";
  const netz = () => fetch(req).then((res) => {
    if (res.ok) { const kopie = res.clone(); caches.open(CACHE).then((c) => c.put(req, kopie)); }
    return res;
  });
  const cache = () => caches.open(CACHE).then((c) => c.match(req).then((r) => r || (req.mode === "navigate" ? c.match("index.html") : undefined)));
  e.respondWith(lokal ? netz().catch(() => cache().then((r) => r || Response.error())) : cache().then((r) => r || netz()));
});
