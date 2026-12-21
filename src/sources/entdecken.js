// Stoebern ohne Suchbegriff: beliebteste oder bestbewertete Titel je Art, seitenweise.
import { holeJson } from "./gemeinsam.js";
import { ausMedium } from "./anilist.js";
import { ausErgebnis } from "./tmdb.js";

export const ENTDECKBAR = ["anime", "serie", "film", "manga"];

// Nur Titel mit genug Stimmen; bei Serien ohne News, Reality, Soaps und Talkshows.
const filter = (typ, ordnung) => (ordnung === "beste" ? "sort_by=vote_average.desc&vote_count.gte=" + (typ === "movie" ? 1000 : 300) : "sort_by=popularity.desc&vote_count.gte=" + (typ === "movie" ? 200 : 150)) + (typ === "tv" ? "&without_genres=10763,10764,10766,10767" : "");

export async function entdecke(art, { fetch: f = globalThis.fetch, tmdbKey = "", ordnung = "beliebt", seite = 1 } = {}) {
  if (art === "anime" || art === "manga") {
    const query = "query($p:Int,$t:MediaType,$s:[MediaSort]){Page(page:$p,perPage:30){pageInfo{hasNextPage} media(type:$t,sort:$s,isAdult:false){id title{romaji english native} seasonYear format countryOfOrigin coverImage{large medium} genres}}}";
    const j = await holeJson(f, "https://graphql.anilist.co", { method: "POST", headers: { "Content-Type": "application/json", Accept: "application/json" }, body: JSON.stringify({ query, variables: { p: seite, t: art.toUpperCase(), s: [ordnung === "beste" ? "SCORE_DESC" : "POPULARITY_DESC"] } }) });
    const p = (j && j.data && j.data.Page) || {};
    return { treffer: (p.media || []).map(ausMedium).filter((t) => t.art === art), mehr: !!(p.pageInfo && p.pageInfo.hasNextPage) };
  }
  if ((art === "serie" || art === "film") && tmdbKey) {
    const typ = art === "film" ? "movie" : "tv";
    const j = await holeJson(f, "https://api.themoviedb.org/3/discover/" + typ + "?language=de-DE&include_adult=false&" + filter(typ, ordnung) + "&page=" + seite + "&api_key=" + encodeURIComponent(tmdbKey), {});
    return { treffer: ((j && j.results) || []).map((x) => ausErgebnis({ ...x, media_type: typ })), mehr: seite < Math.min(500, (j && j.total_pages) || 1) };
  }
  return { treffer: [], mehr: false };
}
