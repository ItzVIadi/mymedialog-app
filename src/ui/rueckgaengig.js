// Leiste unten "... geloescht. Rueckgaengig", bleibt 10 Sekunden, auch ueber einen Seitenwechsel.
import { h } from "./dom.js";

let leiste = null, uhr = null;
const weg = () => { clearTimeout(uhr); if (leiste) leiste.remove(); leiste = null; };

export function zeigeRueckgaengig(ctx, text, zurueck) {
  weg();
  const knopf = h("button", { type: "button", class: "haupt", onclick: async () => {
    weg(); zurueck(ctx.bib.zustand);
    try { await ctx.speichern(); } catch (_) { /* Alarm erscheint oben */ }
    ctx.neu();
  } }, "Rückgängig");
  leiste = h("div", { class: "update-leiste rueckgaengig-leiste", role: "status" }, h("span", null, text), knopf);
  document.body.append(leiste);
  uhr = setTimeout(weg, 10000);
}
