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

// Heutiges Datum nach der Uhr des Geraets (toISOString waere UTC: kurz nach Mitternacht noch der Vortag).
export function heuteLokal(d = new Date()) {
  const z = (n) => String(n).padStart(2, "0");
  return d.getFullYear() + "-" + z(d.getMonth() + 1) + "-" + z(d.getDate());
}

export function newSichtung(o) {
  return { id: zufallsId(), name: (o && o.name) || "", ton: (o && o.ton) || "", untertitel: (o && o.untertitel) || "", punkte: Object.assign({}, o && o.punkte), notiz: (o && o.notiz) || "", datum: (o && o.datum) || heuteLokal() };
}

export function setPunkt(sichtung, kategorieId, wert) {
  if (typeof wert !== "number" || !Number.isInteger(wert) || wert < 0 || wert > 10) throw new Error("Punkte muessen eine ganze Zahl von 0 bis 10 sein");
  sichtung.punkte[kategorieId] = wert;
}

// Allgemeine Note (seit 0.18.0 fuer Bewertung, Staffel und Folge): liegt wie eine Kategorie in "punkte" (reist so beim Sichern und Teilen mit). Ist sie gesetzt, gilt genau sie;
// Kategorien, Staffeln und Folgen darunter zaehlen dann nirgends mit. Die Kennung kann keine eigene Kategorie bekommen (slug beginnt nie mit "-").
// Wer auf einzelne Punkte umschaltet, behaelt sie als "ruht" (0 bis 10) am selben Objekt; beide Seiten sind nie gleichzeitig gueltig.
export const GESAMT = "-gesamt";
export const hatGesamt = (sichtung) => Object.hasOwn((sichtung && sichtung.punkte) || {}, GESAMT);

// Nur was gerade zaehlt: die allgemeine Note allein oder die einzelnen Noten.
export const geltend = (punkte) => (hatGesamt({ punkte }) ? { [GESAMT]: punkte[GESAMT] } : punkte || {});
// Schaltet eine Bewertung, Staffel oder Folge um; nichts geht verloren.
export function stelleUm(o, allgemein) {
  if (allgemein) { if (o.ruht !== undefined) { o.punkte[GESAMT] = o.ruht; delete o.ruht; } }
  else if (hatGesamt(o)) { o.ruht = o.punkte[GESAMT]; delete o.punkte[GESAMT]; }
}

const mittel = (liste) => (liste.length ? liste.reduce((a, b) => a + b, 0) / liste.length : null);
export const punkteMittel = (punkte) => mittel(Object.values(geltend(punkte)));

export const folgenMittel = (staffel) => mittel((staffel.folgen || []).map((f) => punkteMittel(f.punkte)).filter((x) => x !== null));

// Staffel: ihre eigene Bewertung und das Mittel ihrer Folgen zaehlen gleich viel (null, wenn nichts bewertet ist). Allgemein bewertet: nur diese Note.
export function staffelWert(staffel) {
  if (hatGesamt(staffel)) return staffel.punkte[GESAMT];
  const teile = [punkteMittel(staffel.punkte), folgenMittel(staffel)].filter((x) => x !== null);
  return mittel(teile);
}

// Bewertung: der Gesamteindruck (eigene Kategorien) und jede bewertete Staffel zaehlen je gleich viel.
export function durchschnitt(sichtung) {
  if (hatGesamt(sichtung)) return sichtung.punkte[GESAMT];
  const teile = [punkteMittel(sichtung.punkte), ...(sichtung.staffeln || []).map(staffelWert)].filter((x) => x !== null);
  return mittel(teile);
}

export function staffelFinden(sichtung, nr, anlegen, name) {
  let st = (sichtung.staffeln || []).find((x) => x.nr === nr) || null;
  if (!st && anlegen) { st = { id: zufallsId(), nr, name: name || "", punkte: {}, folgen: [] }; (sichtung.staffeln = sichtung.staffeln || []).push(st); sichtung.staffeln.sort((a, b) => a.nr - b.nr); }
  return st;
}
export function folgeFinden(staffel, nr, anlegen, name) {
  let f = staffel.folgen.find((x) => x.nr === nr) || null;
  if (!f && anlegen) { f = { id: zufallsId(), nr, name: name || "", punkte: {} }; staffel.folgen.push(f); staffel.folgen.sort((a, b) => a.nr - b.nr); }
  return f;
}
export function staffelEntfernen(sichtung, staffel) { sichtung.staffeln = (sichtung.staffeln || []).filter((x) => x !== staffel); }

// Name und Jahr eines Titels nachtraeglich aendern (Jahr leer = keines).
export function aendereTitel(t, { titel, jahr }) {
  const name = String(titel || "").trim();
  if (!name || name.length > 200) throw new Error("Bitte einen Namen mit 1 bis 200 Zeichen eingeben.");
  const s = String(jahr ?? "").trim();
  if (s && (!/^\d{4}$/.test(s) || Number(s) < 1850 || Number(s) > new Date().getFullYear() + 5)) throw new Error("Das Jahr muss eine vierstellige Zahl sein, z. B. 2019.");
  t.titel = name; t.jahr = s ? Number(s) : null;
}

// "2026-12-21" -> "21.12.2026" (anderes bleibt, wie es ist).
export const datumText = (d) => String(d || "").replace(/^(\d{4})-(\d{2})-(\d{2})$/, "$3.$2.$1");

// "Noch anschauen": Titel, den man erst spaeter sehen will. Nur ein Merker, keine Wertung; eine Bewertung hebt ihn auf.
export const istGeplant = (t) => t.geplant === true;
export function setzeGeplant(t, wert) { if (wert) { t.geplant = true; delete t.status; } else delete t.geplant; } // weitere Status: src/status.js

// Mittelwert aller Bewertungs-Durchschnitte eines Titels, null wenn nichts bewertet ist.
export function gesamtWertung(titel) {
  const w = (titel.sichtungen || []).map(durchschnitt).filter((x) => x !== null);
  return w.length ? w.reduce((a, b) => a + b, 0) / w.length : null;
}

// Aus wie vielen Kategorien der Mittelwert eines Titels berechnet ist ({min,max} ueber alle bewerteten Bewertungen), sonst null.
export function kategorienSpanne(titel) {
  const n = (titel.sichtungen || []).filter((x) => !hatGesamt(x)).map((x) => Object.keys(x.punkte || {}).length).filter((k) => k > 0);
  return n.length ? { min: Math.min(...n), max: Math.max(...n) } : null;
}
// Woher die Wertung eines Titels kommt, fuer Titelseite und Hinweise ("" ohne Wertung).
export function woraus(titel) {
  const s = (titel.sichtungen || []).filter((x) => durchschnitt(x) !== null), sp = spanneText(kategorienSpanne(titel));
  if (!s.length) return "";
  if (s.length > 1) return "Mittelwert aller Bewertungen" + (sp && !s.some(hatGesamt) ? ", " + sp : "");
  return hatGesamt(s[0]) ? "allgemein bewertet" : sp ? "Mittelwert " + sp : "Mittelwert der Staffeln und Folgen";
}
export const spanneText = (sp) => (sp ? "aus " + (sp.min === sp.max ? sp.min : sp.min + "–" + sp.max) + (sp.max === 1 ? " Note" : " Noten") : "");
