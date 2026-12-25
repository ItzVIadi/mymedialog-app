import { h, leeren } from "./dom.js";
import { artName } from "../arten.js";
import { entdecke, ENTDECKBAR } from "../sources/entdecken.js";
import { netzText } from "../sources/gemeinsam.js";
import { trefferZeile, stelleScrollHer } from "./treffer.js";

export function zeigeEntdecken(root, ctx) {
  // Stand bleibt erhalten, damit man aus der Vorschau an dieselbe Stelle zurueckkommt
  const S = ctx.entdecken || (ctx.entdecken = { art: "anime", ordnung: "beliebt", treffer: [], seite: 0, mehr: true });
  let lauf = 0;
  const arten = h("div", { class: "chips wahl-raster drei" }), ordnungen = h("div", { class: "chips wahl-raster" });
  const liste = h("div", { class: "treffer" });
  const hinweis = h("p", { class: "hinweis", "aria-live": "polite" });
  const weiter = h("button", { type: "button", class: "sekundaer", hidden: true, onclick: () => lade() }, "Mehr anzeigen");
  const chip = (aktiv, name, fn) => h("button", { type: "button", class: "chip" + (aktiv ? " aktiv" : ""), onclick: fn }, name);
  const neu = (aenderung) => { Object.assign(S, aenderung, { treffer: [], seite: 0, mehr: true }); zeichne(); lade(); };
  function zeichne() {
    leeren(arten).append(...ENTDECKBAR.map((a) => chip(S.art === a, artName(ctx.bib.zustand.arten, a), () => neu({ art: a }))));
    leeren(ordnungen).append(chip(S.ordnung === "beliebt", "Beliebt", () => neu({ ordnung: "beliebt" })), chip(S.ordnung === "beste", "Am besten bewertet", () => neu({ ordnung: "beste" })));
    leeren(liste).append(...S.treffer.map((t) => trefferZeile(ctx, t)));
    weiter.hidden = !S.mehr || !S.treffer.length;
  }
  async function lade() {
    const mein = ++lauf;
    hinweis.textContent = "Lädt …"; weiter.hidden = true;
    try {
      const r = await entdecke(S.art, { tmdbKey: ctx.tmdbKey, ordnung: S.ordnung, seite: S.seite + 1 });
      if (mein !== lauf) return;
      const da = new Set(S.treffer.map((t) => t.quelleId));
      S.treffer = S.treffer.concat(r.treffer.filter((t) => !da.has(t.quelleId))); S.seite++; S.mehr = r.mehr;
      hinweis.textContent = S.treffer.length ? "" : "Nichts gefunden.";
    } catch (e) { if (mein !== lauf) return; hinweis.textContent = "Laden nicht möglich: " + netzText(e); S.mehr = true; }
    zeichne();
  }
  root.append(h("a", { href: "#/neu", class: "zurueck" }, "← Zurück zur Suche"), h("h2", null, "Entdecken"), arten, ordnungen, hinweis, liste, weiter);
  zeichne();
  stelleScrollHer(ctx);
  if (!S.treffer.length) lade();
}
