// Filter der Bibliothek: Erscheinungsjahr, Wertung, Favoriten und die Suche in Namen und Notizen.
import { gesamtWertung } from "./model.js";
import { passtZuSuche } from "./suchtext.js";
import { haeufigkeit, istGenreId, kategorieName } from "./categories.js";
import { GESAMT, geltend, hatGesamt } from "./model.js";

// Note je Kategorie eines Titels: Mittelwert seiner Bewertungen; wo sie nur in Staffeln oder Folgen steht, deren Mittelwert.
export function kategorieNote(t, id) {
  const mittel = (l) => (l.length ? l.reduce((a, b) => a + b, 0) / l.length : null);
  const aus = (x) => { const p = geltend(x.punkte); return id in p ? [p[id]] : []; };
  return mittel((t.sichtungen || []).map((s) => mittel(aus(s)) ?? (hatGesamt(s) ? null : mittel((s.staffeln || []).flatMap((st) => [st, ...(hatGesamt(st) ? [] : st.folgen || [])]).flatMap(aus)))).filter((w) => w !== null));
}
// Mittelwert der gewaehlten Kategorien, null ohne eine davon.
export function auswahlNote(t, ids) { const w = ids.map((id) => kategorieNote(t, id)).filter((x) => x !== null); return w.length ? w.reduce((a, b) => a + b, 0) / w.length : null; }
// Was in dieser Liste benotet ist (ohne Genres), meistbenutzte zuerst.
export function kategorieAuswahl(titel, liste) {
  return [...haeufigkeit(titel, true)].filter(([id]) => id !== GESAMT && !istGenreId(liste, id)).map(([id, anzahl]) => ({ id, name: kategorieName(liste, id), anzahl }))
    .sort((a, b) => b.anzahl - a.anzahl || a.name.localeCompare(b.name, "de"));
}

const jahrVon = (t) => { const n = parseInt(t.jahr, 10); return Number.isInteger(n) ? n : null; };
const zehnt = (j) => Math.floor(j / 10) * 10 + "er";

export const WERTUNGEN = [["", "Alle Wertungen"], ["9", "ab 9"], ["8", "ab 8"], ["7", "ab 7"], ["6", "ab 6"], ["5", "ab 5"], ["unter5", "unter 5"], ["ohne", "Nicht bewertet"]];

// Was in dieser Liste vorkommt, neueste zuerst.
export function jahrWahl(titel) {
  const j = [...new Set(titel.map(jahrVon))], jahre = j.filter((x) => x !== null).sort((a, b) => b - a);
  return { jahrzehnte: [...new Set(jahre.map(zehnt))], jahre: jahre.map(String), ohne: j.includes(null) };
}

export function passtZuFilter(t, { jahr = "", wertung = "", favorit = false, kategorien = [], katModus = "alle" } = {}) {
  if (favorit && t.favorit !== true) return false;
  if (jahr) {
    const j = jahrVon(t);
    if (jahr === "ohne" ? j !== null : j === null || (String(j) !== jahr && zehnt(j) !== jahr)) return false;
  }
  // Mit gewaehlten Kategorien gilt die Wertung fuer sie: "Story" + "ab 8" = Story mindestens 8, "Nicht bewertet" = noch ohne Story-Note.
  if (kategorien.length) {
    const hat = kategorien.map((id) => kategorieNote(t, id) !== null), da = katModus === "eines" ? hat.some(Boolean) : hat.every(Boolean);
    if (wertung === "ohne") return !da;
    if (!da) return false;
  }
  if (wertung) {
    const w = kategorien.length ? auswahlNote(t, kategorien) : gesamtWertung(t);
    if (wertung === "ohne") return w === null;
    if (w === null) return false;
    return wertung === "unter5" ? w < 5 : w >= Number(wertung);
  }
  return true;
}

const notizen = (t) => (t.sichtungen || []).flatMap((s) => [s, ...(s.staffeln || []).flatMap((st) => [st, ...(st.folgen || [])])]).map((x) => x.notiz).filter(Boolean);
// "name", "notiz" oder "" (kein Treffer). Notizen erst ab 3 Zeichen, sonst passt fast jede.
export function suchTreffer(t, q, ordnerName = "") {
  if ([t.titel, ordnerName].concat(t.titelAlt || []).some((n) => passtZuSuche(n, q))) return "name";
  return String(q).trim().length >= 3 && notizen(t).some((n) => passtZuSuche(n, q)) ? "notiz" : "";
}
