// Genres zum Durchschauen und Antippen: fertige Liste, Suche, eigene Eingabe.
import { wahlListe } from "./wahlliste.js";
import { gruppenFuer, ALLE_GENRES } from "../genreliste.js";
import { normalisiereGenres, alleGenres } from "../genres.js";
import { OFT } from "../categories.js";
import { passtZuSuche } from "../suchtext.js";

// hat(): alle Genres des Titels, fest(): die aus der Quelle (nicht abwaehlbar), titel: die eigene Bibliothek (fuer "Meistbenutzt" und eigene Genres), umschalten(name, an): speichert.
export function genreWahl({ art, hat, fest, titel = {}, umschalten }) {
  const benutzt = alleGenres(Object.values(titel)).map((g) => g.name), oft = benutzt.slice(0, OFT); // einmal beim Oeffnen, damit beim Antippen nichts springt
  const eintraege = (l) => l.map((g) => ({ id: g, name: g })), bekannt = new Set(ALLE_GENRES.map((g) => g.toLowerCase()));
  const eigene = () => [...new Set(benutzt.concat(hat()))].filter((g) => !bekannt.has(g.toLowerCase()));
  return wahlListe({ was: "Genre", hat, fest, festText: "Kommt vom Titel selbst", umschalten: (e, an) => umschalten(e.name, an),
    gruppen: () => {
      const { oben, rest } = gruppenFuer(art), gezeigt = new Set();
      const g = (name, liste) => ({ name, eintraege: eintraege(liste.filter((x) => !gezeigt.has(x.toLowerCase()) && gezeigt.add(x.toLowerCase()))) });
      const vorn = [g("Meistbenutzt", oft), g("Deine eigenen", eigene()), ...oben.map((x) => g(x.name, x.genres))];
      return { oben: vorn, rest: rest.map((x) => g(x.name, x.genres)).filter((x) => x.eintraege.length) };
    },
    suche: (q) => {
      const treffer = [...new Set(ALLE_GENRES.concat(eigene()))].filter((g) => passtZuSuche(g, q)), neu = normalisiereGenres([q])[0] || q;
      return { treffer: eintraege(treffer), neu: treffer.some((g) => g.toLowerCase() === neu.toLowerCase()) ? null : neu };
    } });
}
