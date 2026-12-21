// Eine Zeile fuer einen gefundenen Titel (Suche und Entdecken).
import { h } from "./dom.js";
import { artName } from "../arten.js";
import { istGeplant } from "../model.js";

export function trefferZeile(ctx, t) {
  const { bib } = ctx;
  const id = t.quelle + ":" + t.quelleId;
  const da = Object.hasOwn(bib.zustand.titel, id) ? bib.zustand.titel[id] : null;
  return h("button", { type: "button", class: "treffer-zeile" + (da ? " vorhanden" : ""), onclick: () => {
    if (da) { ctx.gehe("#/titel/" + encodeURIComponent(id) + "?vorhanden=1"); return; }
    ctx.zurueck = location.hash; ctx.vorschau = t; ctx.gehe("#/vorschau");
  } },
  t.bild ? h("img", { src: t.bild, alt: "", loading: "lazy" }) : h("div", { class: "ohnebild klein" }, t.titel.slice(0, 1)),
  h("div", { class: "kachel-text" }, h("strong", null, t.titel), h("span", null, [artName(bib.zustand.arten, t.art), t.jahr, (t.sprachen || []).join(", "), (t.autoren || []).join(", ")].filter(Boolean).join(" · ")), h("span", { class: "genres" }, (t.genres || []).slice(0, 4).join(", ")), da ? h("span", { class: "schon" }, istGeplant(da) ? "✓ Schon auf deiner Merkliste" : "✓ Schon in deiner Bibliothek") : null));
}
