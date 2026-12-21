import { heuteLokal } from "./model.js";
// Erinnerung an die Sicherungsdatei: Die Bibliothek liegt nur auf dem Geraet. Fragt nach, wenn viel Neues dazugekommen ist.
// letzte = { zeit: ISO, titel, sichtungen } (Stand bei der letzten Sicherung) oder null; spaeterBis = ISO-Zeit oder null.
export function zaehleStand(zustand) {
  const liste = Object.values((zustand && zustand.titel) || {});
  return { titel: liste.length, sichtungen: liste.reduce((n, t) => n + ((t.sichtungen || []).length), 0) };
}

const AB_TITELN_NIE_GESICHERT = 5;
const AB_AENDERUNGEN = 10;
const AB_TAGEN = 7;

// iPhone/iPad (auch iPad mit Mac-Kennung): Der Speicher der Web-App ist dort nicht garantiert, deshalb frueher erinnern.
export function istIosGeraet(nav) {
  if (!nav) return false;
  const ua = String(nav.userAgent || ""), p = String(nav.platform || "");
  return /iPhone|iPad|iPod/.test(ua) || /iPhone|iPad|iPod/.test(p) || (p === "MacIntel" && nav.maxTouchPoints > 1);
}

// Bibliothek ist leer, obwohl sie frueher Titel hatte (merk = { titel, zeit } vom letzten Stand mit Titeln).
export function datenVerloren(zustand, merk) {
  return zaehleStand(zustand).titel === 0 && !!merk && Number.isInteger(merk.titel) && merk.titel > 0;
}

export function sicherungFaellig(zustand, letzte, spaeterBis = null, jetzt = Date.now(), streng = false) {
  const stand = zaehleStand(zustand);
  if (!stand.titel) return { faellig: false, aenderungen: 0 };
  if (spaeterBis && Date.parse(spaeterBis) > jetzt) return { faellig: false, aenderungen: 0 };
  if (!letzte) return { faellig: stand.titel >= (streng ? 1 : AB_TITELN_NIE_GESICHERT), aenderungen: stand.titel, nieGesichert: true };
  const aenderungen = Math.abs(stand.titel - letzte.titel) + Math.abs(stand.sichtungen - letzte.sichtungen);
  const t = Date.parse(letzte.zeit);
  const tage = Number.isFinite(t) ? (jetzt - t) / 864e5 : Infinity;
  return { faellig: aenderungen >= (streng ? 5 : AB_AENDERUNGEN) || (aenderungen > 0 && tage >= AB_TAGEN), aenderungen, tage };
}

// Wohin die Sicherungsdatei geht. "dialog" = Speichern-unter-Fenster der Android-App, "teilen" = iOS-Menue mit "In Dateien sichern".
export function sicherungsWeg({ nativ, ios, kannTeilen }) {
  if (nativ) return "dialog";
  return ios && kannTeilen ? "teilen" : "download";
}

// Dateiname der Sicherung. iPhone/iPad: immer derselbe, damit "In Dateien sichern" die alte Datei ersetzt, statt immer neue zu sammeln.
export function dateiName({ ios, datum }) {
  return ios ? "MyMedialog-Sicherung.json" : "mymedialog-" + heuteLokal(datum) + ".json";
}
