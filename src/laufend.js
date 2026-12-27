// Bewertung, die waehrend "Schaue gerade" entsteht (s.laufend): Es gibt davon hoechstens eine je Titel. "Fertig" oeffnet genau sie wieder.
// Dazu, wie viele Staffeln und Folgen ein Titel hat: t.folgenPlan = { "1": 12, "2": 0 } (Nummer der Staffel -> Folgen, 0 = unbekannt), nur was von Hand gesetzt ist.
const nurFolgen = (s) => s.laufend !== false && !Object.keys(s.punkte || {}).length && s.ruht === undefined && !s.notiz && (s.staffeln || []).length > 0;

// Bis 0.18.0 gab es den Merker nicht: Hat die letzte Bewertung nur Noten fuer Folgen und Staffeln, ist es die angefangene.
export function laufendeVon(t) {
  const l = t.sichtungen || [], letzte = l[l.length - 1];
  return l.find((s) => s.laufend === true) || (letzte && nurFolgen(letzte) ? letzte : null);
}

// Zu Ende bewertet: der Merker faellt weg. false bleibt stehen, wo sie sonst weiter wie eine angefangene aussaehe.
export function schliesseAb(s) { delete s.laufend; if (nurFolgen(s)) s.laufend = false; }

export const HOECHSTENS_STAFFELN = 200, HOECHSTENS_FOLGEN = 10000;
export function planOk(p) {
  if (p === undefined) return {};
  const e = p && typeof p === "object" && !Array.isArray(p) ? Object.entries(p) : null;
  if (!e || e.length > HOECHSTENS_STAFFELN + 1 || !e.every(([k, v]) => /^\d{1,5}$/.test(k) && Number.isInteger(v) && v >= 0 && v <= HOECHSTENS_FOLGEN)) throw new Error("Ungültige Folgenzahl");
  return e.length ? { folgenPlan: Object.fromEntries(e) } : {};
}
const setze = (t, p) => { if (Object.keys(p).length) t.folgenPlan = p; else delete t.folgenPlan; };
// Staffeln 1 bis n gibt es; was darueber von Hand gesetzt war, faellt weg.
export function setzeStaffelZahl(t, n) {
  const p = {}; for (const [k, v] of Object.entries(t.folgenPlan || {})) if (Number(k) <= n) p[k] = v;
  for (let i = 1; i <= n; i++) if (!(i in p)) p[i] = 0;
  setze(t, p);
}
export function setzeFolgenZahl(t, nr, n) { setze(t, { ...t.folgenPlan, [nr]: n }); }

// Welche Staffel und Folge ist die n-te des ganzen Titels? staffeln: [{ nr, anzahl }], anzahl 0 = unbekannt.
export function folgeOrt(staffeln, n) {
  const l = staffeln.filter((s) => s.nr > 0).sort((a, b) => a.nr - b.nr);
  let rest = Math.max(1, n);
  for (const s of l) { if (!s.anzahl || rest <= s.anzahl || s === l[l.length - 1]) return { nr: s.nr, folge: rest }; rest -= s.anzahl; }
  return { nr: 1, folge: rest };
}
