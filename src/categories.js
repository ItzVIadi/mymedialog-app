import { GESAMT } from "./model.js";
import { ALLE_KATEGORIEN, gruppenFuer } from "./kategorienliste.js";
import { ALLE_GENRES } from "./genreliste.js";
import { istBekanntesGenre } from "./genres.js";
import { passtZuSuche } from "./suchtext.js";

// Kategorie = was man benotet. Genres (was ein Titel IST, src/genres.js) bekommen nie Noten.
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

// Bis 0.11 liessen sich auch Genres benoten. Solche Kategorien bleiben bei den Titeln, wo sie benotet sind, werden aber nirgends mehr angeboten.
export const istGenreName = (name) => !vorschlagsNamen.has(klein(name)) && (GENRE.has(slug(name)) || istBekanntesGenre(name));
export const istGenreKategorie = (c) => istGenreName(c.name);
export const fruehereGenres = (liste) => liste.filter(istGenreKategorie);
const keinGenre = (name) => { if (istGenreName(name)) throw new Error("„" + name.trim() + "“ ist ein Genre. Genres bekommen keine Noten, du wählst sie auf der Titelseite unter „Genres“."); };

// Entfernt frühere Genre-Kategorien, mit denen nie etwas bewertet wurde (auch nicht in Staffeln/Folgen).
export function bereinigeFrueheres(liste, titel) {
  const benutzt = new Set();
  const merke = (p) => { for (const k of Object.keys(p || {})) benutzt.add(k); };
  for (const t of Object.values(titel || {})) for (const s of t.sichtungen || []) { merke(s.punkte); for (const st of s.staffeln || []) { merke(st.punkte); for (const f of st.folgen || []) merke(f.punkte); } }
  return liste.filter((c) => typeof c.name !== "string" || !istGenreKategorie(c) || benutzt.has(c.id));
}

export function kategorieName(liste, id) {
  if (id === GESAMT) return "Frühere Gesamtnote";
  const c = liste.find((x) => x.id === id);
  return c ? c.name : VORSCHLAG.get(id) || GENRE.get(id) || id;
}
// Ein benoteter Vorschlag kommt in die Bibliothek, damit sein Name beim Sichern und Teilen mitreist.
export function sichere(liste, id) {
  return id === GESAMT || liste.some((c) => c.id === id) ? liste : liste.concat([{ id, name: kategorieName(liste, id), benutzt: 0, aktiv: true }]);
}
// Was die Kategorien-Seite auflistet: alles ausser unberuehrten Vorschlaegen und frueheren Genres.
export const eigeneListe = (liste) => sortiert(liste).filter((c) => !istGenreKategorie(c) && !(STANDARD.some((n) => slug(n) === c.id && n === c.name) && !c.benutzt && !Array.isArray(c.arten)));

const OFT = 8;
// Was beim Bewerten zur Wahl steht, als Gruppen von {id, name}: oft benutzte, eigene, passende Vorschlaege; "rest" = Vorschlaege fuer andere Arten.
export function angebot(liste, art) {
  const da = new Map(liste.map((c) => [c.id, c])), gezeigt = new Set(), namen = new Set();
  const nimm = (id, name) => { if (gezeigt.has(id) || namen.has(klein(name))) return null; gezeigt.add(id); namen.add(klein(name)); return { id, name }; };
  const waehlbar = sortiert(liste).filter((c) => gehoertZu(c, art) && !istGenreKategorie(c));
  const oft = waehlbar.filter((c) => c.benutzt > 0).slice(0, OFT).map((c) => nimm(c.id, c.name)).filter(Boolean);
  const eigene = waehlbar.filter((c) => !VORSCHLAG.has(c.id)).map((c) => nimm(c.id, c.name)).filter(Boolean);
  const gruppe = (g) => ({ name: g.name, eintraege: g.kategorien.map((n) => {
    const c = da.get(slug(n));
    return c && (!c.aktiv || !gehoertZu(c, art) || istGenreKategorie(c)) ? null : nimm(slug(n), c ? c.name : n);
  }).filter(Boolean) });
  const { oben, rest } = gruppenFuer(art), voll = (g) => g.eintraege.length;
  return { oben: [{ name: "Oft benutzt", eintraege: oft }, { name: "Deine eigenen", eintraege: eigene }, ...oben.map(gruppe)].filter(voll), rest: rest.map(gruppe).filter(voll) };
}
// Suche ueber alle Arten. neu = als eigene Kategorie anlegbar, genre = die Eingabe ist ein Genre (keine Note).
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

// Gilt die Kategorie fuer diese Art? Ohne Feld "arten" gilt sie fuer alle.
export const gehoertZu = (c, art) => !Array.isArray(c.arten) || c.arten.includes(art);

// Schaltet eine Art fuer eine Kategorie an/aus. `alleArten` = Kennungen aller Arten (damit "alle" wieder zur Standardform ohne Einschraenkung wird).
export function setzeGilt(liste, id, art, gilt, alleArten) {
  return liste.map((c) => {
    if (c.id !== id) return c;
    const jetzt = new Set(Array.isArray(c.arten) ? c.arten : alleArten);
    if (gilt) jetzt.add(art); else jetzt.delete(art);
    const neu = Object.assign({}, c);
    if (alleArten.every((a) => jetzt.has(a))) delete neu.arten; else neu.arten = alleArten.filter((a) => jetzt.has(a));
    return neu;
  });
}

export function hinzufuegen(liste, name, arten) {
  if (!name || !name.trim()) throw new Error("Name fehlt");
  const vorhanden = liste.find((c) => gleich(c.name, name));
  if (vorhanden) {
    if (vorhanden.aktiv) throw new Error("Kategorie gibt es schon (vielleicht unter „Vorschläge“)");
    return liste.map((c) => (c.id === vorhanden.id ? Object.assign({}, c, { aktiv: true }) : c));
  }
  keinGenre(name);
  let id = slug(name);
  while (liste.some((c) => c.id === id)) id += "-2";
  return liste.concat([Object.assign({ id, name: name.trim(), benutzt: 0, aktiv: true }, Array.isArray(arten) && arten.length ? { arten: arten.slice() } : {})]);
}

export function umbenennen(liste, id, name) {
  if (!name || !name.trim()) throw new Error("Name fehlt");
  if (liste.some((c) => c.id !== id && gleich(c.name, name))) throw new Error("Kategorie gibt es schon (evtl. ausgeblendet: unter „Neue Kategorie“ wieder einblenden)");
  if (!liste.some((c) => c.id === id && gleich(c.name, name))) keinGenre(name);
  return liste.map((c) => (c.id === id ? Object.assign({}, c, { name: name.trim() }) : c));
}

export function entfernen(liste, id) {
  return liste.map((c) => (c.id === id ? Object.assign({}, c, { aktiv: false }) : c));
}
