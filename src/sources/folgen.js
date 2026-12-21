import { holeJson } from "./gemeinsam.js";

// Staffeln und Folgentitel zu einer Serie laden (nur Serien von TVmaze und TMDB). Ergebnis: [{ nr, name, folgen: [{ nr, name }] }].
export function kannFolgenLaden(t, tmdbKey) {
  if (t.quelle === "tvmaze") return /^\d+(-s\d+)?$/.test(String(t.quelleId));
  if (t.quelle === "tmdb") return !!tmdbKey && /^tv-\d+(-s\d+)?$/.test(String(t.quelleId));
  return false;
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

export async function ladeFolgen(t, { fetch: f = fetch, tmdbKey } = {}) {
  if (!kannFolgenLaden(t, tmdbKey)) return null;
  const nr = staffelNr(t), id = String(t.quelleId).replace(/-s\d+$/, "");
  const alle = await (t.quelle === "tvmaze" ? vonTvmaze(id, f) : vonTmdb(id.slice(3), tmdbKey, f));
  return nr === null ? alle : alle.filter((s) => s.nr === nr);
}
