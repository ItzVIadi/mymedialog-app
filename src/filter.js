// Filter der Bibliothek: Erscheinungsjahr, Wertung, Favoriten und die Suche in Namen und Notizen.
import { gesamtWertung } from "./model.js";
import { passtZuSuche } from "./suchtext.js";

const jahrVon = (t) => { const n = parseInt(t.jahr, 10); return Number.isInteger(n) ? n : null; };
const zehnt = (j) => Math.floor(j / 10) * 10 + "er";

export const WERTUNGEN = [["", "Alle Wertungen"], ["9", "ab 9"], ["8", "ab 8"], ["7", "ab 7"], ["6", "ab 6"], ["5", "ab 5"], ["unter5", "unter 5"], ["ohne", "Nicht bewertet"]];

// Was in dieser Liste vorkommt, neueste zuerst.
export function jahrWahl(titel) {
  const j = [...new Set(titel.map(jahrVon))], jahre = j.filter((x) => x !== null).sort((a, b) => b - a);
  return { jahrzehnte: [...new Set(jahre.map(zehnt))], jahre: jahre.map(String), ohne: j.includes(null) };
}

export function passtZuFilter(t, { jahr = "", wertung = "", favorit = false } = {}) {
  if (favorit && t.favorit !== true) return false;
  if (jahr) {
    const j = jahrVon(t);
    if (jahr === "ohne" ? j !== null : j === null || (String(j) !== jahr && zehnt(j) !== jahr)) return false;
  }
  if (wertung) {
    const w = gesamtWertung(t);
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
