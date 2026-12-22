import { h } from "./dom.js";
import { speichereEntwurf, loescheEntwurf, holeEntwurf, notiereEntwurf, vergissNotiz } from "../entwurf.js";

export const VERWERFEN = "Deine Eingaben verwerfen? Sie lassen sich nicht zurückholen.";

// Haengt ein Formular an die Entwurfs-Speicherung: jede Aenderung wird (leicht verzoegert) gesichert,
// beim Schliessen sofort, und beim naechsten Oeffnen wiederhergestellt.
export function entwurfAnbinden({ ctx, key, form, hole, setze, leer, banner }) {
  const adapter = ctx.adapter;
  let uhr = null;
  let aus = false; // nach Speichern/Verwerfen nichts mehr schreiben
  const jetzt = (schliesst) => {
    clearTimeout(uhr); uhr = null;
    if (aus || !form.isConnected) return;
    const wert = hole(), zeit = Date.now();
    if (schliesst) notiereEntwurf(key, wert, zeit);
    speichereEntwurf(adapter, key, wert, zeit).then(() => vergissNotiz(key, zeit)).catch(() => {});
  };
  const spaeter = () => { if (aus) return; clearTimeout(uhr); uhr = setTimeout(jetzt, 300, false); };
  form.addEventListener("input", spaeter);
  form.addEventListener("change", spaeter);
  ctx.beimSchliessen.add(() => { if (uhr) jetzt(true); });

  holeEntwurf(adapter, key).then((e) => {
    if (!e || aus || !form.isConnected) return;
    setze(e.wert);
    const geholt = JSON.stringify(hole());
    const zeit = new Date(e.zeit).toLocaleTimeString("de-DE", { hour: "2-digit", minute: "2-digit" });
    banner.replaceChildren(h("span", null, "Entwurf von " + zeit + " Uhr wiederhergestellt. "), h("button", { type: "button", class: "link", onclick: async () => { if (JSON.stringify(hole()) !== geholt && !confirm(VERWERFEN)) return; aus = true; vergissNotiz(key); await loescheEntwurf(adapter, key); leer(); banner.replaceChildren(); aus = false; } }, "Verwerfen"));
  }).catch(() => {});

  return { fertig: async () => { aus = true; clearTimeout(uhr); vergissNotiz(key); await loescheEntwurf(adapter, key).catch(() => {}); } };
}
