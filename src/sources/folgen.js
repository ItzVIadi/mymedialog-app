import { holeJson } from "./gemeinsam.js";

// Staffeln und Folgen zu einer Serie (TVmaze, TMDB) oder einem Anime (AniList: je Titel eine Staffel) laden.
// Ergebnis: [{ nr, name, folgen: [{ nr, name }], film? }]. film = AniList sagt, es ist ein Film, also keine Folgen.
export function kannFolgenLaden(t, tmdbKey) {
  if (t.quelle === "tvmaze") return /^\d+(-s\d+)?$/.test(String(t.quelleId));
  if (t.quelle === "tmdb") return !!tmdbKey && /^tv-\d+(-s\d+)?$/.test(String(t.quelleId));
  return t.quelle === "anilist" && t.art === "anime" && /^\d+$/.test(String(t.quelleId));
}

// Ist der Titel selbst eine einzelne Staffel (Teil eines Serien-Ordners)? Dann deren Nummer.
export function staffelNr(t) {
  const m = (t.quelle === "tmdb" || t.quelle === "tvmaze") && /-s(\d+)$/.exec(String(t.quelleId));
  return m ? Number(m[1]) : null;
}

const KOPF = (nr) => ({ nr, name: "Staffel " + nr, folgen: [] });

async function vonTvmaze(id, f) {
  const liste = await holeJson(f, "https://api.tvmaze.com/shows/" + id + "/episodes");
  const staffeln = new Map();
  for (const e of Array.isArray(liste) ? liste : []) {
    if (!Number.isInteger(e.season) || !Number.isInteger(e.number)) continue;
    if (!staffeln.has(e.season)) staffeln.set(e.season, KOPF(e.season));
    staffeln.get(e.season).folgen.push({ nr: e.number, name: String(e.name || "") });
  }
  return [...staffeln.values()].sort((a, b) => a.nr - b.nr);
}

async function vonTmdb(id, key, f) {
  const basis = "https://api.themoviedb.org/3/tv/" + id + "?language=de-DE&api_key=" + encodeURIComponent(key);
  const serie = await holeJson(f, basis);
  const nummern = ((serie && serie.seasons) || []).map((s) => s.season_number).filter((n) => Number.isInteger(n) && n > 0);
  const staffeln = [];
  for (let i = 0; i < nummern.length; i += 20) {
    const teil = nummern.slice(i, i + 20);
    const j = await holeJson(f, basis + "&append_to_response=" + encodeURIComponent(teil.map((n) => "season/" + n).join(",")));
    for (const n of teil) {
      const s = KOPF(n);
      const roh = ((serie.seasons || []).find((x) => x.season_number === n) || {}).name;
      if (roh) s.name = roh;
      for (const e of ((j["season/" + n] || {}).episodes) || []) if (Number.isInteger(e.episode_number)) s.folgen.push({ nr: e.episode_number, name: String(e.name || "") });
      staffeln.push(s);
    }
  }
  return staffeln;
}

// Laufende Anime: nur die schon erschienenen Folgen. Titel kennt AniList nur teilweise und nur auf Englisch ("Episode 3 - Name").
async function vonAnilist(id, f) {
  const query = "query($id:Int){Media(id:$id){format episodes nextAiringEpisode{episode} streamingEpisodes{title}}}";
  const j = await holeJson(f, "https://graphql.anilist.co", { method: "POST", headers: { "Content-Type": "application/json", Accept: "application/json" }, body: JSON.stringify({ query, variables: { id: Number(id) } }) });
  const m = (j && j.data && j.data.Media) || {}, naechste = m.nextAiringEpisode && m.nextAiringEpisode.episode, namen = new Map();
  for (const e of Array.isArray(m.streamingEpisodes) ? m.streamingEpisodes : []) { const x = /^Episode (\d+)\s*[-–:]\s*(.+)$/.exec(String((e && e.title) || "")); if (x) namen.set(Number(x[1]), x[2].trim().slice(0, 200)); }
  const zahl = Number.isInteger(naechste) ? naechste - 1 : Number.isInteger(m.episodes) ? m.episodes : 0;
  return [{ ...KOPF(1), ...(m.format === "MOVIE" ? { film: true } : {}), folgen: Array.from({ length: Math.max(0, Math.min(zahl, 5000)) }, (_, i) => ({ nr: i + 1, name: namen.get(i + 1) || "" })) }];
}

export async function ladeFolgen(t, { fetch: f = fetch, tmdbKey } = {}) {
  if (!kannFolgenLaden(t, tmdbKey)) return null;
  if (t.quelle === "anilist") return vonAnilist(t.quelleId, f);
  const nr = staffelNr(t), id = String(t.quelleId).replace(/-s\d+$/, "");
  const alle = await (t.quelle === "tvmaze" ? vonTvmaze(id, f) : vonTmdb(id.slice(3), tmdbKey, f));
  return nr === null ? alle : alle.filter((s) => s.nr === nr);
}
