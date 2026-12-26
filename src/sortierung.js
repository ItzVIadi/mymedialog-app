import { gesamtWertung } from "./model.js";

const name = (a, b) => a.titel.localeCompare(b.titel, "de", { numeric: true }); // "Teil 2" vor "Teil 10"

export const SORTIERUNGEN = [
  ["wertung-ab", "Beste Wertung zuerst"],
  ["wertung-auf", "Schlechteste zuerst"],
  ["az", "A bis Z"],
  ["neu", "Zuletzt hinzugefügt"],
  ["gesehen", "Zuletzt gesehen"],
];

// Neuestes "Gesehen am" aller Bewertungen, "" ohne Datum.
export const zuletztGesehen = (t) => (t.sichtungen || []).reduce((d, s) => (s.datum > d ? s.datum : d), "");

// wert: wonach "Beste/Schlechteste" geht (mit Kategorien-Filter deren Note)
export function sortiereTitel(liste, modus, wert = gesamtWertung) {
  const l = liste.slice();
  if (modus === "wertung-ab" || modus === "wertung-auf") {
    const f = modus === "wertung-ab" ? -1 : 1;
    return l.sort((a, b) => {
      const x = wert(a), y = wert(b);
      if (x === null && y === null) return name(a, b);
      if (x === null) return 1;
      if (y === null) return -1;
      return (x - y) * f || name(a, b);
    });
  }
  if (modus === "neu") return l.sort((a, b) => String(b.hinzugefuegt || "").localeCompare(String(a.hinzugefuegt || "")) || name(a, b));
  if (modus === "gesehen") return l.sort((a, b) => zuletztGesehen(b).localeCompare(zuletztGesehen(a)) || name(a, b));
  return l.sort(name);
}

export function formatWertung(w) {
  if (w === null || w === undefined) return "–";
  const r = Math.round(w * 10) / 10;
  return Number.isInteger(r) ? String(r) : r.toFixed(1).replace(".", ",");
}
