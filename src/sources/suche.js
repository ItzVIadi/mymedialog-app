import { suche as anilist } from "./anilist.js";
import { suche as tvmaze } from "./tvmaze.js";
import { suche as tmdb } from "./tmdb.js";
import { suche as openlibrary } from "./openlibrary.js";
import { suche as spiele } from "./spiele.js";
import { suche as rawg } from "./rawg.js";

const QUELLEN = [
  { name: "AniList", lauf: (t, o) => anilist(t, o) },
  { name: "TVmaze", lauf: (t, o) => tvmaze(t, o) },
  { name: "TMDB", lauf: (t, o, k) => tmdb(t, Object.assign({ key: k.tmdb }, o)) },
  { name: "RAWG", lauf: (t, o, k) => rawg(t, Object.assign({ key: k.rawg }, o)) },
  { name: "Open Library", lauf: (t, o) => openlibrary(t, o) },
  // Ohne RAWG-Schluessel liefert Wikidata die Spiele (ohne Bild); mit Schluessel uebernimmt RAWG.
  { name: "Wikidata", lauf: (t, o, k) => (k.rawg ? Promise.resolve([]) : spiele(t, o)) },
];

function relevanz(titel, q) {
  const t = String(titel || "").toLowerCase();
  if (t === q) return 0;
  if (t.startsWith(q)) return 1;
  if (t.includes(q)) return 2;
  return 3;
}

const PRIO = { anilist: 0, tmdb: 1, tvmaze: 2, openlibrary: 3, rawg: 3, wikidata: 4 };
const norm = (s) => String(s || "").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "");

// Gleicher Titel und gleiches Jahr aus mehreren Quellen: nur der von der wichtigsten Quelle bleibt.
// Anime gelten gegenueber Serien als gleich (AniList-Anime steht oft auch bei TVmaze/TMDB als Serie).
export function dedupe(liste) {
  const sortiert = liste.slice().sort((a, b) => (PRIO[a.quelle] ?? 9) - (PRIO[b.quelle] ?? 9));
  const gesehen = new Set();
  const behalten = new Set();
  for (const t of sortiert) {
    const art = ["film", "manga", "buch", "spiel"].includes(t.art) ? t.art : "reihe";
    const namen = [t.titel].concat(t.titelAlt || []).map(norm).filter(Boolean);
    const schluessel = namen.map((n) => art + "|" + n + "|" + (t.jahr || ""));
    if (schluessel.some((k) => gesehen.has(k))) continue;
    schluessel.forEach((k) => gesehen.add(k));
    behalten.add(t);
  }
  return liste.filter((t) => behalten.has(t));
}

// Zu wenige Treffer? Dann mit vereinfachtem Begriff nachsuchen (Satzzeichen, Artikel, letztes Wort weg).
export function varianten(q) {
  const glatt = q.replace(/[^\p{L}\p{N}]+/gu, " ").trim();
  const ohneArtikel = glatt.replace(/^(der|die|das|ein|eine|the|a)\s+/i, "");
  const woerter = ohneArtikel.split(" ");
  const kuerzer = woerter.length > 1 ? woerter.slice(0, -1).join(" ") : "";
  return [...new Set([ohneArtikel, kuerzer])].filter((v) => v.length > 2 && v.toLowerCase() !== q.toLowerCase()).slice(0, 2);
}

const WENIG = 5;

export async function sucheAlle(text, { fetch: f = globalThis.fetch, tmdbKey = "", rawgKey = "", zeitlimitMs = 6000 } = {}) {
  const q = typeof text === "string" ? text.trim() : "";
  if (!q) return { treffer: [], fehler: [] };
  const frage = async (quelle, begriff) => {
    const ac = new AbortController();
    const uhr = setTimeout(() => ac.abort(), zeitlimitMs);
    try {
      const liste = await Promise.race([
        quelle.lauf(begriff, { fetch: f, signal: ac.signal }, { tmdb: tmdbKey, rawg: rawgKey }),
        new Promise((_, rej) => ac.signal.addEventListener("abort", () => rej(new Error("Zeitueberschreitung")))),
      ]);
      return { liste, fehler: null };
    } catch (e) {
      return { liste: [], fehler: quelle.name + " nicht erreichbar (" + (e && e.message ? e.message : "Fehler") + ")" };
    } finally { clearTimeout(uhr); }
  };
  const ergebnisse = await Promise.all(QUELLEN.map((quelle) => frage(quelle, q)));
  for (const v of varianten(q)) {
    if (dedupe(ergebnisse.flatMap((e) => e.liste)).length >= WENIG) break;
    await Promise.all(QUELLEN.map(async (quelle, i) => {
      if (ergebnisse[i].fehler) return;
      const mehr = await frage(quelle, v);
      const da = new Set(ergebnisse[i].liste.map((t) => t.quelleId));
      ergebnisse[i].liste = ergebnisse[i].liste.concat(mehr.liste.filter((t) => !da.has(t.quelleId)));
    }));
  }
  const ql = q.toLowerCase();
  const treffer = dedupe(ergebnisse.flatMap((e) => e.liste)); const rang = new Map(); ergebnisse.forEach((e, i) => e.liste.forEach((t, n) => rang.set(t, { i, n })));
  const sortierte = treffer.map((t) => ({ t, rang: relevanz(t.titel, ql), i: rang.get(t).i, n: rang.get(t).n }))
    .sort((a, b) => a.rang - b.rang || a.i - b.i || a.n - b.n).map((x) => x.t);
  return { treffer: sortierte, fehler: ergebnisse.map((e) => e.fehler).filter(Boolean) };
}
