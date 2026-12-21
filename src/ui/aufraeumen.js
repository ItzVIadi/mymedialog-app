import { h } from "./dom.js";
import { teileAuswahl } from "../aufraeumen.js";

const plugin = () => (typeof window !== "undefined" && window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.Aufraeumen) || null;

// Abschnitt auf der Sicherungsseite (nur Android-App): Der Nutzer markiert die Dateien selbst, sieht die Namen und bestaetigt.
export function aufraeumAbschnitt() {
  if (!plugin()) return null;
  const meldung = h("p", { class: "hinweis", "aria-live": "polite" });
  const knopf = h("button", { type: "button", class: "sekundaer", onclick: async () => {
    meldung.textContent = "";
    try {
      const { dateien } = await plugin().waehlen();
      if (!dateien.length) return;
      const { loeschen, behalten } = teileAuswahl(dateien);
      if (!loeschen.length) { meldung.textContent = "Darunter ist keine alte MyMedialog-Datei. Es wurde nichts gelöscht."; return; }
      const frage = "Diese Dateien werden endgültig gelöscht:\n\n" + loeschen.map((d) => "• " + d.name).join("\n")
        + (behalten.length ? "\n\nNicht angetastet:\n" + behalten.map((d) => "• " + d.name).join("\n") : "")
        + "\n\nDeine App und deine Bibliothek bleiben unverändert.";
      if (!confirm(frage)) return;
      const r = await plugin().loeschen({ uris: loeschen.map((d) => d.uri) });
      meldung.textContent = r.geloescht + (r.geloescht === 1 ? " Datei gelöscht." : " Dateien gelöscht.")
        + (r.geloescht < loeschen.length ? " Den Rest konnte Android nicht löschen." : "");
    } catch (e) { meldung.textContent = "Aufräumen nicht möglich: " + ((e && e.message) || e); }
  } }, "Alte Update-Dateien löschen …");
  return h("section", { class: "auto-sicherungen" },
    h("h3", null, "Alte Update-Dateien"),
    h("p", { class: "hinweis" }, "Bei jedem Update legt der Browser eine weitere Installationsdatei in „Downloads“ ab (MyMedialog, MyMedialog (1) …). Nach dem Installieren braucht sie niemand mehr. Tippe auf den Knopf und halte im Dateifenster eine Datei gedrückt, um mehrere zu markieren. Vor dem Löschen siehst du die Liste."),
    knopf, meldung);
}
