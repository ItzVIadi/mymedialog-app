import { h } from "./dom.js";
import { istNativ } from "./sicherung.js";
import { WEB_VERSION } from "../webversion.js";
import { RELEASES_API, neuereVersion, gemerktesUpdate, pruefungFaellig } from "../appupdate.js";

// Laufende Version als Text: in der Android-App die der APK, sonst die der Web-Dateien.
export async function versionText() {
  if (!istNativ()) return "Version " + WEB_VERSION;
  try { return "Version " + (await import("../appversion.js")).APP_VERSION; } catch (_) { return "Version unbekannt"; }
}

// Sofort nachsehen (nach unten ziehen, Knopf in den Einstellungen). Ergebnis: { art: "neu" (Knopf in der Kopfzeile) | "leiste" (Web: Leiste „Aktualisieren“) | "aktuell" | "fehler", version }
let sucher = null;
export async function sucheUpdate() {
  if (!navigator.onLine) return { art: "fehler" };
  const r = sucher ? await sucher() : "fehler";
  return { art: r, version: (await versionText()).replace(/^Version /, "") };
}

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
      h("button", { type: "button", class: "sekundaer kein-abstand", "aria-label": "Später", onclick: () => { leiste.remove(); leiste = null; } }, "Später"));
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
    sucher = async () => {
      try { await reg.update(); } catch (_) { return "fehler"; }
      const w = reg.installing; // die neue Fassung wird noch geladen
      if (w) await new Promise((fertig) => { const zu = setTimeout(fertig, 20000); w.addEventListener("statechange", () => { if (w.state !== "installing") { clearTimeout(zu); fertig(); } }); });
      if (!reg.waiting) return reg.installing || (w && w.state === "redundant") ? "fehler" : "aktuell";
      pruefe(); return "leiste";
    };
    document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") suche(); });
    setInterval(suche, 30 * 60 * 1000);
  }).catch(() => {});
}

// Android-App: Sie bringt ihre Dateien fest mit und aktualisiert sich nicht selbst. Deshalb nachsehen, ob es auf GitHub eine neuere APK gibt.
// Die eingebaute Version kommt aus src/appversion.js (wird nur beim Bauen der App erzeugt; in der Web-Version fehlt die Datei, dann passiert nichts).
const GEFUNDEN = "mymedialog.app-update-gefunden";
let offen = null; // { version, link, aktuell }, solange ein Update bereitsteht

// Knopf fuer die Kopfzeile (null ohne Update). Die Kopfzeile wird bei jedem Seitenwechsel neu gebaut und holt ihn sich hier.
export function updateKnopf(vorher = async () => true) {
  if (!offen) return null;
  const { version, link, aktuell } = offen;
  return h("button", { type: "button", class: "update-knopf", "aria-label": "Update auf Version " + version + " herunterladen (installiert: " + aktuell + ")", title: "Neue Version " + version, onclick: async (e) => {
    const knopf = e.currentTarget; knopf.disabled = true; knopf.textContent = "Sichert …";
    let weiter = true;
    try { weiter = await vorher(); } catch (_) { weiter = confirm("Die Sicherung hat nicht geklappt. Trotzdem aktualisieren?"); }
    knopf.disabled = false; knopf.textContent = "Update";
    if (weiter) window.open(link, "_system");
  } }, "Update");
}

export async function pruefeAppUpdate(beiFund) {
  if (!istNativ()) return;
  let aktuell;
  try { aktuell = (await import("../appversion.js")).APP_VERSION; } catch (_) { return; }
  const setze = (r) => { offen = r ? { ...r, aktuell } : null; if (beiFund) beiFund(); };
  try { const g = gemerktesUpdate(aktuell, JSON.parse(localStorage.getItem(GEFUNDEN))); if (g) setze(g); } catch (_) {}
  let zuletzt = 0; // nur im Speicher: jeder App-Start sieht sofort nach
  let ergebnis = "fehler";
  const pruefe = async (sofort) => {
    try {
      const jetzt = Date.now();
      if (sofort ? jetzt - zuletzt < 1e4 && jetzt >= zuletzt && ergebnis !== "fehler" : !pruefungFaellig(jetzt, zuletzt)) return ergebnis; // auch beim Ziehen hoechstens alle 10 s fragen
      zuletzt = jetzt; ergebnis = "fehler";
      const antwort = await fetch(RELEASES_API, { cache: "no-store", headers: { Accept: "application/vnd.github+json" }, signal: AbortSignal.timeout ? AbortSignal.timeout(8000) : undefined });
      if (!antwort.ok) return ergebnis;
      const r = neuereVersion(aktuell, await antwort.json());
      if (r) localStorage.setItem(GEFUNDEN, JSON.stringify(r)); else localStorage.removeItem(GEFUNDEN);
      setze(r); ergebnis = r ? "neu" : "aktuell";
    } catch (_) { /* offline: spaeter nochmal */ }
    return ergebnis;
  };
  sucher = () => pruefe(true);
  pruefe();
  setInterval(() => { if (document.visibilityState === "visible") pruefe(); }, 30 * 60 * 1000); // App bleibt lange offen
  document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") pruefe(); });
}
