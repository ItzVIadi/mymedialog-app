import { holeJson } from "./gemeinsam.js";

// Titelbild zu einem Titel ohne Bild, z. B. aus einem geteilten Profil uebernommen (dort reisen Bilder nicht mit, der QR-Code wuerde zu gross).
// Gesucht wird nur ueber die genaue Kennung der Quelle, nie ueber den Namen: es kann also kein falsches Bild kommen.
const TMDB = "https://image.tmdb.org/t/p/w342", ersteAdresse = (b) => (b && [b.large, b.medium, b.original].find((x) => /^https:\/\//.test(x || ""))) || null;
const STAFFEL = /^(.+)-s(\d+)$/; // Staffel aus einem Ordner: Kennung der Serie + Nummer (src/sources/bundle.js)

const EINZELN = {
  async tmdb(id, { f, opt, tmdbKey }) {
    const st = STAFFEL.exec(id), m = /^(movie|tv)-(\d+)$/.exec(st ? st[1] : id);
    const j = await holeJson(f, "https://api.themoviedb.org/3/" + m[1] + "/" + m[2] + "?language=de-DE&api_key=" + encodeURIComponent(tmdbKey), opt);
    const s = st && (j.seasons || []).find((x) => x.season_number === Number(st[2])), pfad = (s && s.poster_path) || j.poster_path;
    return pfad ? TMDB + pfad : null;
  },
  async tvmaze(id, { f, opt }) {
    const st = STAFFEL.exec(id);
    const j = await holeJson(f, "https://api.tvmaze.com/shows/" + (st ? st[1] + "?embed=seasons" : id), opt);
    const s = st && ((j._embedded || {}).seasons || []).find((x) => x.number === Number(st[2]));
    return ersteAdresse(s && s.image && { large: s.image.medium, original: s.image.original }) || ersteAdresse(j.image && { large: j.image.medium, original: j.image.original });
  },
  async openlibrary(id, { f, opt }) {
    const c = ((await holeJson(f, "https://openlibrary.org/works/" + id + ".json", opt)).covers || []).find((n) => Number.isInteger(n) && n > 0);
    return c ? "https://covers.openlibrary.org/b/id/" + c + "-M.jpg" : null;
  },
  async rawg(id, { f, opt, rawgKey }) {
    return ersteAdresse({ large: (await holeJson(f, "https://api.rawg.io/api/games/" + id + "?key=" + encodeURIComponent(rawgKey), opt)).background_image });
  },
};
const KENNUNG = { anilist: /^\d+$/, tmdb: /^(movie-\d+|tv-\d+(-s\d+)?)$/, tvmaze: /^\d+(-s\d+)?$/, openlibrary: /^OL\d+W$/, rawg: /^\d+$/ };
// Gibt es fuer diesen Titel eine Quelle mit Bildern? (Wikidata, Nationalbibliothek und selbst angelegte Titel haben keine.)
export const bildMoeglich = (t, { tmdbKey, rawgKey } = {}) => Object.hasOwn(KENNUNG, t.quelle) && KENNUNG[t.quelle].test(String(t.quelleId)) && (t.quelle !== "tmdb" || !!tmdbKey) && (t.quelle !== "rawg" || !!rawgKey);

async function anilist(ids, { f, opt }) {
  const query = "query($ids:[Int]){Page(perPage:50){media(id_in:$ids){id coverImage{large medium}}}}";
  const j = await holeJson(f, "https://graphql.anilist.co", { ...opt, method: "POST", headers: { "Content-Type": "application/json", Accept: "application/json" }, body: JSON.stringify({ query, variables: { ids: ids.map(Number) } }) });
  if (!j.data || !j.data.Page) throw new Error("AniList antwortet nicht wie erwartet");
  return new Map(j.data.Page.media.map((m) => [String(m.id), ersteAdresse(m.coverImage)]));
}

// Liefert Map(Titel-Kennung -> Bildadresse oder null = die Quelle hat keins). Was wegen Netz oder Ueberlastung nicht klappte, fehlt darin.
export async function holeTitelbilder(titel, { fetch: f = fetch, tmdbKey, rawgKey, frist = 15000 } = {}) {
  const aus = new Map(), nachQuelle = new Map();
  for (const t of titel) if (bildMoeglich(t, { tmdbKey, rawgKey })) nachQuelle.set(t.quelle, (nachQuelle.get(t.quelle) || []).concat(t));
  const opt = () => (typeof AbortSignal.timeout === "function" ? { signal: AbortSignal.timeout(frist) } : {});
  await Promise.all([...nachQuelle].map(async ([quelle, liste]) => {
    try {
      if (quelle === "anilist") for (let i = 0; i < liste.length; i += 50) {
        const teil = liste.slice(i, i + 50), m = await anilist(teil.map((t) => t.quelleId), { f, opt: opt() });
        for (const t of teil) aus.set(t.id, m.get(String(t.quelleId)) || null);
      } else for (const t of liste) { // je Quelle nacheinander, das schont sie
        try { aus.set(t.id, await EINZELN[quelle](String(t.quelleId), { f, opt: opt(), tmdbKey, rawgKey })); }
        catch (e) { if (/HTTP 404/.test(e.message)) aus.set(t.id, null); else throw e; }
      }
    } catch (_) { /* kein Netz oder zu viele Anfragen: der Rest beim naechsten Mal */ }
  }));
  return aus;
}
