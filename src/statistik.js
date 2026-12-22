// Zahlen fuer die Statistik-Seite. Rechnet nur aus dem Zustand, speichert nichts. Die Merkliste zaehlt nirgends mit.
import { gesamtWertung, durchschnitt } from "./model.js";
import { statusVon } from "./status.js";
import { genresVon } from "./genres.js";

const mittel = (l) => (l.length ? l.reduce((a, b) => a + b, 0) / l.length : null);
const nachName = (a, b) => a.localeCompare(b, "de", { numeric: true });
const AB = 3; // ab so vielen bewerteten Titeln zaehlt ein Genre bei "beste"

export function statistik(z) {
  const alle = Object.values(z.titel), zahl = { gesehen: 0, schaut: 0, abgebrochen: 0, geplant: 0 };
  const noten = Array(11).fill(0), werte = [], arten = new Map(), genres = new Map();
  for (const t of alle) {
    const s = statusVon(t), w = gesamtWertung(t);
    zahl[s]++;
    if (s === "geplant") continue;
    const a = arten.get(t.art) || { anzahl: 0, werte: [] };
    arten.set(t.art, a);
    if (s === "gesehen") a.anzahl++;
    if (w !== null) { a.werte.push(w); werte.push(w); noten[Math.max(0, Math.min(10, Math.round(w)))]++; }
    for (const g of genresVon(t)) {
      const e = genres.get(g) || { anzahl: 0, werte: [] };
      genres.set(g, e); e.anzahl++;
      if (w !== null) e.werte.push(w);
    }
  }
  const jeArt = [...arten].map(([id, a]) => ({ id, name: ((z.arten || []).find((x) => x.id === id) || {}).plural || id, anzahl: a.anzahl, bewertet: a.werte.length, schnitt: mittel(a.werte) }))
    .filter((a) => a.anzahl || a.bewertet).sort((a, b) => b.anzahl - a.anzahl || nachName(a.name, b.name));
  const g = [...genres].map(([name, e]) => ({ name, anzahl: e.anzahl, bewertet: e.werte.length, wert: mittel(e.werte) }));
  return { ...zahl, bewertet: werte.length, schnitt: mittel(werte), jeArt, noten,
    haeufig: g.slice().sort((a, b) => b.anzahl - a.anzahl || nachName(a.name, b.name)).slice(0, 8).map(({ name, anzahl }) => ({ name, anzahl })),
    beste: g.filter((x) => x.bewertet >= AB).sort((a, b) => b.wert - a.wert || b.bewertet - a.bewertet || nachName(a.name, b.name)).slice(0, 8).map((x) => ({ name: x.name, wert: x.wert, anzahl: x.bewertet })) };
}

// Bewertungen mit Note und gueltigem Datum ("Gesehen am").
function* datierte(z) {
  for (const t of Object.values(z.titel)) {
    if (statusVon(t) === "geplant") continue;
    for (const s of t.sichtungen || []) {
      const m = /^(\d{4})-(0[1-9]|1[0-2])-\d{2}$/.exec(s.datum || ""), wert = durchschnitt(s);
      if (m && wert !== null) yield { t, jahr: Number(m[1]), monat: Number(m[2]) - 1, wert };
    }
  }
}
export const jahreVon = (z) => [...new Set([...datierte(z)].map((x) => x.jahr))].sort((a, b) => b - a);

export function rueckblick(z, jahr) {
  const monate = Array(12).fill(0), jeTitel = new Map();
  let bewertungen = 0;
  for (const x of datierte(z)) {
    if (x.jahr !== jahr) continue;
    monate[x.monat]++; bewertungen++;
    if (!jeTitel.has(x.t)) jeTitel.set(x.t, []);
    jeTitel.get(x.t).push(x.wert);
  }
  const liste = [...jeTitel].map(([titel, w]) => ({ titel, wert: mittel(w) }));
  return { monate, bewertungen, titel: liste.length, schnitt: mittel(liste.map((x) => x.wert)),
    beste: liste.sort((a, b) => b.wert - a.wert || nachName(a.titel.titel, b.titel.titel)).slice(0, 5) };
}
