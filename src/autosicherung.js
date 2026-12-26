import { FORMATE } from "./exportimport.js";
// Reine Logik der automatischen Sicherung (Ordner auf dem Geraet und Verlauf in der App).

// Hoechstens zwei Dateien (Nutzerwunsch): der neueste Stand und einer, der etwa eine Woche alt ist. Beide werden immer ersetzt.
export const DATEI = "MyMedialog-Sicherung.json", VORHER = "MyMedialog-Sicherung-vorher.json";
export const istTagesdatei = (name) => /^mymedialog-auto-[1-7]\.json$/.test(name); // so hiessen sie bis 0.15.10
export const VORHER_TAGE = 7;
// Ist die aeltere Datei wieder dran? `zuletzt` = ISO-Zeit, wann sie geschrieben wurde
export const vorherFaellig = (zuletzt, jetzt = Date.now()) => !(jetzt - Date.parse(zuletzt || "") < VORHER_TAGE * 864e5);

export const lohntSich = (zustand) => Object.keys((zustand && zustand.titel) || {}).length > 0;

// Aus den Dateien des Ordners die juengste lesbare Sicherung waehlen.
export function neuesteSicherung(dateien) {
  let beste = null, zeit = "";
  for (const d of dateien || []) {
    try {
      const o = JSON.parse(d.data);
      if (o && FORMATE.includes(o.format) && (o.zustand || o.daten) && String(o.exportiertAm) > zeit) { beste = d; zeit = String(o.exportiertAm); }
    } catch (_) { /* beschaedigte Datei: ueberspringen */ }
  }
  return beste;
}

export function buendler(schreibe, ms) {
  let uhr = null;
  const los = () => { uhr = null; return schreibe(); };
  return {
    plane() { clearTimeout(uhr); uhr = setTimeout(los, ms); },
    sofort() { if (uhr === null) return Promise.resolve(); clearTimeout(uhr); return Promise.resolve(los()); },
  };
}
