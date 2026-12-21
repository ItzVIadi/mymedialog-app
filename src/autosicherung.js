import { FORMATE } from "./exportimport.js";
// Reine Logik der automatischen Sicherung (Ordner auf dem Geraet und Verlauf in der App).

// Ein Dateiplatz je Wochentag (1 = Montag): sieben Tage Rueckblick, und ein abgebrochener Schreibvorgang trifft nur den heutigen.
export const autoName = (datum) => "mymedialog-auto-" + (datum.getDay() || 7) + ".json";

export const lohntSich = (zustand) => Object.keys((zustand && zustand.titel) || {}).length > 0;

// Aus den Dateien des Ordners die juengste lesbare Sicherung waehlen.
export function neuesteSicherung(dateien) {
  let beste = null, zeit = "";
  for (const d of dateien || []) {
    try {
      const o = JSON.parse(d.data);
      if (o && FORMATE.includes(o.format) && o.zustand && String(o.exportiertAm) > zeit) { beste = d; zeit = String(o.exportiertAm); }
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
