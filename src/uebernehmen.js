// Aus dem Profil eines anderen uebernehmen (Nutzerwunsch 2026-12-27): nur, was man selbst antippt, und nie mit Note.
// Genres kommen an den Titel (eigeneGenres), Kategorien als t.vorgemerkt: sie warten im Bewertungsformular als leerer Regler, bis sie eine Note haben.
import { GESAMT, geltend } from "./model.js";
import { fremdeKategorie, genreEintraege, istGenreId, istGenreName, istVorschlag, kategorieName } from "./categories.js";
import { genresVon, normalisiereGenres } from "./genres.js";
import { kategorieMittel, uebernehmeTitel } from "./abgleich.js";

const klein = (s) => s.trim().toLowerCase();
const vorgemerkt = (t) => (t && t.vorgemerkt) || [];
// Vorgemerkte Kategorien, die es (noch) gibt.
export const vorgemerkteVon = (zustand, t) => vorgemerkt(t).filter((id) => { const c = zustand.kategorien.find((x) => x.id === id); return c && c.aktiv !== false; });
// Nach dem Bewerten bleibt nur, was gewaehlt ist und noch keine Note hat.
export function setzeVorgemerkt(t, ids) { if (ids.length) t.vorgemerkt = [...new Set(ids)]; else delete t.vorgemerkt; }

// Alle benoteten Kennungen eines fremden Titels, auch aus Staffeln und Folgen.
function benotete(t) {
  const ids = new Set(), merke = (x) => { for (const id of Object.keys(geltend(x.punkte))) if (id !== GESAMT) ids.add(id); };
  for (const s of t.sichtungen || []) { merke(s); for (const st of s.staffeln || []) { merke(st); for (const f of st.folgen || []) merke(f); } }
  return ids;
}

// Stellt einen Titel und den Eintrag der anderen Person nebeneinander (mein = null: Titel fehlt mir noch).
// Zeilen: {name, ich, sie, fehlt, da} – ich/sie = Mittelwert oder null, fehlt = hat nur die andere Person, da = haben beide. Kategorien zusaetzlich mit id (meine Kennung).
export function vergleiche(zustand, mein, fremd, profil) {
  let liste = zustand.kategorien; // waechst unten nur hier um die fremden, damit zwei fremde nie dieselbe Kennung bekommen
  const ich = mein ? kategorieMittel(mein) : {}, sie = kategorieMittel(fremd), namen = new Map((profil.kategorien || []).map((c) => [c.id, c.name]));
  const genres = new Map(), kategorien = new Map();
  const zeile = (m, k, name) => { if (!m.has(k)) m.set(k, { name, ich: null, sie: null, bei: false, dort: false }); return m.get(k); };
  const genre = (name) => zeile(genres, klein(name), name);

  if (mein) {
    for (const g of genreEintraege(liste, genresVon(mein))) Object.assign(genre(g.name), { ich: ich[g.id] ?? null, bei: true });
    const habe = new Set(mein.sichtungen.flatMap((s) => Object.keys(s.punkte)).concat(vorgemerkteVon(zustand, mein)));
    for (const id of habe) {
      if (id === GESAMT) continue;
      const name = kategorieName(liste, id);
      if (!istGenreId(liste, id)) Object.assign(zeile(kategorien, id, name), { ich: ich[id] ?? null, bei: true });
      else { const z = genre(normalisiereGenres([name])[0] || name); if (z.ich === null) z.ich = ich[id] ?? null; } // Note da, Genre inzwischen vom Titel genommen
    }
  }
  const dort = genresVon(fremd), genreNamen = new Set(dort.map(klein));
  for (const g of dort) genre(g).dort = true;
  for (const id of benotete(fremd)) {
    const roh = (namen.get(id) || "").trim() || id, name = roh.replace(/ \(Genre\)$/, "");
    const alsGenre = normalisiereGenres([name])[0] || name;
    if (id.startsWith("genre-") || (!istVorschlag(id) && (istGenreName(name) || genreNamen.has(klein(alsGenre))))) { const z = genre(alsGenre); z.dort = true; z.sie = sie[id] ?? null; continue; }
    const k = fremdeKategorie(liste, { id, name });
    if (!liste.some((c) => c.id === k.id)) liste = liste.concat([{ ...k, benutzt: 0, aktiv: true }]);
    Object.assign(zeile(kategorien, k.id, k.name), { sie: sie[id] ?? null, dort: true });
  }
  const fertig = (m) => [...m.entries()].map(([id, z]) => ({ id, name: z.name, ich: z.ich, sie: z.sie, fehlt: z.dort && !z.bei, da: z.dort && z.bei }));
  const j = fremd.jahr ? String(fremd.jahr) : null;
  return { genres: fertig(genres), kategorien: fertig(kategorien), jahr: j && !(mein && mein.jahr) ? j : null,
    gesamt: GESAMT in ich || GESAMT in sie ? { ich: ich[GESAMT] ?? null, sie: sie[GESAMT] ?? null } : null };
}

// Uebernimmt einzelne Zeilen aus vergleiche(): {genres: [Zeile], kategorien: [Zeile], jahr}. Noten bleiben, wo sie sind.
export function uebernimm(zustand, mein, { genres = [], kategorien = [], jahr = null }) {
  const da = new Set(genresVon(mein).map(klein)), neu = genres.map((g) => g.name).filter((n) => !da.has(klein(n)));
  if (neu.length) mein.eigeneGenres = (mein.eigeneGenres || []).concat(neu);
  for (const zeile of kategorien) {
    const { id, name } = fremdeKategorie(zustand.kategorien, zeile); // neu bestimmen: seit dem Anzeigen kann eine andere die Kennung bekommen haben
    const c = zustand.kategorien.find((x) => x.id === id);
    if (!c) zustand.kategorien = zustand.kategorien.concat([{ id, name, benutzt: 0, aktiv: true }]);
    else if (c.aktiv === false) zustand.kategorien = zustand.kategorien.map((x) => (x.id === id ? { ...x, aktiv: true } : x));
    if (!mein.sichtungen.some((s) => id in s.punkte)) setzeVorgemerkt(mein, vorgemerkt(mein).concat([id]));
  }
  if (jahr && !mein.jahr) mein.jahr = Number(jahr);
}

// Was die andere Person bei diesem Titel hat und ich nicht (fuer "Alles übernehmen").
export const fehlendes = (v) => ({ genres: v.genres.filter((z) => z.fehlt), kategorien: v.kategorien.filter((z) => z.fehlt), jahr: v.jahr });
export const anzahl = (f) => f.genres.length + f.kategorien.length + (f.jahr ? 1 : 0);

// Holt einen fehlenden Titel mit Genres und Kategorien zu mir, ohne Noten und Notizen. Ist er schon da, bleibt alles wie es ist.
export function holeTitel(bib, fremd, profil, geplant = true) {
  const r = uebernehmeTitel(bib, fremd, geplant);
  if (r.neu) uebernimm(bib.zustand, r.titel, fehlendes(vergleiche(bib.zustand, r.titel, fremd, profil)));
  return r;
}
