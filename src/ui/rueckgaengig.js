// Pfeil unten rechts nimmt die letzte Aenderung zurueck (auch Strg+Z). Dazu die Leiste unten: "... geloescht. Rueckgaengig" und "Zurueckgenommen: ... Wiederholen".
import { h } from "./dom.js";
import { symbol } from "./symbole.js";
import { Verlauf } from "../rueckgaengig.js";

let leiste = null, uhr = null;
const weg = () => { clearTimeout(uhr); if (leiste) leiste.remove(); leiste = null; };
function zeigeLeiste(text, knopfText, tun, dauer = 10000) {
  weg();
  leiste = h("div", { class: "update-leiste rueckgaengig-leiste", role: "status" }, h("span", null, text), knopfText ? h("button", { type: "button", class: "haupt", onclick: () => { weg(); tun(); } }, knopfText) : null);
  document.body.append(leiste);
  uhr = setTimeout(weg, dauer);
}
// Der kurze Hinweis nach dem Zuruecknehmen steht nicht im Weg: Der naechste Tipp daneben schliesst ihn.
document.addEventListener("pointerdown", (e) => { if (leiste && leiste.classList.contains("kurz") && !leiste.contains(e.target)) weg(); });

export function starteVerlauf(ctx) {
  const knopf = h("button", { type: "button", class: "zurueck-pfeil", hidden: true, onclick: () => nimm() }, symbol("zurueck"));
  const verlauf = ctx.verlauf = new Verlauf(() => ctx.bib.zustand, () => {
    const e = verlauf && verlauf.naechster();
    knopf.hidden = !e;
    document.body.classList.toggle("mit-pfeil", !!e);
    if (e) { knopf.title = "Rückgängig: " + e.text; knopf.setAttribute("aria-label", "Rückgängig: " + e.text); }
  });
  ctx.bib.vorSpeichern = () => verlauf.halteFest();
  ctx.bib.nachFremdem = () => verlauf.halteFest(true); // Aenderungen anderer Fenster sind keine eigenen Schritte
  const zeichne = async (e) => {
    if (e.art !== "stand") return;
    try { await ctx.speichern(); } catch (_) { /* Alarm erscheint oben */ }
    ctx.neu();
  };
  async function nimm(schritt) {
    const e = verlauf.zurueck(schritt);
    if (!e) return;
    await zeichne(e);
    zeigeLeiste("Zurückgenommen: " + e.text, e.art === "tat" ? null : "Wiederholen", () => { verlauf.wiederhole(e); zeichne(e); }, 5000);
    leiste.classList.add("kurz");
  }
  ctx.nimmZurueck = nimm;
  document.addEventListener("keydown", (e) => {
    if (e.key.toLowerCase() !== "z" || !(e.ctrlKey || e.metaKey) || e.shiftKey || e.altKey) return;
    if (e.target.closest && e.target.closest("textarea, input:not([type=range]):not([type=checkbox])")) return; // im Textfeld gilt das Zurueck des Browsers
    e.preventDefault(); nimm();
  });
  document.body.append(knopf);
}

// Nach dem Loeschen: gut sichtbar, 10 Sekunden, auch ueber einen Seitenwechsel. Nimmt denselben Schritt zurueck wie der Pfeil.
export function zeigeRueckgaengig(ctx, text) {
  const e = ctx.verlauf.naechster();
  if (e) zeigeLeiste(text, "Rückgängig", () => ctx.nimmZurueck(e));
}
