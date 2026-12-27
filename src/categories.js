import { GESAMT, geltend, hatGesamt } from "./model.js";
import { ALLE_KATEGORIEN, gruppenFuer } from "./kategorienliste.js";
import { ALLE_GENRES } from "./genreliste.js";
import { istBekanntesGenre, normalisiereGenres } from "./genres.js";
import { passtZuSuche } from "./suchtext.js";

// Kategorie = was man benotet (Story). Genre = was ein Titel IST (src/genres.js). Beides kann Noten bekommen (Genres seit 0.14.0), die zusammen zaehlen;
// benotete Genres liegen als Kategorie mit genre:true in derselben Liste, damit Sicherung und Teilen sie wie immer mitnehmen.
// Diese vier stehen seit jeher in jeder Bibliothek (aeltere Apps erwarten sie). Seit 0.13.0 sind sie gewoehnliche Vorschlaege aus src/kategorienliste.js.
export const STANDARD = ["Story", "Charaktere", "Spannung", "Optik"];

export const slug = (n) => n.trim().toLowerCase().replace(/[^a-z0-9äöüß]+/g, "-").replace(/^-|-$/g, "") || "kategorie";
const gleich = (a, b) => a.trim().toLowerCase() === b.trim().toLowerCase();

export function neueKategorien() {
  return STANDARD.map((name) => ({ id: slug(name), name, benutzt: 0, aktiv: true }));
}

// Aeltere Bibliotheken bekommen neu hinzugekommene Standard-Kategorien; vorhandene (auch ausgeblendete) bleiben unberuehrt.
export function ergaenzeStandard(liste) {
  const ids = new Set(liste.map((c) => c.id));
  const fehlend = neueKategorien().filter((c) => !ids.has(c.id));
  return fehlend.length ? liste.concat(fehlend) : liste;
}

const klein = (x) => x.trim().toLowerCase();
const VORSCHLAG = new Map(ALLE_KATEGORIEN.map((n) => [slug(n), n]));
const vorschlagsNamen = new Set(ALLE_KATEGORIEN.map(klein));
const GENRE = new Map(ALLE_GENRES.map((n) => [slug(n), n]));

// Benotete Genres erkennt man am Merker oder (Bibliotheken bis 0.13) am Namen. In der Kategorien-Auswahl tauchen sie nicht auf.
export const istGenreName = (name) => !vorschlagsNamen.has(klein(name)) && (GENRE.has(slug(name)) || istBekanntesGenre(name));
export const istGenreKategorie = (c) => c.genre === true || istGenreName(c.name);
export const istGenreId = (liste, id) => { const c = liste.find((x) => x.id === id); return c ? istGenreKategorie(c) : id.startsWith("genre-") || (!VORSCHLAG.has(id) && GENRE.has(id)); };
// Kennungen, unter denen die Noten der Genres eines Titels liegen: [{id, name}]. Schon benotete (auch "Comedy" fuer "Komödie") behalten ihre;
// heisst eine Kategorie genauso ("Musik"), bekommt das Genre eine eigene.
export function genreEintraege(liste, namen) {
  const alle = liste.slice(), genres = alle.filter(istGenreKategorie);
  return namen.map((name) => {
    const da = genres.find((c) => gleich(c.name, name)) || genres.find((c) => normalisiereGenres([c.name]).some((n) => gleich(n, name)));
    if (da) return { id: da.id, name };
    let id = slug(name);
    if (VORSCHLAG.has(id) || alle.some((c) => c.id === id)) id = "genre-" + id;
    while (alle.some((c) => c.id === id)) id += "-2";
    alle.push({ id, name });
    return { id, name };
  });
}
export const sichereGenre = (liste, { id, name }) => (liste.some((c) => c.id === id) ? liste : liste.concat([{ id, name, benutzt: 0, aktiv: true, genre: true }]));
const keinGenre = (name) => { if (istGenreName(name)) throw new Error("„" + name.trim() + "“ ist ein Genre. Du benotest es im Bereich „Genres“."); };

// Entfernt frühere Genre-Kategorien, mit denen nie etwas bewertet wurde (auch nicht in Staffeln/Folgen).
export function bereinigeFrueheres(liste, titel) {
  const benutzt = new Set();
  const merke = (p) => { for (const k of Object.keys(p || {})) benutzt.add(k); };
  for (const t of Object.values(titel || {})) for (const s of t.sichtungen || []) { merke(s.punkte); for (const st of s.staffeln || []) { merke(st.punkte); for (const f of st.folgen || []) merke(f.punkte); } }
  return liste.filter((c) => typeof c.name !== "string" || !istGenreKategorie(c) || benutzt.has(c.id));
}

export function kategorieName(liste, id) {
  if (id === GESAMT) return "Allgemeine Note";
  const c = liste.find((x) => x.id === id);
  return c ? c.name : VORSCHLAG.get(id) || GENRE.get(id.replace(/^genre-/, "")) || id;
}
// Ein benoteter Vorschlag kommt in die Bibliothek, damit sein Name beim Sichern und Teilen mitreist.
export function sichere(liste, id) {
  return id === GESAMT || liste.some((c) => c.id === id) ? liste : liste.concat([{ id, name: kategorieName(liste, id), benutzt: 0, aktiv: true, ...(id.startsWith("genre-") ? { genre: true } : {}) }]);
}
export const istVorschlag = (id) => VORSCHLAG.has(id);
// Eine Kategorie aus einem fremden Profil: unter welcher Kennung sie bei mir liegt oder laege. Gleicher Name = dieselbe; ist nur die Kennung
// belegt (z. B. "kategorie" bei japanischen Namen), bekommt sie eine eigene.
export function fremdeKategorie(liste, { id, name }) {
  const da = liste.find((c) => !istGenreKategorie(c) && gleich(c.name, name));
  if (da) return { id: da.id, name: da.name };
  if (VORSCHLAG.has(id)) return { id, name: kategorieName(liste, id) };
  while (liste.some((c) => c.id === id)) id += "-2";
  return { id, name };
}
// Selbst angelegte und umbenannte Kategorien (lassen sich in der Auswahlliste umbenennen und entfernen).
export const eigeneKategorien = (liste) => liste.filter((c) => c.aktiv && !istGenreKategorie(c) && VORSCHLAG.get(c.id) !== c.name).sort((a, b) => a.name.localeCompare(b.name, "de"));

export const OFT = 10; // so viele Meistbenutzte stehen in beiden Auswahllisten oben
// In wie vielen Titeln jede Kategorie benotet ist (auch in Staffeln und Folgen).
// nurGeltende: ohne Noten, die wegen einer allgemeinen Note gerade nicht zaehlen (Filter).
export function haeufigkeit(titel, nurGeltende = false) {
  const zahl = new Map();
  for (const t of Object.values(titel || {})) {
    const ids = new Set();
    const merke = (p) => { for (const k of Object.keys((nurGeltende ? geltend(p) : p) || {})) ids.add(k); }, weiter = (x) => !nurGeltende || !hatGesamt(x);
    for (const s of t.sichtungen || []) { merke(s.punkte); if (weiter(s)) for (const st of s.staffeln || []) { merke(st.punkte); if (weiter(st)) for (const f of st.folgen || []) merke(f.punkte); } }
    for (const id of ids) zahl.set(id, (zahl.get(id) || 0) + 1);
  }
  return zahl;
}
// Was beim Bewerten zur Wahl steht, als Gruppen von {id, name}: meistbenutzte, eigene, passende Vorschlaege; "rest" = Vorschlaege fuer andere Arten.
export function angebot(liste, art, zahl = new Map()) {
  const da = new Map(liste.map((c) => [c.id, c])), gezeigt = new Set(), namen = new Set();
  const nimm = (id, name) => { if (gezeigt.has(id) || namen.has(klein(name))) return null; gezeigt.add(id); namen.add(klein(name)); return { id, name }; };
  const waehlbar = sortiert(liste).filter((c) => gehoertZu(c, art) && !istGenreKategorie(c));
  const oft = waehlbar.filter((c) => zahl.has(c.id)).sort((a, b) => zahl.get(b.id) - zahl.get(a.id) || a.name.localeCompare(b.name, "de")).slice(0, OFT).map((c) => nimm(c.id, c.name)).filter(Boolean);
  const eigene = waehlbar.filter((c) => !VORSCHLAG.has(c.id)).map((c) => nimm(c.id, c.name)).filter(Boolean);
  const gruppe = (g) => ({ name: g.name, eintraege: g.kategorien.map((n) => {
    const c = da.get(slug(n));
    return c && (!c.aktiv || !gehoertZu(c, art) || istGenreKategorie(c)) ? null : nimm(slug(n), c ? c.name : n);
  }).filter(Boolean) });
  const { oben, rest } = gruppenFuer(art), voll = (g) => g.eintraege.length;
  return { oben: [{ name: "Meistbenutzt", eintraege: oft }, { name: "Deine eigenen", eintraege: eigene }, ...oben.map(gruppe)].filter(voll), rest: rest.map(gruppe).filter(voll) };
}
// Suche ueber alle Arten. neu = als eigene Kategorie anlegbar, genre = die Eingabe ist ein Genre (eigener Bereich).
export function sucheKategorien(liste, text) {
  const da = new Map(liste.map((c) => [c.id, c])), q = text.trim(), alle = new Map();
  for (const c of sortiert(liste)) if (!istGenreKategorie(c)) alle.set(c.id, c.name);
  for (const [id, n] of VORSCHLAG) if (!da.has(id)) alle.set(id, n);
  const treffer = [...alle].filter(([, n]) => passtZuSuche(n, q)).map(([id, name]) => ({ id, name }));
  const genau = [...alle.values()].some((n) => gleich(n, q)), genre = !genau && q && istGenreName(q);
  return { treffer, neu: genau || genre || !q ? null : q, genre: genre ? q.charAt(0).toUpperCase() + q.slice(1) : null };
}

export function nutzen(liste, id) {
  return liste.map((c) => (c.id === id ? Object.assign({}, c, { benutzt: c.benutzt + 1 }) : c));
}

export function sortiert(liste) {
  return liste.filter((c) => c.aktiv).sort((a, b) => b.benutzt - a.benutzt || a.name.localeCompare(b.name, "de"));
}

// Gilt die Kategorie fuer diese Art? Ohne Feld "arten" gilt sie fuer alle (bis 0.13.0 auf der Kategorien-Seite einstellbar; die Suche findet sie immer).
export const gehoertZu = (c, art) => !Array.isArray(c.arten) || c.arten.includes(art);

export function hinzufuegen(liste, name) {
  if (!name || !name.trim()) throw new Error("Name fehlt");
  const vorhanden = liste.find((c) => !istGenreKategorie(c) && gleich(c.name, name));
  if (vorhanden) {
    if (vorhanden.aktiv) throw new Error("Kategorie gibt es schon");
    return liste.map((c) => (c.id === vorhanden.id ? Object.assign({}, c, { aktiv: true }) : c));
  }
  keinGenre(name);
  let id = slug(name);
  while (liste.some((c) => c.id === id)) id += "-2";
  return liste.concat([{ id, name: name.trim(), benutzt: 0, aktiv: true }]);
}

export function umbenennen(liste, id, name) {
  if (!name || !name.trim()) throw new Error("Name fehlt");
  if (liste.some((c) => c.id !== id && !istGenreKategorie(c) && gleich(c.name, name))) throw new Error("Kategorie gibt es schon");
  if (!liste.some((c) => c.id === id && gleich(c.name, name))) keinGenre(name);
  return liste.map((c) => (c.id === id ? Object.assign({}, c, { name: name.trim() }) : c));
}

export function entfernen(liste, id) {
  return liste.map((c) => (c.id === id ? Object.assign({}, c, { aktiv: false }) : c));
}
