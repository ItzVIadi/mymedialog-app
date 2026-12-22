import { h, info } from "./dom.js";
import { titelBild } from "./titelbild.js";
import { doppelter } from "../eigen.js";
import { artName } from "../arten.js";
import { newTitel } from "../model.js";
import { setzeStatus } from "../status.js";
import { reiheHinweis, hole, ordnerZu } from "./reihe.js";
import { gruppeVon } from "../gruppen.js";
import { serienOrdnerId } from "../sources/bundle.js";
import { holeBeschreibung } from "../sources/beschreibung.js";

export const doppeltFrage = (da) => "„" + da.titel + "“" + (da.jahr ? " (" + da.jahr + ")" : "") + " ist schon in deiner Bibliothek.\n\nTrotzdem noch einmal hinzufügen?";
const LANG = 320; // laengere Texte erst gekuerzt zeigen
const geladen = new Map(); // je Titel nur einmal laden, solange die App offen ist

// Worum geht es, wie lang, wie gut: wird nur angezeigt und nicht gespeichert.
function beschreibung(ctx, t, id) {
  const box = h("section", { class: "beschreibung", "aria-live": "polite" }, h("p", { class: "hinweis" }, "Beschreibung wird geladen …"));
  if (!geladen.has(id)) {
    const stopp = new AbortController(), zeit = setTimeout(() => stopp.abort(), 10000);
    geladen.set(id, holeBeschreibung(t, { tmdbKey: ctx.tmdbKey, rawgKey: ctx.rawgKey, signal: stopp.signal }).finally(() => clearTimeout(zeit)).catch((e) => { geladen.delete(id); throw e; }));
  }
  geladen.get(id).then((b) => {
    if (!b) { box.replaceChildren(h("p", { class: "hinweis" }, "Zu diesem Titel gibt es keine Beschreibung.")); return; }
    const fakten = b.fakten.concat(b.wertung ? ["★ " + b.wertung + " bei " + b.quelle] : []);
    const kurz = b.text.length > LANG ? b.text.slice(0, LANG).replace(/\s+\S*$/, "") + " …" : b.text;
    const text = h("p", { class: "beschreibung-text", lang: b.englisch ? "en" : "de" }, kurz);
    const mehr = kurz !== b.text ? h("button", { type: "button", class: "link", "aria-expanded": "false", onclick: () => { const auf = text.textContent === kurz; text.textContent = auf ? b.text : kurz; mehr.textContent = auf ? "Weniger" : "Weiterlesen"; mehr.setAttribute("aria-expanded", String(auf)); } }, "Weiterlesen") : null;
    box.replaceChildren(...[fakten.length ? h("p", { class: "fakten" }, fakten.join(" · ")) : null, b.text ? text : null, mehr,
      h("p", { class: "hinweis" }, (b.text ? "Beschreibung von " : "Angaben von ") + b.quelle + (b.englisch ? ", nur auf Englisch verfügbar" : "") + ".")].filter(Boolean));
  }).catch(() => { box.replaceChildren(h("p", { class: "hinweis" }, "Beschreibung konnte nicht geladen werden.")); });
  return box;
}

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

  async function hinzu(status) {
    fehler.textContent = "";
    const da = doppelter(bib.zustand, t);
    if (da && !confirm(doppeltFrage(da))) return;
    try {
      const n = newTitel(t);
      const gid = gruppeVon(bib.zustand, id); if (gid) n.gruppe = gid;
      setzeStatus(bib.zustand, n, status);
      const r = bib.titelHinzufuegen(n);
      if (r.neu) await ctx.speichern();
      ctx.vorschau = null;
      ctx.ersetze("#/titel/" + encodeURIComponent(r.titel.id) + (status === "gesehen" ? "?aktion=sichtung" : "")); // gesehen: gleich bewerten
    } catch (e) { fehler.textContent = "Konnte nicht hinzugefügt werden: " + e.message; }
  }
  wahl.append(h("p", { class: "hinweis" }, "Wohin soll der Titel?"),
    h("div", { class: "zeile" },
      h("button", { type: "button", class: "haupt kein-abstand", onclick: () => hinzu("gesehen") }, "Angeschaut"), h("span", { class: "hinweis" }, "Du hast ihn gesehen und willst ihn bewerten.")),
    h("div", { class: "zeile" },
      h("button", { type: "button", class: "sekundaer", onclick: () => hinzu("schaut") }, "Schaue gerade"), h("span", { class: "hinweis" }, "Du bist mittendrin und willst dir den Stand merken.")),
    h("div", { class: "zeile" },
      h("button", { type: "button", class: "sekundaer", onclick: () => hinzu("geplant") }, "Noch anschauen"), h("span", { class: "hinweis" }, "Auf die Merkliste, bewerten kannst du später.")));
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
    h("p", { class: "hinweis" }, "Vorschau: Dieser Titel ist noch nicht in deiner Bibliothek. ", info("Du siehst nur, was die Suche gefunden hat. Erst wenn du oben rechts auf „Hinzufügen“ klickst und wählst, wird er gespeichert.")),
    h("div", { class: "profil-kopf" },
      titelBild(t),
      h("div", null, h("h2", null, t.titel),
        h("p", null, [artName(bib.zustand.arten, t.art), t.jahr, (t.sprachen || []).join(", ")].filter(Boolean).join(" · ")),
        (t.autoren || []).length ? h("p", null, "von " + t.autoren.join(", ")) : null,
        (t.titelAlt || []).length ? h("p", { class: "alt" }, t.titelAlt.join(" · ")) : null,
        genres.length ? h("p", { class: "genre-kopf" }, "Genres – was ist es?") : null,
        genres.length ? h("div", { class: "chips" }, genres.map((g) => h("span", { class: "chip statisch" }, g))) : null)),
    beschreibung(ctx, t, id), reiheHinweis(ctx, t));
}
