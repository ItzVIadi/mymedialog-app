import { normalisiereGenres } from "../genres.js";
import { spracheAusEnglisch, holeJson, jahrAus } from "./gemeinsam.js";

export async function suche(text, { fetch: f = fetch, signal } = {}) {
  const j = await holeJson(f, "https://api.tvmaze.com/search/shows?q=" + encodeURIComponent(text), { signal });
  return (Array.isArray(j) ? j : []).map((x) => x.show).filter(Boolean).map((s) => ({
    quelle: "tvmaze", quelleId: String(s.id), titel: s.name, titelAlt: [], jahr: jahrAus(s.premiered), art: "serie",
    bild: (s.image && (s.image.medium || s.image.original)) || null, genres: normalisiereGenres(s.genres), sprachen: spracheAusEnglisch(s.language),
  }));
}
