import { holeJson } from "./gemeinsam.js";

// Computerspiele ueber Wikidata (kostenlos, ohne Schluessel). Wikidata kennt auch Personen, Orte, Filme und Spielereihen;
// deshalb zaehlt nur, was laut Beschreibung ein einzelnes Spiel ist ("Computerspiel aus dem Jahr 2017", "video game" ...).
const IST_SPIEL = /(computer|video)spiel|video ?game|spiel aus dem jahr/i;
const KEIN_SPIEL = /serie|reihe|series|franchise|film|erweiterung|expansion|dlc|mod\b|format|fernseh|tv|buch|book|brett|karten|figur|character|ort |level|glücksspiel|sport/i;

export async function suche(text, { fetch: f = fetch, signal } = {}) {
  const url = "https://www.wikidata.org/w/api.php?action=wbsearchentities&format=json&origin=*&language=de&uselang=de&limit=20&type=item&search=" + encodeURIComponent(text);
  const j = await holeJson(f, url, { signal });
  return (Array.isArray(j && j.search) ? j.search : []).filter((x) => x && /^Q\d+$/.test(x.id || "") && typeof x.label === "string"
    && IST_SPIEL.test(x.description || "") && !KEIN_SPIEL.test(x.description || "")).map((x) => {
    const m = /\b(19|20)\d{2}\b/.exec(x.description);
    return { quelle: "wikidata", quelleId: x.id, titel: x.label, titelAlt: [], jahr: m ? Number(m[0]) : null, art: "spiel", bild: null, genres: [], sprachen: [] };
  });
}
