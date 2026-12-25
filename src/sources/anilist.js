import { normalisiereGenres } from "../genres.js";
import { sprache, holeJson } from "./gemeinsam.js";

const ANIME = new Set(["TV", "TV_SHORT", "MOVIE", "SPECIAL", "OVA", "ONA"]);
const MANGA = new Set(["MANGA", "ONE_SHOT", "NOVEL"]);
const LAND = { JP: "ja", CN: "zh", TW: "zh", KR: "ko" };
const FRAGE = "query($s:String){Page(perPage:25){media(search:$s,isAdult:false){id title{romaji english native} seasonYear startDate{year} format countryOfOrigin coverImage{large medium} genres}}}";

export async function suche(text, { fetch: f = fetch, signal } = {}) {
  const j = await holeJson(f, "https://graphql.anilist.co", { method: "POST", headers: { "Content-Type": "application/json", Accept: "application/json" }, body: JSON.stringify({ query: FRAGE, variables: { s: text } }), signal });
  const media = (j && j.data && j.data.Page && j.data.Page.media) || [];
  return media.filter((m) => ANIME.has(m.format) || MANGA.has(m.format)).map(ausMedium);
}

export function ausMedium(m) {
    const haupt = m.title.english || m.title.romaji || m.title.native;
    const alt = [m.title.romaji, m.title.native, m.title.english].filter((x) => x && x !== haupt);
    return {
      quelle: "anilist", quelleId: String(m.id), titel: haupt, titelAlt: Array.from(new Set(alt)), jahr: m.seasonYear || (m.startDate && m.startDate.year) || null, art: ANIME.has(m.format) ? "anime" : "manga", format: m.format || "",
      bild: (m.coverImage && (m.coverImage.large || m.coverImage.medium)) || null, genres: normalisiereGenres(m.genres), sprachen: sprache(LAND[m.countryOfOrigin] || "ja"),
    };
}
