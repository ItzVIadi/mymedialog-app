// Eine Zeile fuer einen gefundenen Titel (Suche und Entdecken).
import { h } from "./dom.js";
import { titelBild } from "./titelbild.js";
import { artName } from "../arten.js";
import { statusVon } from "../status.js";

// Aus der Vorschau zurueck: wieder an dieselbe Stelle der Liste
export function stelleScrollHer(ctx) {
  const s = ctx.scroll;
  if (!s || s.von !== location.hash) return false;
  ctx.scroll = null;
  requestAnimationFrame(() => scrollTo(0, s.y));
  return true;
}

export function trefferZeile(ctx, t) {
  const { bib } = ctx;
  // Zusammengefasste Treffer: Wer den Titel schon aus der anderen Quelle hat, sieht das auch hier.
  const id = [t.quelle + ":" + t.quelleId, ...(t.auch || [])].find((x) => Object.hasOwn(bib.zustand.titel, x)) || t.quelle + ":" + t.quelleId;
  const da = Object.hasOwn(bib.zustand.titel, id) ? bib.zustand.titel[id] : null;
  return h("button", { type: "button", class: "treffer-zeile" + (da ? " vorhanden" : ""), onclick: () => {
    ctx.scroll = { von: location.hash, y: scrollY };
    if (da) { ctx.gehe("#/titel/" + encodeURIComponent(id) + "?vorhanden=1"); return; }
    ctx.zurueck = location.hash; ctx.vorschau = t; ctx.gehe("#/vorschau");
  } },
  titelBild(t, { klein: true }),
  h("div", { class: "kachel-text" }, h("strong", null, t.titel), h("span", null, [artName(bib.zustand.arten, t.art), t.jahr, (t.sprachen || []).join(", "), (t.autoren || []).join(", ")].filter(Boolean).join(" · ")), h("span", { class: "genres" }, (t.genres || []).slice(0, 4).join(", ")), da ? h("span", { class: "schon" }, { geplant: "✓ Schon auf deiner Merkliste", schaut: "✓ Schaust du gerade" }[statusVon(da)] || "✓ Schon in deiner Bibliothek") : null));
}
