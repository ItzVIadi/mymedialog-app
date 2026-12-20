import { normalisiereGenres } from "../genres.js";
import { holeJson, jahrAus } from "./gemeinsam.js";

// Spiele ueber RAWG (braucht einen kostenlosen Schluessel in config.local.js als RAWG_KEY). Liefert Cover, Jahr und Genres.
// Nutzungsbedingungen von RAWG: Quelle sichtbar nennen (Link auf rawg.io), kostenlos nur fuer nicht-kommerzielle Nutzung.
export async function suche(text, { fetch: f = fetch, key, signal } = {}) {
  if (!key) return [];
  const url = "https://api.rawg.io/api/games?page_size=10&search=" + encodeURIComponent(text) + "&key=" + encodeURIComponent(key);
  const j = await holeJson(f, url, { signal });
  return (Array.isArray(j && j.results) ? j.results : []).filter((x) => x && Number.isInteger(x.id) && typeof x.name === "string").map((x) => ({
    quelle: "rawg", quelleId: String(x.id), titel: x.name, titelAlt: [], jahr: jahrAus(x.released), art: "spiel",
    bild: typeof x.background_image === "string" && x.background_image.startsWith("https://") ? x.background_image : null,
    genres: normalisiereGenres((x.genres || []).map((g) => g && g.name)), sprachen: [],
  }));
}
