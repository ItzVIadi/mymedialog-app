// Kategorien (was benotet wird) zum Durchschauen und Antippen, aufgebaut wie die Genre-Auswahl. Eigene lassen sich hier umbenennen und entfernen.
import { h, beiEnter } from "./dom.js";
import { wahlListe } from "./wahlliste.js";
import { angebot, sucheKategorien, hinzufuegen, haeufigkeit, eigeneKategorien, umbenennen, entfernen } from "../categories.js";

// hat()/fest(): Kennungen, umschalten(id, an): waehlt aus oder ab. Eine eigene Eingabe kommt sofort in die Bibliothek.
// beiNamen(): nach dem Umbenennen oder Entfernen (die Regler zeigen den Namen).
export function kategorienWahl({ ctx, art, hat, fest, umschalten, beiNamen = () => {} }) {
  const { bib } = ctx, zahl = haeufigkeit(bib.zustand.titel); // einmal beim Oeffnen, damit beim Antippen nichts springt
  const liste = wahlListe({ was: "Kategorie", klasse: "kategorie-wahl", hat, fest, festText: "Schon in dieser Bewertung gewählt",
    gruppen: () => angebot(bib.zustand.kategorien, art, zahl),
    suche: (q) => { const s = sucheKategorien(bib.zustand.kategorien, q); return { ...s, hinweis: s.genre ? "„" + s.genre + "“ ist ein Genre. Du wählst es oben unter „Genres“ und benotest es im Bereich „Genres“ deiner Bewertung." : null }; },
    umschalten: async (e, an) => {
      let id = e.id;
      if (!id) {
        bib.zustand.kategorien = hinzufuegen(bib.zustand.kategorien, e.name);
        id = bib.zustand.kategorien.find((c) => c.name.toLowerCase() === e.name.trim().toLowerCase()).id;
        ctx.verlauf.halteFest(true); // gehoert zum Antippen, kein zweiter Schritt
        await ctx.speichern();
      }
      await umschalten(id, an);
      zeichneEigene();
    } });
  const eigenePlatz = h("div", { class: "eigene-kategorien" });
  let offen = false;
  function zeichneEigene() {
    const eigene = eigeneKategorien(bib.zustand.kategorien);
    eigenePlatz.replaceChildren(...(eigene.length ? [h("details", { open: offen, ontoggle: (e) => { offen = e.target.open; } }, h("summary", null, "Eigene Kategorien ändern"), eigene.map((c) => {
      const feld = h("input", { type: "text", value: c.name, maxlength: 30, "aria-label": "Name der Kategorie " + c.name }), fehler = h("p", { class: "hinweis fehler", role: "alert" });
      const aendere = async (fn) => { try { bib.zustand.kategorien = fn(bib.zustand.kategorien); await ctx.speichern(); } catch (x) { fehler.textContent = x.message; return; } liste.zeichne(); zeichneEigene(); beiNamen(); };
      const benenne = () => aendere((k) => umbenennen(k, c.id, feld.value));
      for (const art of ["input", "change"]) feld.addEventListener(art, (e) => e.stopPropagation()); // gehoert nicht zur Bewertung
      beiEnter(feld, benenne);
      return h("div", { class: "eigene-zeile" }, feld, h("button", { type: "button", class: "sekundaer", onclick: benenne }, "Umbenennen"),
        h("button", { type: "button", class: "link gefahr", "aria-label": "Kategorie " + c.name + " aus der Liste entfernen", onclick: () => aendere((k) => entfernen(k, c.id)) }, "Entfernen"), fehler);
    }), h("p", { class: "hinweis" }, "Noten, die du damit schon gegeben hast, bleiben."))] : []));
  }
  zeichneEigene();
  const el = h("div", null, liste, eigenePlatz);
  el.zeichne = () => { liste.zeichne(); zeichneEigene(); };
  return el;
}
