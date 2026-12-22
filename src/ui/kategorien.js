import { h, info, beiEnter } from "./dom.js";
import { hinzufuegen, umbenennen, entfernen, gehoertZu, setzeGilt, eigeneListe, fruehereGenres, angebot, sichere } from "../categories.js";
import { artName } from "../arten.js";

export function zeigeKategorien(root, ctx) {
  const { bib } = ctx;
  const alleArten = bib.zustand.arten.map((a) => a.id);
  const st = ctx.kategorienAnsicht || (ctx.kategorienAnsicht = { art: "alle" });
  if (st.art !== "alle" && !alleArten.includes(st.art)) st.art = "alle";
  const fehler = h("p", { class: "hinweis fehler", role: "alert" });
  async function aendere(fn) {
    fehler.textContent = "";
    try { bib.zustand.kategorien = fn(bib.zustand.kategorien); await ctx.speichern(); ctx.neu(); } catch (e) { fehler.textContent = e.message; }
  }
  const neuFeld = h("input", { type: "text", placeholder: st.art === "alle" ? "Neue Kategorie, z. B. Musik" : "Neue Kategorie nur für " + artName(bib.zustand.arten, st.art), maxlength: 30, "aria-label": "Neue Kategorie" });
  neuFeld.addEventListener("keydown", (e) => { if (e.key === "Enter") neuOk(); });
  const neuOk = () => aendere((k) => hinzufuegen(k, neuFeld.value, st.art === "alle" ? undefined : [st.art]));

  const geltung = (c) => (!Array.isArray(c.arten) ? "Alle Arten" : "Nur: " + (c.arten.map((a) => artName(bib.zustand.arten, a)).join(", ") || "keine Art"));
  const zeile = (c, genre) => {
    const f = h("input", { type: "text", value: c.name, maxlength: 30, "aria-label": "Name der Kategorie " + c.name });
    const benenne = () => aendere((k) => umbenennen(k, c.id, f.value));
    beiEnter(f, benenne);
    const gilt = genre ? null : st.art === "alle" ? (Array.isArray(c.arten) ? h("span", { class: "geltung" }, geltung(c)) : null)
      : h("label", { class: "haken geltung" }, h("input", { type: "checkbox", checked: gehoertZu(c, st.art), onchange: (e) => aendere((k) => setzeGilt(k, c.id, st.art, e.target.checked, alleArten)) }), " gilt für " + artName(bib.zustand.arten, st.art));
    return h("li", { class: "kat-zeile" }, f, gilt, h("button", { class: "sekundaer", onclick: benenne }, "Umbenennen"),
      genre ? null : h("button", { class: "link gefahr", onclick: () => { if (confirm("„" + c.name + "“ ausblenden? Alte Bewertungen bleiben gespeichert.")) aendere((k) => entfernen(k, c.id)); } }, "Ausblenden"));
  };
  const chip = (wert, name) => h("button", { type: "button", class: "chip" + (st.art === wert ? " aktiv" : ""), onclick: () => { st.art = wert; ctx.neu(); } }, name);
  const eigene = eigeneListe(bib.zustand.kategorien), genres = fruehereGenres(bib.zustand.kategorien);
  const da = new Set(eigene.map((c) => c.id)), g = angebot(bib.zustand.kategorien, st.art === "alle" ? "sonstiges" : st.art);
  const vorschlaege = (st.art === "alle" ? g.oben.concat(g.rest) : g.oben).map((x) => ({ name: x.name, eintraege: x.eintraege.filter((e) => !da.has(e.id)) })).filter((x) => x.eintraege.length);
  const versteckt = bib.zustand.kategorien.filter((c) => !c.aktiv && !genres.includes(c));
  root.append(...[h("a", { href: "#/", class: "zurueck" }, "← Bibliothek"),
    h("h2", null, "Kategorien ", info("Beim Bewerten wählst du aus einer Liste, was du benoten möchtest. Hier passt du die Liste an: eigene Kategorien anlegen, umbenennen oder ausblenden. Wählst du oben eine Art, kannst du anhaken, ob eine Kategorie dafür gilt. Neue Kategorien, die du in einer Art-Ansicht anlegst, gelten nur dort. Alte Noten bleiben immer erhalten.")),
    h("p", null, "Kategorien sind das, was du benotest, zum Beispiel „Story“ oder „Musik“. Genres wie „Drama“ bekommen keine Noten und stehen auf der Seite des Titels."),
    h("div", { class: "chips" }, chip("alle", "Alle Arten"), bib.zustand.arten.map((a) => chip(a.id, a.plural || a.name))),
    h("h3", null, "Deine Kategorien"),
    h("p", { class: "hinweis" }, !eigene.length ? "Noch keine. Hier erscheinen Kategorien, die du benutzt oder selbst anlegst." : st.art === "alle" ? "Die am häufigsten benutzten stehen beim Bewerten oben." : "Häkchen weg = wird beim Bewerten von " + artName(bib.zustand.arten, st.art) + " nicht angeboten."),
    h("ul", { class: "kat-liste" }, eigene.map((c) => zeile(c))),
    h("div", { class: "zeile" }, neuFeld, h("button", { class: "haupt", onclick: neuOk }, "Hinzufügen")),
    fehler,
    vorschlaege.length ? h("details", { class: "genre-auswahl", open: !!st.vorschlaege, ontoggle: (e) => { st.vorschlaege = e.target.open; } }, h("summary", null, "Vorschläge ansehen (" + vorschlaege.reduce((n, x) => n + x.eintraege.length, 0) + ")"),
      h("p", { class: "hinweis" }, "Diese Vorschläge stehen beim Bewerten zur Wahl. Tippe einen an, um ihn auszublenden."),
      vorschlaege.map((x) => h("section", null, h("h4", null, x.name), h("div", { class: "chips" }, x.eintraege.map((e) => h("button", { type: "button", class: "chip", "aria-label": e.name + " ausblenden", onclick: () => aendere((k) => entfernen(sichere(k, e.id), e.id)) }, e.name)))))) : null,
    genres.length ? h("div", { class: "fruehere-genres" }, h("h3", null, "Frühere Genre-Kategorien"), h("p", { class: "hinweis" }, "Genres bekommen keine Noten mehr. Wo du diese schon benotet hast, bleiben die Noten und zählen mit. Für andere Titel werden sie nicht mehr angeboten. Entfernen kannst du sie beim Bearbeiten einer Bewertung mit „×“."), h("ul", { class: "kat-liste" }, genres.map((c) => zeile(c, true)))) : null,
    versteckt.length ? h("div", null, h("h3", null, "Ausgeblendet"), h("ul", { class: "kat-liste" }, versteckt.map((c) => h("li", { class: "kat-zeile" }, h("span", null, c.name), h("button", { class: "sekundaer", onclick: () => aendere((k) => hinzufuegen(k, c.name)) }, "Wieder einblenden"))))) : null].filter(Boolean));
}
