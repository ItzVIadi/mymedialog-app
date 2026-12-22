import { gesamtWertung } from "./model.js";
import { teilbar } from "./status.js";

// Welche Titel ins Paket kommen. null = alle.
export function auswahlIds(zustand, { modus, art, anzahl } = {}) {
  const titel = Object.values(zustand.titel);
  if (modus === "art") return titel.filter((t) => t.art === art && teilbar(t)).map((t) => t.id);
  if (modus === "beste") {
    const n = Number.isInteger(+anzahl) && +anzahl > 0 ? +anzahl : 20;
    return titel.map((t) => [t, gesamtWertung(t)]).filter(([, w]) => w !== null)
      .sort((a, b) => b[1] - a[1] || a[0].titel?.localeCompare?.(b[0].titel, "de") || 0).slice(0, n).map(([t]) => t.id);
  }
  return null;
}

// So viele Titel landen wirklich im Paket ("Noch anschauen" bleibt privat). ids null = alle.
export const anzahlGeteilt = (zustand, ids) => { const nur = ids && new Set(ids); return Object.values(zustand.titel).filter((t) => teilbar(t) && (!nur || nur.has(t.id))).length; };

// Welche Wege passen zur Laenge des Link-Textes (Zeichen)?
export function empfehlung(laenge) {
  return { qr: laenge <= 1200, link: laenge <= 4000 ? "sicher" : laenge <= 30000 ? "meist" : "nein", datei: true };
}

export const linkAus = (adresse, text) => adresse.split("#")[0] + "#p=" + text;

export function paketAusHash(hash) {
  const m = /^#p=([A-Za-z0-9_-]+)$/.exec(hash || "");
  return m ? m[1] : null;
}

// Text fuer den Dialog, wenn ein schon gespeichertes Profil ersetzt werden soll (Schutz vor untergeschobenen Paketen mit fremder Profil-ID).
export function aktualisierungsText(alt, neu) {
  const n = Object.keys(neu.titel).length;
  const warnung = (alt.name || "") !== (neu.name || "");
  const datum = alt.importiertAm ? " (gespeichert am " + alt.importiertAm.slice(0, 10).split("-").reverse().join(".") + ")" : "";
  return { warnung, text: "Gespeichert ist: „" + alt.name + "“ mit " + alt.titelAnzahl + " Titeln" + datum + ". Neu im Paket: „" + (neu.name || "Ohne Namen") + "“ mit " + n + " Titeln." + (warnung ? " Der Name ist anders als bisher. Ersetze das Profil nur, wenn du dem Absender traust." : "") };
}

// Datei zum Weitergeben eines Profils.
export const PROFIL_DATEITYPEN = ".mymedialog,application/octet-stream";
export function profilDateiName(name) {
  return "mymedialog-" + (name || "profil").replace(/[^\p{L}\p{N}]+/gu, "-").toLowerCase() + ".mymedialog";
}
