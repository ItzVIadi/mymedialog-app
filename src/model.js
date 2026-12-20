import { normalisiereGenres } from "./genres.js";

export const ARTEN_LISTE = ["anime", "serie", "film", "manga", "buch", "spiel", "sonstiges"];

function zufallsId() {
  return globalThis.crypto && globalThis.crypto.randomUUID ? globalThis.crypto.randomUUID().slice(0, 12) : Math.random().toString(36).slice(2, 14);
}

export function newTitel(o) {
  if (typeof o.art !== "string" || !/^[a-z0-9-]{1,30}$/.test(o.art)) throw new Error("Ungueltige Art: " + o.art);
  if (!o.titel || !String(o.titel).trim()) throw new Error("Titel fehlt");
  const quelle = o.quelle || "eigen";
  const quelleId = o.quelleId !== undefined && o.quelleId !== null ? String(o.quelleId) : zufallsId();
  return {
    id: quelle + ":" + quelleId, quelle, quelleId,
    titel: String(o.titel).trim(), titelAlt: o.titelAlt || [], jahr: o.jahr || null, art: o.art,
    bild: o.bild || null, genres: normalisiereGenres(o.genres), eigeneGenres: [], sprachen: o.sprachen || [], sichtungen: [], hinzugefuegt: new Date().toISOString(),
  };
}

export function newSichtung(o) {
  return { id: zufallsId(), name: (o && o.name) || "", ton: (o && o.ton) || "", untertitel: (o && o.untertitel) || "", punkte: Object.assign({}, o && o.punkte), notiz: (o && o.notiz) || "", datum: (o && o.datum) || new Date().toISOString().slice(0, 10) };
}

export function setPunkt(sichtung, kategorieId, wert) {
  if (typeof wert !== "number" || !Number.isInteger(wert) || wert < 0 || wert > 10) throw new Error("Punkte muessen eine ganze Zahl von 0 bis 10 sein");
  sichtung.punkte[kategorieId] = wert;
}

export function durchschnitt(sichtung) {
  const v = Object.values(sichtung.punkte || {});
  return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null;
}

// "Noch anschauen": Titel, den man erst spaeter sehen will. Nur ein Merker, keine Wertung; eine Sichtung hebt ihn auf.
export const istGeplant = (t) => t.geplant === true;
export function setzeGeplant(t, wert) { if (wert) t.geplant = true; else delete t.geplant; }

// Mittelwert aller Sichtungs-Durchschnitte eines Titels, null wenn nichts bewertet ist.
export function gesamtWertung(titel) {
  const w = (titel.sichtungen || []).map(durchschnitt).filter((x) => x !== null);
  return w.length ? w.reduce((a, b) => a + b, 0) / w.length : null;
}

// Aus wie vielen Kategorien der Mittelwert eines Titels berechnet ist ({min,max} ueber alle bewerteten Sichtungen), sonst null.
export function kategorienSpanne(titel) {
  const n = (titel.sichtungen || []).map((x) => Object.keys(x.punkte || {}).length).filter((k) => k > 0);
  return n.length ? { min: Math.min(...n), max: Math.max(...n) } : null;
}
export const spanneText = (sp) => (sp ? "aus " + (sp.min === sp.max ? sp.min : sp.min + "–" + sp.max) + (sp.max === 1 ? " Kategorie" : " Kategorien") : "");
