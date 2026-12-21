import { suche as anilist } from "./anilist.js";
import { suche as tvmaze } from "./tvmaze.js";
import { suche as tmdb } from "./tmdb.js";
import { suche as openlibrary } from "./openlibrary.js";
import { suche as spiele } from "./spiele.js";
import { suche as rawg } from "./rawg.js";
import { suche as dnb } from "./dnb.js";
import { passung, rettungsBegriffe, rettungsWert } from "../suchwert.js";

const QUELLEN = [
  { name: "AniList", lauf: (t, o) => anilist(t, o) },
  { name: "TVmaze", lauf: (t, o) => tvmaze(t, o) },
  { name: "TMDB", lauf: (t, o, k) => tmdb(t, Object.assign({ key: k.tmdb }, o)) },
  { name: "RAWG", lauf: (t, o, k) => rawg(t, Object.assign({ key: k.rawg }, o)) },
  { name: "Open Library", lauf: (t, o) => openlibrary(t, o), geduld: 1.7 }, // antwortet oft langsam
  { name: "Deutsche Nationalbibliothek", lauf: (t, o) => dnb(t, o) },
  // Ohne RAWG-Schluessel liefert Wikidata die Spiele (ohne Bild); mit Schluessel uebernimmt RAWG.
  { name: "Wikidata", lauf: (t, o, k) => (k.rawg ? Promise.resolve([]) : spiele(t, o)) },
];

const PRIO = { anilist: 0, tmdb: 1, tvmaze: 2, openlibrary: 3, rawg: 3, wikidata: 4, dnb: 5 };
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
    // Buecher haben je Ausgabe ein anderes Jahr: dort zaehlt der Titel allein.
    const schluessel = namen.map((n) => art + "|" + n + "|" + (art === "buch" ? "" : t.jahr || ""));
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
    const uhr = setTimeout(() => ac.abort(), zeitlimitMs * (quelle.geduld || 1));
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
  // Nichts Passendes dabei (falsch geschrieben, halb erinnert)? Mit den wichtigsten Woertern nachsuchen und nur Aehnliches behalten.
  const namen = (t) => [t.titel].concat(t.titelAlt || []);
  const wert = new Map();
  const bewerte = (t, begriffe) => { const w = Math.max(...begriffe.map((b) => passung(b, namen(t)))); wert.set(t, w); return w; };
  const gut = ergebnisse.flatMap((e) => e.liste).map((t) => bewerte(t, [q, ...varianten(q)])).some((w) => w >= 0.75);
  if (!gut) {
    const begriffe = rettungsBegriffe(q);
    for (const b of begriffe) {
      await Promise.all(QUELLEN.map(async (quelle, i) => {
        if (ergebnisse[i].fehler || quelle.name === "Wikidata") return;
        const da = new Set(ergebnisse[i].liste.map((t) => t.quelleId));
        const mehr = (await frage(quelle, b)).liste.filter((t) => !da.has(t.quelleId) && passung(b, namen(t)) >= 0.6);
        ergebnisse[i].liste = ergebnisse[i].liste.concat(mehr);
      }));
    }
    for (const t of ergebnisse.flatMap((e) => e.liste)) wert.set(t, rettungsWert(namen(t), q, begriffe));
  }
  // AniList kennt keine deutschen Titel: Findet TMDB den Anime unter dem deutschen Namen, mit dem Originaltitel nachfragen.
  const de = ergebnisse.flatMap((e) => e.liste).find((t) => t.quelle === "tmdb" && t.titelAlt[0] && t.sprachen.includes("Japanisch") && t.genres.some((g) => /anim/i.test(g)) && wert.get(t) >= 0.85);
  const ai = QUELLEN.findIndex((x) => x.name === "AniList");
  if (de && !ergebnisse[ai].fehler) {
    const original = de.titelAlt[0];
    const passt = (await frage(QUELLEN[ai], original)).liste.filter((t) => passung(original, namen(t)) >= 0.8);
    for (const t of passt) {
      let ziel = ergebnisse[ai].liste.find((x) => x.quelleId === t.quelleId);
      if (!ziel) { ziel = t; ergebnisse[ai].liste.push(t); }
      if (!namen(ziel).includes(de.titel)) ziel.titelAlt = ziel.titelAlt.concat([de.titel]);
      bewerte(ziel, [q]);
    }
  }
  const treffer = dedupe(ergebnisse.flatMap((e) => e.liste)); const rang = new Map(); ergebnisse.forEach((e, i) => e.liste.forEach((t, n) => rang.set(t, { i, n })));
  // Erst nach Aehnlichkeit (in Stufen), dann nach der Reihenfolge, die die Quelle selbst fuer richtig haelt.
  const stufe = (t) => { const w = wert.get(t) || 0; return w >= 0.99 ? 0 : w >= 0.85 ? 1 : w >= 0.7 ? 2 : w >= 0.6 ? 3 : 4; };
  const sortierte = treffer.map((t) => ({ t, s: stufe(t), ...rang.get(t) }))
    .sort((a, b) => a.s - b.s || a.n - b.n || a.i - b.i).map((x) => x.t);
  return { treffer: sortierte, fehler: ergebnisse.map((e) => e.fehler).filter(Boolean) };
}
