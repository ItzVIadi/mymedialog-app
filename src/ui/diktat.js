// Knopf "Notiz diktieren" fuer ein Textfeld (Bewertung, Staffel oder Folge).
import { h } from "./dom.js";
import { diktatMoeglich, startDiktat, textEinfuegen } from "./sprache.js";

export function diktierKnopf(ctx, feld, fehler) {
  let diktat = null;
  const text = "🎤 Notiz diktieren";
  const mikro = h("button", { type: "button", class: "sekundaer mikro", "aria-pressed": "false", onclick: () => {
    if (diktat) { diktat.stopp(); return; }
    fehler.textContent = "";
    mikro.setAttribute("aria-pressed", "true"); mikro.textContent = "■ Aufnahme beenden";
    diktat = startDiktat({ onText: (x) => textEinfuegen(feld, x), onFehler: (m) => { fehler.textContent = m; },
      onEnde: () => { diktat = null; mikro.setAttribute("aria-pressed", "false"); mikro.textContent = text; feld.dispatchEvent(new Event("change", { bubbles: true })); } });
  } }, text);
  ctx.beimSchliessen.add(() => { if (diktat) diktat.stopp(); });
  if (!diktatMoeglich()) { mikro.disabled = true; mikro.title = "Dieser Browser kann keine Spracheingabe (Chrome/Edge nutzen)."; }
  return mikro;
}
