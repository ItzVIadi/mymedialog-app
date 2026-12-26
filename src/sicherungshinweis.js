import { heuteLokal } from "./model.js";
import { basisName } from "./autosicherung.js";
// Erinnerung an die Sicherungsdatei: Die Bibliothek liegt nur auf dem Geraet. Fragt nach, wenn viel Neues dazugekommen ist.
// letzte = { zeit: ISO, titel, sichtungen, stempel } (Stand bei der letzten Sicherung) oder null; spaeterBis = ISO-Zeit oder null.
export function zaehleStand(zustand) {
  const liste = Object.values((zustand && zustand.titel) || {});
  return { titel: liste.length, sichtungen: liste.reduce((n, t) => n + ((t.sichtungen || []).length), 0) };
}

// Kurzer Fingerabdruck je Titel und Ordner, damit auch geaenderte Noten und Notizen als Aenderung zaehlen.
function kurzwert(s) {
  let a = 0xdeadbeef, b = 0x41c6ce57;
  for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); a = Math.imul(a ^ c, 2654435761); b = Math.imul(b ^ c, 1597334677); }
  return (a >>> 0).toString(36) + (b >>> 0).toString(36);
}
export function stempel(zustand) {
  const aus = {}, bild = (b) => (b ? b.length + b.slice(-40) : ""); // grosse Bilder nicht ganz durchrechnen
  for (const [id, t] of Object.entries((zustand && zustand.titel) || {})) aus[id] = kurzwert(JSON.stringify({ ...t, bild: bild(t.bild) }));
  for (const [id, g] of Object.entries((zustand && zustand.gruppen) || {})) aus["ordner " + id] = kurzwert(JSON.stringify({ ...g, bild: bild(g.bild) }));
  return aus;
}
function verschieden(a, b) { let n = 0; for (const k of new Set(Object.keys(a).concat(Object.keys(b)))) if (a[k] !== b[k]) n++; return n; }

const AB_TITELN_NIE_GESICHERT = 5;
const AB_AENDERUNGEN = 10;
const AB_TAGEN = 7;
const AB_TAGEN_IOS = 1;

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

// Wie viele Aenderungen stecken noch in keiner Sicherungsdatei? (nie gesichert: alle Titel)
export function offeneAenderungen(zustand, letzte) {
  const stand = zaehleStand(zustand);
  if (!letzte) return stand.titel;
  const neue = Math.abs(stand.titel - letzte.titel) + Math.abs(stand.sichtungen - letzte.sichtungen);
  return letzte.stempel && typeof letzte.stempel === "object" ? Math.max(neue, verschieden(letzte.stempel, stempel(zustand))) : neue;
}

export function sicherungFaellig(zustand, letzte, spaeterBis = null, jetzt = Date.now(), streng = false) {
  const stand = zaehleStand(zustand);
  if (!stand.titel) return { faellig: false, aenderungen: 0 };
  if (spaeterBis && Date.parse(spaeterBis) > jetzt) return { faellig: false, aenderungen: 0 };
  if (!letzte) return { faellig: stand.titel >= (streng ? 1 : AB_TITELN_NIE_GESICHERT), aenderungen: stand.titel, nieGesichert: true };
  const aenderungen = offeneAenderungen(zustand, letzte);
  const t = Date.parse(letzte.zeit);
  const tage = Number.isFinite(t) ? (jetzt - t) / 864e5 : Infinity;
  return { faellig: aenderungen >= (streng ? 5 : AB_AENDERUNGEN) || (aenderungen > 0 && tage >= (streng ? AB_TAGEN_IOS : AB_TAGEN)), aenderungen, tage };
}

// Wohin die Sicherungsdatei geht. "dialog" = Speichern-unter-Fenster der Android-App, "teilen" = iOS-Menue mit "In Dateien sichern".
export function sicherungsWeg({ nativ, ios, kannTeilen }) {
  if (nativ) return "dialog";
  return ios && kannTeilen ? "teilen" : "download";
}

// Vermerk "zuletzt gesichert" lesen. Bis 0.12.2 kam im Browser ("download") nie eine Datei an, vermerkt wurde sie trotzdem:
// solche Vermerke (ohne `datei`) zaehlen nicht, damit die Erinnerung wiederkommt.
export function gueltigerVermerk(o, weg) {
  if (!o || typeof o.zeit !== "string") return null;
  return weg === "download" && !o.datei ? null : o;
}

// Darf die gemerkte Sicherungsdatei (Android-App) einfach ersetzt werden? Ohne Vermerk neu waehlen lassen;
// sind deutlich weniger Titel da als in der Datei, erst fragen: sonst ersetzt eine fast leere Bibliothek die volle Sicherung.
export function wieErsetzen(letzte, titel) {
  if (!letzte) return "dialog";
  return titel < letzte.titel * 0.8 ? "frage" : "ersetzen";
}

// Darf die Automatik die ausgewaehlte Datei ohne Rueckfrage ersetzen? Ein paar geloeschte Titel sind normal, ein grosser Verlust nicht.
export function darfVonSelbst(letzte, titel) {
  return !!letzte && (titel >= letzte.titel * 0.8 || letzte.titel - titel < 5);
}

// Dateiname der Sicherung. Android-App und iPhone/iPad: immer derselbe, damit "In Dateien sichern" die alte Datei ersetzt, statt immer neue zu sammeln.
export function dateiName({ ios, nativ, datum, name }) {
  return basisName(name) + (ios || nativ ? "" : "-" + heuteLokal(datum)) + ".json";
}
