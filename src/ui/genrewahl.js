// Genres zum Durchschauen und Antippen: fertige Liste, Suche, eigene Eingabe.
import { wahlListe } from "./wahlliste.js";
import { gruppenFuer, ALLE_GENRES } from "../genreliste.js";
import { normalisiereGenres } from "../genres.js";
import { passtZuSuche } from "../suchtext.js";

// hat(): alle Genres des Titels, fest(): die aus der Quelle (nicht abwaehlbar), benutzt: Namen aus der eigenen Bibliothek, umschalten(name, an): speichert.
export function genreWahl({ art, hat, fest, benutzt = [], umschalten }) {
  const eintraege = (l) => l.map((g) => ({ id: g, name: g })), bekannt = new Set(ALLE_GENRES.map((g) => g.toLowerCase()));
  const eigene = () => [...new Set(benutzt.concat(hat()))].filter((g) => !bekannt.has(g.toLowerCase()));
  return wahlListe({ was: "Genre", hat, fest, festText: "Kommt vom Titel selbst", umschalten: (e, an) => umschalten(e.name, an),
    gruppen: () => { const { oben, rest } = gruppenFuer(art), g = (x) => ({ name: x.name, eintraege: eintraege(x.genres) }); return { oben: [{ name: "Deine eigenen", eintraege: eintraege(eigene()) }, ...oben.map(g)], rest: rest.map(g) }; },
    suche: (q) => {
      const treffer = [...new Set(ALLE_GENRES.concat(eigene()))].filter((g) => passtZuSuche(g, q)), neu = normalisiereGenres([q])[0] || q;
      return { treffer: eintraege(treffer), neu: treffer.some((g) => g.toLowerCase() === neu.toLowerCase()) ? null : neu };
    } });
}
