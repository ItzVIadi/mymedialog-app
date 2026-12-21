// Was gehoert zu einem Titel? Anime/Manga: Verbindungen bei AniList (Fortsetzung, Vorgeschichte, Ableger).
// Filme: die Filmreihe bei TMDB. Staffeln von Serien stecken schon im Titel selbst. Ergebnis {id, name, teile} oder null.
import { holeJson, sprache, jahrAus } from "./gemeinsam.js";
import { normalisiereGenres } from "../genres.js";

const VERBUNDEN = new Set(["SEQUEL", "PREQUEL", "SIDE_STORY", "SPIN_OFF", "PARENT"]);
const HOECHSTENS = 60;
const FRAGE = "query($ids:[Int]){Page(perPage:50){media(id_in:$ids){id type format status seasonYear startDate{year} episodes title{romaji english native} coverImage{large medium} genres countryOfOrigin relations{edges{relationType node{id type}}}}}}";

async function vonAnilist(t, f) {
  const typ = t.art === "manga" ? "MANGA" : "ANIME";
  const gesehen = new Set([Number(t.quelleId)]), medien = [];
  let offen = [Number(t.quelleId)];
  while (offen.length && medien.length < HOECHSTENS) {
    const j = await holeJson(f, "https://graphql.anilist.co", { method: "POST", headers: { "Content-Type": "application/json", Accept: "application/json" }, body: JSON.stringify({ query: FRAGE, variables: { ids: offen.slice(0, 50) } }) });
    const teil = (j && j.data && j.data.Page && j.data.Page.media) || [];
    medien.push(...teil);
    offen = offen.slice(50);
    for (const m of teil) for (const e of (m.relations && m.relations.edges) || []) {
      if (!VERBUNDEN.has(e.relationType) || e.node.type !== typ || gesehen.has(e.node.id) || gesehen.size >= HOECHSTENS) continue;
      gesehen.add(e.node.id); offen.push(e.node.id);
    }
  }
  const jahr = (m) => m.seasonYear || (m.startDate && m.startDate.year) || null;
  const sortiert = medien.slice().sort((a, b) => (jahr(a) || 9999) - (jahr(b) || 9999) || a.id - b.id);
  const teile = sortiert.map((m) => {
    const haupt = m.title.english || m.title.romaji || m.title.native;
    return { quelle: "anilist", quelleId: String(m.id), art: typ === "ANIME" ? "anime" : "manga", titel: haupt, titelAlt: [...new Set([m.title.romaji, m.title.native].filter((x) => x && x !== haupt))], jahr: jahr(m), format: m.format || "", folgen: m.episodes || null, offen: m.status === "NOT_YET_RELEASED",
      bild: (m.coverImage && (m.coverImage.large || m.coverImage.medium)) || null, genres: normalisiereGenres(m.genres), sprachen: sprache({ CN: "zh", TW: "zh", KR: "ko" }[m.countryOfOrigin] || "ja") };
  });
  if (teile.length < 2) return null;
  // Name: der erste "richtige" Teil (Serie vor OVA), ohne angehaengte Staffelnummer
  const erst = teile.find((x) => x.format === "TV" || x.format === "MANGA") || teile[0];
  return { id: "anilist:" + Math.min(...medien.map((m) => m.id)), name: erst.titel.replace(/\s*(season|staffel)\s*\d+.*$/i, ""), teile };
}

async function vonTmdbFilm(id, key, f) {
  const k = "?language=de-DE&api_key=" + encodeURIComponent(key);
  const film = await holeJson(f, "https://api.themoviedb.org/3/movie/" + id + k);
  if (!film || !film.belongs_to_collection) return null;
  const rid = film.belongs_to_collection.id;
  const reihe = await holeJson(f, "https://api.themoviedb.org/3/collection/" + rid + k);
  const teile = ((reihe && reihe.parts) || []).slice().sort((a, b) => String(a.release_date || "9999").localeCompare(String(b.release_date || "9999"))).map((x) => ({
    quelle: "tmdb", quelleId: "movie-" + x.id, art: "film", titel: x.title, titelAlt: x.original_title && x.original_title !== x.title ? [x.original_title] : [], jahr: jahrAus(x.release_date), format: "MOVIE", folgen: null, offen: !x.release_date || x.release_date > new Date().toISOString().slice(0, 10),
    bild: x.poster_path ? "https://image.tmdb.org/t/p/w342" + x.poster_path : null, genres: [], sprachen: sprache(x.original_language),
  }));
  return teile.length < 2 ? null : { id: "tmdb-reihe:" + rid, name: reihe.name, teile };
}

export async function ladeBundle(t, { fetch: f = globalThis.fetch, tmdbKey = "" } = {}) {
  if (t.quelle === "anilist" && /^\d+$/.test(String(t.quelleId))) return vonAnilist(t, f);
  if (t.quelle === "tmdb" && tmdbKey && /^movie-\d+$/.test(String(t.quelleId))) return vonTmdbFilm(String(t.quelleId).slice(6), tmdbKey, f);
  return null;
}
