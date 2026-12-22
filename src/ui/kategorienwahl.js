// Kategorien (was benotet wird) zum Durchschauen und Antippen, aufgebaut wie die Genre-Auswahl.
import { wahlListe } from "./wahlliste.js";
import { angebot, sucheKategorien, hinzufuegen } from "../categories.js";

// hat()/fest(): Kennungen, umschalten(id, an): waehlt aus oder ab. Eine eigene Eingabe kommt sofort in die Bibliothek (wie auf der Kategorien-Seite).
export function kategorienWahl({ ctx, art, hat, fest, umschalten }) {
  const z = ctx.bib.zustand;
  return wahlListe({ was: "Kategorie", klasse: "kategorie-wahl", hat, fest, festText: "Schon in dieser Bewertung gewählt",
    gruppen: () => angebot(z.kategorien, art),
    suche: (q) => { const s = sucheKategorien(z.kategorien, q); return { ...s, hinweis: s.genre ? "„" + s.genre + "“ ist ein Genre und bekommt keine Note. Genres wählst du auf der Titelseite unter „Genres“." : null }; },
    umschalten: async (e, an) => {
      let id = e.id;
      if (!id) {
        z.kategorien = hinzufuegen(z.kategorien, e.name);
        id = z.kategorien.find((c) => c.name.toLowerCase() === e.name.trim().toLowerCase()).id;
        await ctx.speichern();
      }
      await umschalten(id, an);
    } });
}
