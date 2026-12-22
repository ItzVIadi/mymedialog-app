import { holeJson } from "./gemeinsam.js";

// Kurzbeschreibung und Eckdaten fuer die Vorschau, erst beim Oeffnen geladen und nie gespeichert.
// Ergebnis: { text, englisch, fakten: ["12 Folgen"], wertung: "8,5 von 10" | null, quelle, anzahl (Folgen/Kapitel, wenn bekannt) } oder null, wenn die Quelle nichts hat. Netzfehler werfen.
const ZEICHEN = { "&lt;": "<", "&gt;": ">", "&quot;": '"', "&#039;": "'", "&#39;": "'", "&apos;": "'", "&nbsp;": " ", "&mdash;": "–", "&ndash;": "–", "&hellip;": "…", "&amp;": "&" };
export function klartext(roh) {
  return String(roh || "").replace(/\r/g, "").replace(/<br\s*\/?>/gi, "\n").replace(/<\/p>/gi, "\n\n").replace(/<[^>]*>/g, "")
    .replace(/&(#0?39|[a-z]+);/g, (z) => ZEICHEN[z] ?? z).replace(/\(Source:[^)]*\)/gi, "")
    .replace(/[ \t]*\n[ \t]*/g, "\n").replace(/\n{3,}/g, "\n\n").trim();
}
const menge = (n, eins, viele) => (Number.isInteger(n) && n > 0 ? n + " " + (n === 1 ? eins : viele) : null);
const von10 = (w) => (typeof w === "number" && w > 0 ? String(Math.round(w * 10) / 10).replace(".", ",") + " von 10" : null);
const ergebnis = (quelle, text, englisch, fakten = [], wertung = null, anzahl = null) => {
  const t = klartext(text), f = fakten.filter(Boolean);
  return t || f.length || wertung ? { text: t, englisch: !!t && englisch, fakten: f, wertung, quelle, ...(Number.isInteger(anzahl) && anzahl > 0 ? { anzahl } : {}) } : null;
};

const QUELLEN = {
  async tmdb(id, { f, opt, tmdbKey }) {
    const m = /^(movie|tv)-(\d+)$/.exec(id);
    if (!m || !tmdbKey) return null;
    const j = await holeJson(f, "https://api.themoviedb.org/3/" + m[1] + "/" + m[2] + "?language=de-DE&append_to_response=translations&api_key=" + encodeURIComponent(tmdbKey), opt);
    const en = (((j.translations || {}).translations || []).find((x) => x.iso_639_1 === "en" && x.data && x.data.overview) || { data: {} }).data.overview;
    return ergebnis("TMDB", j.overview || en, !j.overview, [menge(j.number_of_seasons, "Staffel", "Staffeln"), menge(j.number_of_episodes, "Folge", "Folgen"), menge(j.runtime, "Min.", "Min.")], j.vote_count >= 10 ? von10(j.vote_average) : null, j.number_of_episodes);
  },
  async anilist(id, { f, opt }) {
    if (!/^\d+$/.test(id)) return null;
    const query = "query($id:Int){Media(id:$id){description(asHtml:false) episodes duration chapters volumes averageScore}}";
    const j = await holeJson(f, "https://graphql.anilist.co", { ...opt, method: "POST", headers: { "Content-Type": "application/json", Accept: "application/json" }, body: JSON.stringify({ query, variables: { id: Number(id) } }) });
    const m = (j.data && j.data.Media) || {};
    const dauer = menge(m.duration, "Min.", "Min.");
    return ergebnis("AniList", m.description, true, [menge(m.episodes, "Folge", "Folgen"), dauer && (m.episodes === 1 ? "" : "je ") + dauer, menge(m.volumes, "Band", "Bände"), menge(m.chapters, "Kapitel", "Kapitel")], m.averageScore ? von10(m.averageScore / 10) : null, m.episodes || m.chapters);
  },
  async tvmaze(id, { f, opt }) {
    if (!/^\d+$/.test(id)) return null;
    const j = await holeJson(f, "https://api.tvmaze.com/shows/" + id + "?embed=seasons", opt);
    const dauer = menge(j.averageRuntime, "Min.", "Min.");
    return ergebnis("TVmaze", j.summary, true, [menge(((j._embedded || {}).seasons || []).length, "Staffel", "Staffeln"), dauer && "je " + dauer], von10((j.rating || {}).average));
  },
  async openlibrary(id, { f, opt }) {
    if (!/^OL\d+W$/.test(id)) return null;
    const d = (await holeJson(f, "https://openlibrary.org/works/" + id + ".json", opt)).description;
    return ergebnis("Open Library", typeof d === "string" ? d : d && d.value, true);
  },
  async wikidata(id, { f, opt }) {
    if (!/^Q\d+$/.test(id)) return null;
    const j = await holeJson(f, "https://www.wikidata.org/w/api.php?action=wbgetentities&format=json&origin=*&props=sitelinks&sitefilter=dewiki&ids=" + id, opt);
    const seite = ((((j.entities || {})[id] || {}).sitelinks || {}).dewiki || {}).title;
    if (!seite) return null;
    const w = await holeJson(f, "https://de.wikipedia.org/w/api.php?action=query&format=json&origin=*&prop=extracts&exintro=1&explaintext=1&redirects=1&titles=" + encodeURIComponent(seite), opt);
    return ergebnis("Wikipedia", (Object.values((w.query || {}).pages || {})[0] || {}).extract, false);
  },
  async rawg(id, { f, opt, rawgKey }) {
    if (!/^\d+$/.test(id) || !rawgKey) return null;
    const j = await holeJson(f, "https://api.rawg.io/api/games/" + id + "?key=" + encodeURIComponent(rawgKey), opt);
    return ergebnis("RAWG", j.description_raw || j.description, true, [], j.ratings_count >= 10 ? von10(j.rating * 2) : null);
  },
};

export async function holeBeschreibung(t, { fetch: f = fetch, signal, tmdbKey, rawgKey } = {}) {
  if (!Object.hasOwn(QUELLEN, t.quelle)) return null;
  return QUELLEN[t.quelle](String(t.quelleId), { f, opt: { signal }, tmdbKey, rawgKey });
}
