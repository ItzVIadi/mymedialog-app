export const STANDARD = ["Action", "Romantik", "Drama", "Comedy", "Spannung", "Optik", "Story", "Charaktere", "Schreibstil", "Spielspaß", "Sound", "Umsetzung"];

// Grundstock: diese Kategorien werden je Art immer zuerst angeboten (freiwillig, nichts ist Pflicht).
const KINO = ["story", "charaktere", "spannung", "optik", "drama"];
const GRUNDSTOCK = {
  buch: ["story", "charaktere", "spannung", "schreibstil", "drama"],
  spiel: ["story", "spielspaß", "optik", "sound", "spannung"],
  sonstiges: ["story", "spannung", "umsetzung"],
};
export const grundstock = (art) => (Object.hasOwn(GRUNDSTOCK, art) ? GRUNDSTOCK[art] : KINO).slice();

const slug = (n) => n.trim().toLowerCase().replace(/[^a-z0-9äöüß]+/g, "-").replace(/^-|-$/g, "") || "kategorie";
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
