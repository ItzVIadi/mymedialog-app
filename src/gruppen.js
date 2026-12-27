// Ordner fuer zusammengehoerige Titel (Staffeln, Filme, Ableger). Jeder Titel bleibt ein eigener Eintrag mit t.gruppe;
// zustand.gruppen[id] merkt sich ALLE bekannten Teile, auch die (noch) nicht hinzugefuegten.
import { newTitel, gesamtWertung, setzeGeplant } from "./model.js";
import { staffelNr } from "./sources/folgen.js";
import { statusVon, setzeStatus } from "./status.js";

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
    if (!ordner.has(t.gruppe)) { const e = { typ: "ordner", id: t.gruppe, name: g.name, titel: [], teile: (g.teile || []).length, bild: g.bild || null }; ordner.set(t.gruppe, e); aus.push(e); }
    ordner.get(t.gruppe).titel.push(t);
  }
  for (const e of ordner.values()) {
    e.gesamt = ordnerWertung(e.titel);
    // Gezeigt wird der zuerst erschienene Teil; bei gleichem Jahr zaehlt die Reihenfolge im Ordner.
    const platz = (gruppen[e.id].teile || []).map(teilId);
    e.anzahl = e.titel.filter((t) => platz.includes(teilId(t))).length;
    e.erster = e.titel.slice().sort((a, b) => (a.jahr || 9999) - (b.jahr || 9999) || platz.indexOf(teilId(a)) - platz.indexOf(teilId(b)))[0];
  }
  return aus;
}

// Kachel in der eigenen Bibliothek: Anzahl und Wertung zaehlen den ganzen Ordner, nicht nur die Titel des Reiters oder der Suche.
export function zaehleGanz(e, zustand) {
  const alle = Object.values(zustand.titel).filter((t) => t.gruppe === e.id);
  const platz = new Set(zustand.gruppen[e.id].teile.map(teilId));
  e.anzahl = alle.filter((t) => platz.has(teilId(t))).length;
  e.gesehen = alle.filter((t) => platz.has(teilId(t)) && statusVon(t) === "gesehen").length;
  e.gesamt = ordnerWertung(alle);
}

// Ordner nach der eigenen Wertung bzw. dem eigenen Namen einsortieren, nicht nach dem besten Teil. "neu" bleibt wie die Liste kam.
export function sortiereEintraege(eintraege, modus, wert = (e) => (e.typ === "ordner" ? e.gesamt : gesamtWertung(e.t))) {
  const name = (e) => (e.typ === "ordner" ? e.name : e.t.titel);
  const nachName = (a, b) => name(a).localeCompare(name(b), "de", { numeric: true });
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

// Ordner speichern. auswahl: { teilId: "gesehen" | "schaut" | "geplant" } fuer neu anzulegende Teile. Vorhandene Titel kommen in den Ordner.
export function merkeBundle(bib, bundle, auswahl = {}) {
  const z = bib.zustand;
  z.gruppen = z.gruppen || {};
  // Eigener Name, eigenes Bild und von Hand dazugelegte Titel bleiben, wenn die Reihe erneut gespeichert wird.
  const alt = z.gruppen[bundle.id];
  const bekannt = new Set(bundle.teile.map(teilId));
  z.gruppen[bundle.id] = { ...alt, name: alt ? alt.name : bundle.name, teile: bundle.teile.concat(((alt && alt.teile) || []).filter((x) => x.vonHand && !bekannt.has(teilId(x)))) };
  for (const teil of bundle.teile) {
    const id = teilId(teil);
    if (Object.hasOwn(z.titel, id)) { z.titel[id].gruppe = bundle.id; continue; }
    if (!auswahl[id]) continue;
    const t = newTitel(teil);
    t.gruppe = bundle.id;
    setzeStatus(z, t, auswahl[id]);
    bib.titelHinzufuegen(t);
  }
}

// Alle Titel eines Ordners in Erscheinungsreihenfolge; eine alte "ganze Serie" steht vorn.
export function mitglieder(zustand, gid) {
  const platz = (((zustand.gruppen || {})[gid] || {}).teile || []).map(teilId);
  return Object.values(zustand.titel).filter((t) => t.gruppe === gid).sort((a, b) => platz.indexOf(teilId(a)) - platz.indexOf(teilId(b)));
}

const bewertet = (st) => Object.keys(st.punkte || {}).length > 0 || st.ruht !== undefined || (st.folgen || []).length > 0 || !!st.notiz;
export const staffelnMitDaten = (t) => new Set((t.sichtungen || []).flatMap((s) => (s.staffeln || []).filter(bewertet).map((st) => st.nr)));

// Eine frueher als Ganzes gespeicherte Serie auf die Staffel-Titel ihres Ordners verteilen. Werte bleiben gleich;
// hat die alte Serie einen eigenen Gesamteindruck oder eine Notiz, bleibt sie zusaetzlich im Ordner.
export function uebernehmeSerie(bib, altId, bundle) {
  const z = bib.zustand, alt = z.titel[altId];
  if (!alt) return;
  for (const s of alt.sichtungen) {
    s.staffeln = (s.staffeln || []).filter((st) => {
      if (!bewertet(st)) return false;
      const teil = bundle.teile.find((x) => staffelNr(x) === st.nr);
      if (!teil) return true;
      const id = teilId(teil);
      if (!Object.hasOwn(z.titel, id)) bib.titelHinzufuegen(newTitel(teil));
      const ziel = z.titel[id];
      ziel.gruppe = bundle.id; setzeGeplant(ziel, false);
      if (alt.vorgemerkt) ziel.vorgemerkt = [...new Set((ziel.vorgemerkt || []).concat(alt.vorgemerkt))];
      const kopie = id + ":" + s.id;
      if (!ziel.sichtungen.some((x) => x.id === kopie)) ziel.sichtungen.push({ id: kopie, name: s.name, ton: s.ton, untertitel: s.untertitel, notiz: st.notiz || "", datum: s.datum, punkte: { ...st.punkte }, ...(st.ruht !== undefined ? { ruht: st.ruht } : {}),
        ...(st.folgen.length ? { staffeln: [{ id: st.id, nr: st.nr, name: st.name, punkte: {}, folgen: st.folgen }] } : {}) });
      return false;
    });
    if (!s.staffeln.length) delete s.staffeln;
  }
  alt.sichtungen = alt.sichtungen.filter((s) => Object.keys(s.punkte).length || s.ruht !== undefined || s.notiz || s.staffeln);
  if (alt.sichtungen.length) alt.gruppe = bundle.id;
  else bib.titelEntfernen(altId);
}

// Wie werden Folgen bewertet? null: Staffeln und Folgen wie bisher. {keine}: Film. {nr, anzahl}: der Titel ist selbst
// eine Staffel, also nur ihre Folgen. Schon eingetragene Daten mehrerer Staffeln bleiben in der alten Ansicht sichtbar.
export function folgenArt(zustand, t, staffeln = []) {
  if (staffeln.length > 1 || staffeln.some((s) => Object.keys(s.punkte || {}).length)) return null;
  const g = t.gruppe && (zustand.gruppen || {})[t.gruppe];
  const teil = g && g.teile.find((x) => teilId(x) === teilId(t));
  if (teil && teil.format === "MOVIE" && !staffeln.length) return { keine: true };
  const nr = staffelNr(t) ?? ((teil && (!teil.vonHand || t.quelle === "eigen")) || (t.quelle === "anilist" && t.art === "anime") ? 1 : null);
  return nr === null ? null : { nr: staffeln.length ? staffeln[0].nr : nr, anzahl: (teil && teil.folgen) || 0 };
}

// Einen Titel von Hand in einen Ordner legen (vorhandenen waehlen: gid, neuen anlegen: name). Gibt die Ordner-Kennung zurueck.
export function inOrdner(zustand, id, { gid, name } = {}) {
  const t = zustand.titel[id];
  zustand.gruppen = zustand.gruppen || {};
  if (!gid) {
    if (!String(name || "").trim()) throw new Error("Bitte einen Namen für den Ordner eingeben.");
    gid = "eigen-ordner:" + Math.random().toString(36).slice(2, 12);
    zustand.gruppen[gid] = { name: String(name).trim().slice(0, 200), teile: [] };
  }
  if (t.gruppe && t.gruppe !== gid) ausOrdner(zustand, id);
  const g = zustand.gruppen[gid];
  if (!g.teile.some((x) => teilId(x) === id)) g.teile.push({ quelle: t.quelle, quelleId: t.quelleId, titel: t.titel, art: t.art, titelAlt: t.titelAlt || [], jahr: typeof t.jahr === "number" ? t.jahr : null, format: "", folgen: null, bild: null, genres: t.genres || [], sprachen: t.sprachen || [], vonHand: true });
  ordneHandTeile(g);
  t.gruppe = gid;
  return gid;
}

// Titel aus seinem Ordner nehmen. Von Hand dazugelegte verschwinden auch aus der Teileliste; ein leerer Ordner wird geloescht.
export function ausOrdner(zustand, id) {
  const t = zustand.titel[id];
  const g = t && t.gruppe && (zustand.gruppen || {})[t.gruppe];
  if (g) {
    g.teile = g.teile.filter((x) => !(x.vonHand && teilId(x) === id));
    if (!g.teile.length) delete zustand.gruppen[t.gruppe];
  }
  if (t) delete t.gruppe;
}

// Von Hand dazugelegte Titel stehen als Kopie in der Teileliste: nach "Name und Jahr aendern" nachziehen.
export function gleicheTeilAn(zustand, id) {
  const t = zustand.titel[id];
  const g = t && t.gruppe && (zustand.gruppen || {})[t.gruppe];
  const x = g && g.teile.find((y) => y.vonHand && teilId(y) === id);
  if (!x) return;
  x.titel = t.titel; x.jahr = typeof t.jahr === "number" ? t.jahr : null;
  ordneHandTeile(g);
}

// Reine Hand-Ordner bleiben nach Namen geordnet ("Teil 2" vor "Teil 10"), egal in welcher Reihenfolge man hineinlegt.
function ordneHandTeile(g) {
  if (g.teile.every((x) => x.vonHand)) g.teile.sort((a, b) => a.titel.localeCompare(b.titel, "de", { numeric: true }));
}

export function benenneOrdner(zustand, gid, name) {
  if (!String(name || "").trim()) throw new Error("Bitte einen Namen für den Ordner eingeben.");
  zustand.gruppen[gid].name = String(name).trim().slice(0, 200);
}

// Eigenes Ordnerbild; null = wieder das Bild des zuerst erschienenen Titels.
export function setzeOrdnerBild(zustand, gid, bild) {
  if (bild) zustand.gruppen[gid].bild = bild; else delete zustand.gruppen[gid].bild;
}

// "1 von 12 gesehen": Teile auf der Merkliste und noch nicht hinzugefuegte zaehlen nicht als gesehen. Reine Hand-Ordner ohne Offenes: "3 Titel".
export const anzahlText = (g, anzahl, gesehen = anzahl) => {
  const hand = g.teile.every((x) => x.vonHand);
  return hand && gesehen === anzahl ? anzahl + " Titel" : gesehen + " von " + (hand ? anzahl : g.teile.length) + " gesehen";
};

export function loeseOrdner(zustand, gid) {
  for (const t of Object.values(zustand.titel)) if (t.gruppe === gid) delete t.gruppe;
  delete (zustand.gruppen || {})[gid];
}
