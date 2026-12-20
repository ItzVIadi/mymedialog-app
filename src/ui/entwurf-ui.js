import { h } from "./dom.js";
import { speichereEntwurf, loescheEntwurf, holeEntwurf } from "../entwurf.js";

// Haengt ein Formular an die Entwurfs-Speicherung: jede Aenderung wird (leicht verzoegert) gesichert,
// beim Schliessen sofort, und beim naechsten Oeffnen wiederhergestellt.
export function entwurfAnbinden({ ctx, key, form, hole, setze, leer, banner }) {
  const adapter = ctx.adapter;
  let uhr = null;
  let aus = false; // nach Speichern/Verwerfen nichts mehr schreiben
  const jetzt = () => { clearTimeout(uhr); uhr = null; if (!aus && form.isConnected) speichereEntwurf(adapter, key, hole()).catch(() => {}); };
  const spaeter = () => { if (aus) return; clearTimeout(uhr); uhr = setTimeout(jetzt, 300); };
  form.addEventListener("input", spaeter);
  form.addEventListener("change", spaeter);
  ctx.beimSchliessen.add(() => { if (uhr) jetzt(); });

  holeEntwurf(adapter, key).then((e) => {
    if (!e || aus || !form.isConnected) return;
    setze(e.wert);
    const zeit = new Date(e.zeit).toLocaleTimeString("de-DE", { hour: "2-digit", minute: "2-digit" });
    banner.replaceChildren(h("span", null, "Entwurf von " + zeit + " Uhr wiederhergestellt. "), h("button", { type: "button", class: "link", onclick: async () => { aus = true; await loescheEntwurf(adapter, key); leer(); banner.replaceChildren(); aus = false; } }, "Verwerfen"));
  }).catch(() => {});

  return { fertig: async () => { aus = true; clearTimeout(uhr); await loescheEntwurf(adapter, key).catch(() => {}); } };
}
