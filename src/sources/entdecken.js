// Stoebern ohne Suchbegriff: beliebteste oder bestbewertete Titel je Art, seitenweise.
import { holeJson } from "./gemeinsam.js";
import { ausMedium } from "./anilist.js";
import { ausErgebnis } from "./tmdb.js";

export const ENTDECKBAR = ["anime", "serie", "film", "manga"];

export async function entdecke(art, { fetch: f = globalThis.fetch, tmdbKey = "", ordnung = "beliebt", seite = 1 } = {}) {
  if (art === "anime" || art === "manga") {
    const query = "query($p:Int,$t:MediaType,$s:[MediaSort]){Page(page:$p,perPage:30){pageInfo{hasNextPage} media(type:$t,sort:$s,isAdult:false){id title{romaji english native} seasonYear format countryOfOrigin coverImage{large medium} genres}}}";
    const j = await holeJson(f, "https://graphql.anilist.co", { method: "POST", headers: { "Content-Type": "application/json", Accept: "application/json" }, body: JSON.stringify({ query, variables: { p: seite, t: art.toUpperCase(), s: [ordnung === "beste" ? "SCORE_DESC" : "POPULARITY_DESC"] } }) });
    const p = (j && j.data && j.data.Page) || {};
    return { treffer: (p.media || []).map(ausMedium).filter((t) => t.art === art), mehr: !!(p.pageInfo && p.pageInfo.hasNextPage) };
  }
  if ((art === "serie" || art === "film") && tmdbKey) {
    const typ = art === "film" ? "movie" : "tv";
    const j = await holeJson(f, "https://api.themoviedb.org/3/" + typ + "/" + (ordnung === "beste" ? "top_rated" : "popular") + "?language=de-DE&page=" + seite + "&api_key=" + encodeURIComponent(tmdbKey), {});
    return { treffer: ((j && j.results) || []).map((x) => ausErgebnis({ ...x, media_type: typ })), mehr: seite < Math.min(500, (j && j.total_pages) || 1) };
  }
  return { treffer: [], mehr: false };
}
