import { h } from "./dom.js";
import { istNativ } from "./sicherung.js";
import { RELEASES_API, neuereVersion, gemerktesUpdate, pruefungFaellig } from "../appupdate.js";

// Meldet "Neue Version verfügbar": Der neue Service Worker wartet, bis der Nutzer auf "Aktualisieren" klickt.
export function ueberwacheUpdates(vorher = async () => true) {
  if (!("serviceWorker" in navigator)) return;
  if (istNativ()) { // Die App bringt ihre Dateien mit: kein Service Worker, sonst erscheint dort nach jeder APK die Web-Leiste.
    navigator.serviceWorker.getRegistrations().then((alle) => alle.forEach((r) => r.unregister())).catch(() => {});
    return;
  }
  let leiste = null, neuLaden = false;
  const zeige = (worker) => {
    if (leiste) return;
    leiste = h("div", { class: "update-leiste", role: "status" },
      h("span", null, "Neue Version verfügbar."),
      h("button", { type: "button", class: "haupt kein-abstand", onclick: async () => { try { if (!(await vorher())) return; } catch (_) {} neuLaden = true; worker.postMessage("aktualisieren"); } }, "Aktualisieren"),
      h("button", { type: "button", class: "sekundaer kein-abstand", "aria-label": "Später", onclick: () => leiste.remove() }, "Später"));
    document.body.append(leiste);
  };
  navigator.serviceWorker.addEventListener("controllerchange", () => { if (neuLaden) location.reload(); });
  navigator.serviceWorker.register("sw.js").then((reg) => {
    const pruefe = () => { if (reg.waiting && navigator.serviceWorker.controller) zeige(reg.waiting); };
    pruefe();
    reg.addEventListener("updatefound", () => {
      const w = reg.installing;
      if (w) w.addEventListener("statechange", () => { if (w.state === "installed") pruefe(); });
    });
    const suche = () => reg.update().catch(() => {});
    document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") suche(); });
    setInterval(suche, 30 * 60 * 1000);
  }).catch(() => {});
}

// Android-App: Sie bringt ihre Dateien fest mit und aktualisiert sich nicht selbst. Deshalb nachsehen, ob es auf GitHub eine neuere APK gibt.
// Die eingebaute Version kommt aus src/appversion.js (wird nur beim Bauen der App erzeugt; in der Web-Version fehlt die Datei, dann passiert nichts).
const GEFUNDEN = "watchlog.app-update-gefunden";
let offen = null; // { version, link, aktuell }, solange ein Update bereitsteht

const laden = () => (window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.Laden) || null;

// Die App legt das Update als eine einzige Datei in "Downloads" ab. Geht das nicht, oeffnet sich wie frueher der Browser.
async function holeUpdate(knopf, link) {
  if (!laden() || !/\.apk$/i.test(link)) { window.open(link, "_system"); return; }
  knopf.disabled = true; knopf.textContent = "Lädt …";
  try {
    await laden().laden({ url: link });
    if (confirm("Das Update liegt in „Downloads“ (MyMedialog.apk). Tippe die Datei dort an, um sie zu installieren.\n\n„Downloads“ jetzt öffnen?")) await laden().zeigen();
  } catch (e) {
    if (confirm(((e && e.message) || "Das Update hat nicht geklappt.") + "\n\nStattdessen im Browser herunterladen?")) window.open(link, "_system");
  }
  knopf.disabled = false; knopf.textContent = "Update";
}

// Knopf fuer die Kopfzeile (null ohne Update). Die Kopfzeile wird bei jedem Seitenwechsel neu gebaut und holt ihn sich hier.
export function updateKnopf(vorher = async () => true) {
  if (!offen) return null;
  const { version, link, aktuell } = offen;
  return h("button", { type: "button", class: "update-knopf", "aria-label": "Update auf Version " + version + " herunterladen (installiert: " + aktuell + ")", title: "Neue Version " + version, onclick: async (e) => {
    const knopf = e.currentTarget; knopf.disabled = true; knopf.textContent = "Sichert …";
    let weiter = true;
    try { weiter = await vorher(); } catch (_) { weiter = confirm("Die Sicherung hat nicht geklappt. Trotzdem aktualisieren?"); }
    knopf.disabled = false; knopf.textContent = "Update";
    if (weiter) await holeUpdate(knopf, link);
  } }, "Update");
}

export async function pruefeAppUpdate(beiFund) {
  if (!istNativ()) return;
  let aktuell;
  try { aktuell = (await import("../appversion.js")).APP_VERSION; } catch (_) { return; }
  const setze = (r) => { offen = r ? { ...r, aktuell } : null; if (beiFund) beiFund(); };
  try { const g = gemerktesUpdate(aktuell, JSON.parse(localStorage.getItem(GEFUNDEN))); if (g) setze(g); } catch (_) {}
  let zuletzt = 0; // nur im Speicher: jeder App-Start sieht sofort nach
  const pruefe = async () => {
    try {
      const jetzt = Date.now();
      if (!pruefungFaellig(jetzt, zuletzt)) return;
      zuletzt = jetzt;
      const antwort = await fetch(RELEASES_API, { headers: { Accept: "application/vnd.github+json" } });
      if (!antwort.ok) return;
      const r = neuereVersion(aktuell, await antwort.json());
      if (r) localStorage.setItem(GEFUNDEN, JSON.stringify(r)); else localStorage.removeItem(GEFUNDEN);
      setze(r);
      if (!r && laden()) await laden().entfernen(); // installiert: die eigene Datei in Downloads wieder wegraeumen
    } catch (_) { /* offline: spaeter nochmal */ }
  };
  pruefe();
  document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") pruefe(); });
}
