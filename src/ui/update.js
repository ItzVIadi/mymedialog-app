import { h } from "./dom.js";
import { istNativ } from "./sicherung.js";
import { RELEASES_API, neuereVersion } from "../appupdate.js";

// Meldet "Neue Version verfügbar": Der neue Service Worker wartet, bis der Nutzer auf "Aktualisieren" klickt.
export function ueberwacheUpdates() {
  if (!("serviceWorker" in navigator)) return;
  let leiste = null, neuLaden = false;
  const zeige = (worker) => {
    if (leiste) return;
    leiste = h("div", { class: "update-leiste", role: "status" },
      h("span", null, "Neue Version verfügbar."),
      h("button", { type: "button", class: "haupt kein-abstand", onclick: () => { neuLaden = true; worker.postMessage("aktualisieren"); } }, "Aktualisieren"),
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
const LETZTE_PRUEFUNG = "watchlog.app-update-geprueft";
export async function pruefeAppUpdate() {
  if (!istNativ()) return;
  let aktuell;
  try { aktuell = (await import("../appversion.js")).APP_VERSION; } catch (_) { return; }
  const zeigen = (r) => {
    if (document.querySelector(".app-update-leiste")) return;
    const leiste = h("div", { class: "update-leiste app-update-leiste", role: "status" },
      h("span", null, "Neue App-Version " + r.version + " (du hast " + aktuell + ")."),
      h("button", { type: "button", class: "haupt kein-abstand", onclick: () => { window.open(r.link, "_system"); } }, "Herunterladen"),
      h("button", { type: "button", class: "sekundaer kein-abstand", "aria-label": "Später", onclick: () => leiste.remove() }, "Später"));
    document.body.append(leiste);
  };
  const pruefe = async () => {
    try {
      const jetzt = Date.now(), zuletzt = Number(localStorage.getItem(LETZTE_PRUEFUNG)) || 0;
      if (jetzt - zuletzt < 6 * 36e5) return; // hoechstens alle 6 Stunden (GitHub begrenzt Anfragen ohne Anmeldung)
      localStorage.setItem(LETZTE_PRUEFUNG, String(jetzt));
      const antwort = await fetch(RELEASES_API, { headers: { Accept: "application/vnd.github+json" } });
      if (!antwort.ok) return;
      const r = neuereVersion(aktuell, await antwort.json());
      if (r) zeigen(r);
    } catch (_) { /* offline: spaeter nochmal */ }
  };
  pruefe();
  document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") pruefe(); });
}
