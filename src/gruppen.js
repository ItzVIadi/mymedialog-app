// Ordner fuer zusammengehoerige Titel (Staffeln, Filme, Ableger). Jeder Titel bleibt ein eigener Eintrag mit t.gruppe;
// zustand.gruppen[id] merkt sich ALLE bekannten Teile, auch die (noch) nicht hinzugefuegten.
import { newTitel, gesamtWertung, setzeGeplant } from "./model.js";

export const teilId = (x) => x.quelle + ":" + x.quelleId;

export function ordnerWertung(titel) {
  const w = titel.map(gesamtWertung).filter((x) => x !== null);
  return w.length ? w.reduce((a, b) => a + b, 0) / w.length : null;
}

// Aus einer sortierten Titelliste: Titel desselben Ordners werden zu einem Eintrag an der Stelle des ersten.
export function gruppiere(liste, gruppen) {
  const aus = [], ordner = new Map();
  for (const t of liste) {
    const g = t.gruppe && gruppen && gruppen[t.gruppe];
    if (!g) { aus.push({ typ: "titel", t }); continue; }
    if (!ordner.has(t.gruppe)) { const e = { typ: "ordner", id: t.gruppe, name: g.name, titel: [], teile: g.teile.length }; ordner.set(t.gruppe, e); aus.push(e); }
    ordner.get(t.gruppe).titel.push(t);
  }
  for (const e of ordner.values()) {
    e.gesamt = ordnerWertung(e.titel);
    // Gezeigt wird der zuerst erschienene Teil; bei gleichem Jahr zaehlt die Reihenfolge im Ordner.
    const platz = gruppen[e.id].teile.map(teilId);
    e.erster = e.titel.slice().sort((a, b) => (a.jahr || 9999) - (b.jahr || 9999) || platz.indexOf(teilId(a)) - platz.indexOf(teilId(b)))[0];
  }
  return aus;
}

// Ordner nach der eigenen Wertung bzw. dem eigenen Namen einsortieren, nicht nach dem besten Teil. "neu" bleibt wie die Liste kam.
export function sortiereEintraege(eintraege, modus) {
  const name = (e) => (e.typ === "ordner" ? e.name : e.t.titel);
  const wert = (e) => (e.typ === "ordner" ? e.gesamt : gesamtWertung(e.t));
  const nachName = (a, b) => name(a).localeCompare(name(b), "de");
  if (modus === "az") return eintraege.slice().sort(nachName);
  if (modus !== "wertung-ab" && modus !== "wertung-auf") return eintraege;
  const f = modus === "wertung-ab" ? -1 : 1;
  return eintraege.slice().sort((a, b) => {
    const x = wert(a), y = wert(b);
    if (x === null || y === null) return x === y ? nachName(a, b) : x === null ? 1 : -1;
    return (x - y) * f || nachName(a, b);
  });
}

export function gruppeVon(zustand, id) {
  for (const [gid, g] of Object.entries(zustand.gruppen || {})) if (g.teile.some((x) => teilId(x) === id)) return gid;
  return null;
}

// Ordner speichern. auswahl: { teilId: "gesehen" | "geplant" } fuer neu anzulegende Teile. Vorhandene Titel kommen in den Ordner.
export function merkeBundle(bib, bundle, auswahl = {}) {
  const z = bib.zustand;
  z.gruppen = z.gruppen || {};
  z.gruppen[bundle.id] = { name: bundle.name, teile: bundle.teile };
  for (const teil of bundle.teile) {
    const id = teilId(teil);
    if (Object.hasOwn(z.titel, id)) { z.titel[id].gruppe = bundle.id; continue; }
    if (!auswahl[id]) continue;
    const t = newTitel(teil);
    setzeGeplant(t, auswahl[id] === "geplant");
    t.gruppe = bundle.id;
    bib.titelHinzufuegen(t);
  }
}

export function loeseOrdner(zustand, gid) {
  for (const t of Object.values(zustand.titel)) if (t.gruppe === gid) delete t.gruppe;
  delete (zustand.gruppen || {})[gid];
}
