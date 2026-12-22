import { h, info, beiEnter } from "./dom.js";
import { hinzufuegen, umbenennen, entfernen, sortiert, gehoertZu, setzeGilt } from "../categories.js";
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
  const zeile = (c) => {
    const f = h("input", { type: "text", value: c.name, maxlength: 30, "aria-label": "Name der Kategorie " + c.name });
    const benenne = () => aendere((k) => umbenennen(k, c.id, f.value));
    beiEnter(f, benenne);
    const gilt = st.art === "alle" ? (Array.isArray(c.arten) ? h("span", { class: "geltung" }, geltung(c)) : null)
      : h("label", { class: "haken geltung" }, h("input", { type: "checkbox", checked: gehoertZu(c, st.art), onchange: (e) => aendere((k) => setzeGilt(k, c.id, st.art, e.target.checked, alleArten)) }), " gilt für " + artName(bib.zustand.arten, st.art));
    return h("li", { class: "kat-zeile" }, f, gilt, h("button", { class: "sekundaer", onclick: benenne }, "Umbenennen"),
      h("button", { class: "link gefahr", onclick: () => { if (confirm("„" + c.name + "“ ausblenden? Alte Bewertungen bleiben gespeichert.")) aendere((k) => entfernen(k, c.id)); } }, "Ausblenden"));
  };
  const chip = (wert, name) => h("button", { type: "button", class: "chip" + (st.art === wert ? " aktiv" : ""), onclick: () => { st.art = wert; ctx.neu(); } }, name);
  const versteckt = bib.zustand.kategorien.filter((c) => !c.aktiv);
  root.append(...[h("a", { href: "#/", class: "zurueck" }, "← Bibliothek"),
    h("h2", null, "Kategorien ", info("Beim Bewerten wählst du, in welchen Kategorien du Punkte vergibst. Nicht jede Kategorie passt zu jeder Art: „Spielspaß“ ergibt bei einem Buch wenig Sinn. Wähle oben eine Art und hake an, für welche Arten eine Kategorie gelten soll. Neue Kategorien, die du in einer Art-Ansicht anlegst, gelten nur dort. Ausgeblendete Kategorien verschwinden nur aus der Auswahl, alte Bewertungen bleiben.")),
    h("p", null, "Kategorien sind das, was du benotest, zum Beispiel „Story“ oder „Musik“. Genres wie „Drama“ stehen getrennt davon auf der Seite des Titels."),
    h("div", { class: "chips" }, chip("alle", "Alle Arten"), bib.zustand.arten.map((a) => chip(a.id, a.plural || a.name))),
    h("p", { class: "hinweis" }, st.art === "alle" ? "Die am häufigsten benutzten stehen beim Bewerten oben." : "Diese Kategorien siehst du beim Bewerten von " + artName(bib.zustand.arten, st.art) + ". Häkchen weg = gilt dafür nicht."),
    h("ul", { class: "kat-liste" }, sortiert(bib.zustand.kategorien).map(zeile)),
    h("div", { class: "zeile" }, neuFeld, h("button", { class: "haupt", onclick: neuOk }, "Hinzufügen")),
    fehler,
    versteckt.length ? h("div", null, h("h3", null, "Ausgeblendet"), h("ul", { class: "kat-liste" }, versteckt.map((c) => h("li", { class: "kat-zeile" }, h("span", null, c.name), h("button", { class: "sekundaer", onclick: () => aendere((k) => hinzufuegen(k, c.name)) }, "Wieder einblenden"))))) : null].filter(Boolean));
}
