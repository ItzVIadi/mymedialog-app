import { h, info } from "./dom.js";
import { artName } from "../arten.js";
import { newTitel, setzeGeplant } from "../model.js";
import { reiheHinweis, hole, ordnerZu } from "./reihe.js";
import { gruppeVon } from "../gruppen.js";
import { serienOrdnerId } from "../sources/bundle.js";

// Vorschau eines Suchtreffers: ansehen, ohne etwas zu speichern. Erst "Hinzufuegen" legt den Titel an.
export function zeigeVorschau(root, ctx) {
  const { bib } = ctx;
  const t = ctx.vorschau;
  if (!t) { ctx.ersetze("#/neu"); return; }
  const id = t.quelle + ":" + t.quelleId;
  if (Object.hasOwn(bib.zustand.titel, id)) { ctx.ersetze("#/titel/" + encodeURIComponent(id) + "?vorhanden=1"); return; }
  // Eine Serie, die schon als Ordner da ist, oeffnet den Ordner statt ein zweites Mal angelegt zu werden.
  const serie = serienOrdnerId(t) && ordnerZu(bib.zustand, t);
  if (serie) { ctx.ersetze("#/ordner/" + encodeURIComponent(serie)); return; }
  const fehler = h("p", { class: "hinweis fehler", role: "alert" });
  let offen = false;
  const wahl = h("div", { class: "hinzu-wahl", hidden: true, role: "group", "aria-label": "Wohin hinzufügen?" });

  async function hinzu(geplant) {
    fehler.textContent = "";
    try {
      const n = newTitel(t); if (geplant) setzeGeplant(n, true);
      const gid = gruppeVon(bib.zustand, id); if (gid) n.gruppe = gid;
      const r = bib.titelHinzufuegen(n);
      if (r.neu) await ctx.speichern();
      ctx.vorschau = null;
      ctx.ersetze("#/titel/" + encodeURIComponent(r.titel.id) + (geplant ? "" : "?aktion=sichtung")); // gesehen: gleich bewerten
    } catch (e) { fehler.textContent = "Konnte nicht hinzugefügt werden: " + e.message; }
  }
  wahl.append(h("p", { class: "hinweis" }, "Wohin soll der Titel?"),
    h("div", { class: "zeile" },
      h("button", { type: "button", class: "haupt kein-abstand", onclick: () => hinzu(false) }, "Angeschaut"), h("span", { class: "hinweis" }, "Du hast ihn gesehen und willst ihn bewerten."),),
    h("div", { class: "zeile" },
      h("button", { type: "button", class: "sekundaer", onclick: () => hinzu(true) }, "Noch anschauen"), h("span", { class: "hinweis" }, "Auf die Merkliste, bewerten kannst du später.")));
  const knopf = h("button", { type: "button", class: "haupt kein-abstand", "aria-expanded": "false", onclick: async () => {
    // Serien mit mehreren Staffeln werden Ordner: erst die Staffeln waehlen. Ohne Netz oder mit nur einer Staffel wie jeder Titel.
    if (serienOrdnerId(t)) {
      knopf.disabled = true;
      const b = await hole(ctx, t).catch(() => null);
      knopf.disabled = false;
      if (location.hash !== "#/vorschau") return;
      if (b) { ctx.reihe = { bundle: b, von: id }; ctx.gehe("#/reihe"); return; }
    }
    offen = !offen; wahl.hidden = !offen; knopf.setAttribute("aria-expanded", String(offen));
  } }, "+ Hinzufügen");

  const genres = (t.genres || []).slice(0, 8);
  root.append(
    h("div", { class: "vorschau-kopf" }, h("a", { href: "#/neu", class: "zurueck", onclick: (e) => { e.preventDefault(); history.back(); } }, "← Zurück"), knopf),
    wahl, fehler,
    reiheHinweis(ctx, t),
    h("p", { class: "hinweis" }, "Vorschau: Dieser Titel ist noch nicht in deiner Bibliothek. ", info("Du siehst nur, was die Suche gefunden hat. Erst wenn du oben rechts auf „Hinzufügen“ klickst und wählst, wird er gespeichert.")),
    h("div", { class: "profil-kopf" },
      t.bild ? h("img", { src: t.bild, alt: "" }) : h("div", { class: "ohnebild" }, t.titel.slice(0, 1)),
      h("div", null, h("h2", null, t.titel),
        h("p", null, [artName(bib.zustand.arten, t.art), t.jahr, (t.sprachen || []).join(", ")].filter(Boolean).join(" · ")),
        (t.autoren || []).length ? h("p", null, "von " + t.autoren.join(", ")) : null,
        (t.titelAlt || []).length ? h("p", { class: "alt" }, t.titelAlt.join(" · ")) : null,
        genres.length ? h("div", { class: "chips" }, genres.map((g) => h("span", { class: "chip statisch" }, g))) : null)));
}
