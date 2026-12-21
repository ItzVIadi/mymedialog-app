import { normalisiereGenres } from "../genres.js";
import { sprache, holeJson, jahrAus } from "./gemeinsam.js";

const GENRES = { 28: "Action", 12: "Abenteuer", 16: "Animation", 35: "Komödie", 80: "Krimi", 99: "Dokumentarfilm", 18: "Drama", 10751: "Familie", 14: "Fantasy", 36: "Historie", 27: "Horror", 10402: "Musik", 9648: "Mystery", 10749: "Liebesfilm", 878: "Science Fiction", 10770: "TV-Film", 53: "Thriller", 10752: "Kriegsfilm", 37: "Western", 10759: "Action & Abenteuer", 10762: "Kinder", 10763: "Nachrichten", 10764: "Reality", 10765: "Sci-Fi & Fantasy", 10766: "Soap", 10767: "Talk", 10768: "Krieg & Politik" };

export async function suche(text, { fetch: f = fetch, key, signal } = {}) {
  if (!key) return [];
  const url = "https://api.themoviedb.org/3/search/multi?language=de-DE&include_adult=false&query=" + encodeURIComponent(text) + "&api_key=" + encodeURIComponent(key);
  const j = await holeJson(f, url + "&page=1", { signal });
  let ergebnisse = (j && j.results) || [];
  if (j && j.total_pages > 1) {
    try { ergebnisse = ergebnisse.concat((await holeJson(f, url + "&page=2", { signal })).results || []); } catch (_) { /* Seite 1 reicht dann */ }
  }
  return ergebnisse.filter((x) => x.media_type === "movie" || x.media_type === "tv").map(ausErgebnis);
}

export function ausErgebnis(x) {
    const film = x.media_type === "movie";
    const titel = film ? x.title : x.name;
    const orig = film ? x.original_title : x.original_name;
    return {
      quelle: "tmdb", quelleId: (film ? "movie-" : "tv-") + x.id, titel, titelAlt: orig && orig !== titel ? [orig] : [], jahr: jahrAus(film ? x.release_date : x.first_air_date), art: film ? "film" : "serie",
      bild: x.poster_path ? "https://image.tmdb.org/t/p/w342" + x.poster_path : null, genres: normalisiereGenres((x.genre_ids || []).map((id) => GENRES[id]).filter(Boolean)), sprachen: sprache(x.original_language),
    };
}
