import { suche as anilist } from "./anilist.js";
import { suche as tvmaze } from "./tvmaze.js";
import { suche as tmdb } from "./tmdb.js";
import { suche as openlibrary } from "./openlibrary.js";
import { suche as spiele } from "./spiele.js";
import { suche as rawg } from "./rawg.js";
import { suche as dnb } from "./dnb.js";
import { vorschlag } from "./rechtschreibung.js";
import { netzText } from "./gemeinsam.js";
import { passung, rettungsBegriffe, rettungsWert, korrekturSinnvoll } from "../suchwert.js";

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
// Anime-Filme stehen bei AniList als Anime und bei TMDB als Film: Nur echte Zeichentrickfilme mit gemeinsamem Namen und
// hoechstens einem Jahr Abstand (Kinostart je Land) gelten als derselbe. Realfilme und Anime-Serien bleiben eigene Treffer.
const namenVon = (t) => [t.titel].concat(t.titelAlt || []).map(norm).filter(Boolean);
// Der Originaltitel traegt mal den Zusatz "Kinofilm" (劇場版, 映画), mal nicht.
const filmNamen = (t) => namenVon(t).map((n) => n.replace(/^(劇場版|映画)/, "")).filter(Boolean);
const EINZELN = new Set(["MOVIE", "SPECIAL", "OVA"]);
function animeZuFilm(f, liste) {
  if (f.quelle !== "tmdb" || f.art !== "film" || !f.jahr || !(f.genres || []).some((g) => /anim/i.test(g))) return null;
  const n = new Set(filmNamen(f)), id = "tmdb:" + f.quelleId;
  return liste.filter((a) => a.quelle === "anilist" && a.art === "anime" && EINZELN.has(a.format) && a.jahr && Math.abs(a.jahr - f.jahr) <= 1 && (!a.auch || a.auch.includes(id)) && filmNamen(a).some((x) => n.has(x)))
    .sort((a, b) => Math.abs(a.jahr - f.jahr) - Math.abs(b.jahr - f.jahr))[0] || null;
}

export function dedupe(liste) {
  const sortiert = liste.slice().sort((a, b) => (PRIO[a.quelle] ?? 9) - (PRIO[b.quelle] ?? 9));
  const gesehen = new Set();
  const behalten = new Set();
  for (const t of sortiert) {
    const anime = animeZuFilm(t, [...behalten]);
    if (anime) { // der deutsche Titel von TMDB bleibt sichtbar; "auch" merkt die zweite Kennung (nur fuer die Trefferliste)
      if (anime.titel !== t.titel) { anime.titelAlt = [...new Set([anime.titel, ...(anime.titelAlt || []), ...(t.titelAlt || [])])].filter((x) => x !== t.titel); anime.titel = t.titel; }
      anime.auch = ["tmdb:" + t.quelleId];
      continue;
    }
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

const namen = (t) => [t.titel].concat(t.titelAlt || []);
// Erst nach Aehnlichkeit (in Stufen), dann nach der Reihenfolge, die die Quelle selbst fuer richtig haelt. listen: je Quelle eine.
function ordne(listen, q, korrektur, wert) {
  const treffer = dedupe(listen.flat()), rang = new Map(); listen.forEach((l, i) => l.forEach((t, n) => rang.set(t, { i, n })));
  const stufe = (t) => { const w = wert.get(t) || 0; return w >= 0.99 ? 0 : w >= 0.85 ? 1 : w >= 0.7 ? 2 : w >= 0.6 ? 3 : 4; };
  // TMDB fuehrt manche Filme unter einem fremden Originaltitel ("Alien Space Battle" = "Attack on Titan"): gibt es genug Titel,
  // die wirklich so heissen, rutschen sie nach hinten. Buecher stehen bei gleicher Aehnlichkeit hinter Filmen, Serien usw.
  const suchtNach = [q].concat(korrektur || []), heisstSo = (t) => Math.max(...suchtNach.map((x) => passung(x, [t.titel])));
  const echte = treffer.filter((t) => t.art !== "buch" && heisstSo(t) >= 0.99).length;
  const platz = (t) => { const s = stufe(t); return echte >= 2 && t.quelle === "tmdb" && s < 3 && heisstSo(t) < 0.3 ? 3 : s && t.art === "buch" ? s + 0.5 : s; };
  return treffer.map((t) => ({ t, s: platz(t), ...rang.get(t) })).sort((a, b) => a.s - b.s || a.n - b.n || a.i - b.i);
}

// Kommen spaeter weitere Treffer dazu, bleiben die schon gezeigten Zeilen (`gezeigt`) auf ihrem Platz, damit unter dem Finger nichts verrutscht.
export function haltePlaetze(gezeigt, neu) {
  const id = (t) => t.quelle + ":" + t.quelleId, oben = [], offen = new Set(neu);
  for (const g of gezeigt) {
    const da = [...offen], n = new Set(namenVon(g));
    const ersatz = da.find((t) => id(t) === id(g)) || da.find((t) => (t.auch || []).includes(id(g))) || da.find((t) => t.jahr === g.jahr && namenVon(t).some((x) => n.has(x)));
    if (ersatz) { offen.delete(ersatz); oben.push(ersatz); }
  }
  return oben.concat([...offen]);
}

// zwischen(ergebnis): meldet gut passende Treffer, sobald ersteNachMs um sind und noch eine Quelle fehlt (Open Library braucht oft Sekunden).
export async function sucheAlle(text, { fetch: f = globalThis.fetch, tmdbKey = "", rawgKey = "", zeitlimitMs = 6000, zwischen = null, ersteNachMs = 600 } = {}) {
  const q = typeof text === "string" ? text.trim() : "";
  if (!q) return { treffer: [], fehler: [] };
  const frage = async (quelle, begriff) => {
    const ac = new AbortController();
    const uhr = setTimeout(() => ac.abort(), zeitlimitMs * (quelle.geduld || 1));
    try {
      const liste = await Promise.race([
        quelle.lauf(begriff, { fetch: f, signal: ac.signal }, { tmdb: tmdbKey, rawg: rawgKey }),
        new Promise((_, rej) => ac.signal.addEventListener("abort", () => rej(new Error("Zeitüberschreitung")))),
      ]);
      return { liste, fehler: null };
    } catch (e) {
      return { liste: [], fehler: quelle.name + " nicht erreichbar (" + netzText(e) + ")" };
    } finally { clearTimeout(uhr); }
  };
  const bisher = QUELLEN.map(() => []);
  let zeitUm = false, uhrErste = null, fehlen = QUELLEN.length;
  const melde = () => {
    const kopien = bisher.map((l) => l.map((t) => ({ ...t }))), wert = new Map(); // dedupe aendert Treffer; die echten bleiben unberuehrt
    for (const t of kopien.flat()) wert.set(t, Math.max(...[q, ...varianten(q)].map((b) => passung(b, namen(t)))));
    const gut = ordne(kopien, q, null, wert).filter((x) => x.s < 2).map((x) => x.t);
    if (gut.length) zwischen({ treffer: gut, korrektur: null, fehler: [] });
  };
  if (zwischen) uhrErste = setTimeout(() => { zeitUm = true; melde(); }, ersteNachMs);
  const ergebnisse = await Promise.all(QUELLEN.map(async (quelle, i) => { const e = await frage(quelle, q); bisher[i] = e.liste.slice(); if (--fehlen && zeitUm && e.liste.length) melde(); return e; }));
  // Passt kein Film, Anime usw. genau, fragen wir, ob der Begriff falsch geschrieben ist
  let korrektur = null;
  const genau = ergebnisse.some((e) => e.liste.some((t) => ["film", "serie", "anime", "manga"].includes(t.art) && passung(q, [t.titel].concat(t.titelAlt || [])) >= 0.99));
  if (!genau && q.length >= 4) {
    const ac = new AbortController();
    const uhr = setTimeout(() => ac.abort(), Math.min(3000, zeitlimitMs));
    korrektur = await vorschlag(q, { fetch: f, signal: ac.signal });
    clearTimeout(uhr);
    if (korrektur && !korrekturSinnvoll(q, korrektur, ergebnisse.flatMap((e) => e.liste))) korrektur = null;
  }
  const ergaenze = async (begriff, vorn = false) => Promise.all(QUELLEN.map(async (quelle, i) => {
    if (ergebnisse[i].fehler) return;
    const da = new Set(ergebnisse[i].liste.map((t) => t.quelleId));
    const mehr = (await frage(quelle, begriff)).liste;
    // Bei korrigierter Schreibweise gilt die Reihenfolge der Quelle fuer den richtigen Begriff
    ergebnisse[i].liste = vorn ? mehr.concat(ergebnisse[i].liste.filter((t) => !mehr.some((m) => m.quelleId === t.quelleId))) : ergebnisse[i].liste.concat(mehr.filter((t) => !da.has(t.quelleId)));
  }));
  if (korrektur) await ergaenze(korrektur, true);
  for (const v of varianten(q)) {
    if (dedupe(ergebnisse.flatMap((e) => e.liste)).length >= WENIG) break;
    await ergaenze(v);
  }
  // Nichts Passendes dabei (falsch geschrieben, halb erinnert)? Mit den wichtigsten Woertern nachsuchen und nur Aehnliches behalten.
  const wert = new Map();
  const korrekturWert = (t) => (korrektur ? passung(korrektur, namen(t)) * 0.98 : 0);
  const bewerte = (t, begriffe) => { const w = Math.max(korrekturWert(t), ...begriffe.map((b) => passung(b, namen(t)))); wert.set(t, w); return w; };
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
    for (const t of ergebnisse.flatMap((e) => e.liste)) wert.set(t, Math.max(korrekturWert(t), rettungsWert(namen(t), q, begriffe)));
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
  clearTimeout(uhrErste);
  const sortierte = ordne(ergebnisse.map((e) => e.liste), q, korrektur, wert).map((e) => e.t);
  // Den Hinweis nur zeigen, wenn der Vorschlag auch etwas Passendes gefunden hat
  if (korrektur && !sortierte.some((t) => passung(korrektur, namen(t)) >= 0.85)) korrektur = null;
  return { treffer: sortierte, korrektur, fehler: ergebnisse.map((e) => e.fehler).filter(Boolean) };
}
