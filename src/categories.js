// Nur diese vier sind fest da (passen zu allen Arten). Alles andere legt der Nutzer selbst an oder bekommt es aus den Genres des Titels.
export const STANDARD = ["Story", "Charaktere", "Spannung", "Optik"];
// Frueher mitgelieferte Kategorien: werden aus aelteren Bibliotheken entfernt, solange nichts damit bewertet wurde.
const FRUEHERE_STANDARDS = ["action", "romantik", "drama", "comedy", "schreibstil", "spielspaß", "sound", "umsetzung"];

// Grundstock: diese Kategorien werden je Art immer zuerst angeboten (freiwillig, nichts ist Pflicht).
export const grundstock = (_art) => ["story", "charaktere", "spannung", "optik"];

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

// Entfernt fruehere Standard-Kategorien, mit denen nie etwas bewertet wurde (auch nicht in Staffeln/Folgen).
export function bereinigeFrueheres(liste, titel) {
  const benutzt = new Set();
  const merke = (p) => { for (const k of Object.keys(p || {})) benutzt.add(k); };
  for (const t of Object.values(titel || {})) for (const s of t.sichtungen || []) { merke(s.punkte); for (const st of s.staffeln || []) { merke(st.punkte); for (const f of st.folgen || []) merke(f.punkte); } }
  return liste.filter((c) => !FRUEHERE_STANDARDS.includes(c.id) || benutzt.has(c.id));
}

// Empfohlene Kategorien aus den Genres eines Titels ({id, name}). Eine vorhandene Kategorie mit gleichem Namen wird wiederverwendet;
// die vier Standard-Kategorien kommen nicht doppelt vor. Neue Kategorien entstehen erst beim Speichern einer Bewertung (sichereKategorien).
export function genreKategorien(liste, t) {
  const fest = grundstock();
  const aus = [];
  for (const g of [].concat(t.genres || [], t.eigeneGenres || [])) {
    if (typeof g !== "string" || !g.trim()) continue;
    const name = g.trim();
    const c = liste.find((x) => gleich(x.name, name)) || liste.find((x) => x.id === slug(name));
    const eintrag = c ? { id: c.id, name: c.name } : { id: slug(name), name };
    if (fest.includes(eintrag.id) || aus.some((x) => x.id === eintrag.id)) continue;
    aus.push(eintrag);
  }
  return aus;
}

// Legt fuer bewertete Genre-Kategorien, die es noch nicht gibt, echte Kategorien an (ausgeblendete werden wieder eingeblendet).
export function sichereKategorien(liste, genreKats, punkte) {
  let aus = liste;
  for (const g of genreKats) {
    if (!Object.hasOwn(punkte || {}, g.id)) continue;
    const c = aus.find((x) => x.id === g.id);
    if (!c) aus = aus.concat([{ id: g.id, name: g.name, benutzt: 0, aktiv: true }]);
    else if (!c.aktiv) aus = aus.map((x) => (x.id === g.id ? Object.assign({}, x, { aktiv: true }) : x));
  }
  return aus;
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
    if (vorhanden.aktiv) throw new Error("Kategorie gibt es schon");
    return liste.map((c) => (c.id === vorhanden.id ? Object.assign({}, c, { aktiv: true }) : c));
  }
  let id = slug(name);
  while (liste.some((c) => c.id === id)) id += "-2";
  return liste.concat([Object.assign({ id, name: name.trim(), benutzt: 0, aktiv: true }, Array.isArray(arten) && arten.length ? { arten: arten.slice() } : {})]);
}

export function umbenennen(liste, id, name) {
  if (!name || !name.trim()) throw new Error("Name fehlt");
  if (liste.some((c) => c.id !== id && gleich(c.name, name))) throw new Error("Kategorie gibt es schon (evtl. ausgeblendet: unter „Neue Kategorie“ wieder einblenden)");
  return liste.map((c) => (c.id === id ? Object.assign({}, c, { name: name.trim() }) : c));
}

export function entfernen(liste, id) {
  return liste.map((c) => (c.id === id ? Object.assign({}, c, { aktiv: false }) : c));
}
