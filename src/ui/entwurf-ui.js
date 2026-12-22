import { h } from "./dom.js";
import { speichereEntwurf, loescheEntwurf, holeEntwurf, notiereEntwurf, vergissNotiz } from "../entwurf.js";

export const VERWERFEN = "Deine Eingaben verwerfen?";

// Haengt ein Formular an die Entwurfs-Speicherung: jede Aenderung wird (leicht verzoegert) gesichert,
// beim Schliessen sofort, und beim naechsten Oeffnen wiederhergestellt. Jede Eingabe ist ausserdem ein Schritt fuer "Rueckgaengig";
// beschreibe(vorher, nachher) sagt, was es war. setze(wert, true) = zurueckgenommen, sonst Entwurf geladen.
export function entwurfAnbinden({ ctx, key, form, hole, setze, leer, banner, beschreibe = () => "Eingabe" }) {
  const adapter = ctx.adapter, { verlauf } = ctx;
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
  let stand = hole();
  const merke = (e) => {
    if (aus) return;
    const neu = hole(), feld = e && e.target !== form && e.target.matches("input, textarea") ? e.target : null, regler = !!feld && feld.type === "range";
    verlauf.formSchritt(key, stand, neu, beschreibe(stand, neu), feld, { regler, fertig: regler && e.type === "change" });
    stand = neu;
    spaeter();
  };
  form.addEventListener("input", merke);
  form.addEventListener("change", merke);
  const abmelden = verlauf.meldeFormular(key, (wert) => { setze(wert, true); stand = hole(); spaeter(); });
  ctx.beimSchliessen.add(() => { if (uhr) jetzt(true); abmelden(); });

  holeEntwurf(adapter, key).then((e) => {
    if (!e || aus || !form.isConnected) return;
    setze(e.wert); stand = hole();
    const geholt = JSON.stringify(stand);
    const zeit = new Date(e.zeit).toLocaleTimeString("de-DE", { hour: "2-digit", minute: "2-digit" });
    banner.replaceChildren(h("span", null, "Entwurf von " + zeit + " Uhr wiederhergestellt. "), h("button", { type: "button", class: "link", onclick: async () => {
      if (JSON.stringify(hole()) !== geholt && !confirm(VERWERFEN)) return;
      clearTimeout(uhr); uhr = null; aus = true; vergissNotiz(key); await loescheEntwurf(adapter, key); leer(); banner.replaceChildren(); aus = false;
      const neu = hole(); verlauf.formSchritt(key, stand, neu, "Entwurf verworfen"); stand = neu;
    } }, "Verwerfen"));
  }).catch(() => {});

  return { fertig: async () => { aus = true; clearTimeout(uhr); abmelden(); verlauf.vergissFormular(key); vergissNotiz(key); await loescheEntwurf(adapter, key).catch(() => {}); } };
}
