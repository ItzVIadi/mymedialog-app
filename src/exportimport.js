import { planOk } from "./laufend.js";
import { dekodiere, vonBase64url } from "./paket.js";
import { standOk } from "./status.js";

const clone = (o) => JSON.parse(JSON.stringify(o));

const KAPUTT = () => new Error("Sicherung ist beschädigt");
const istText = (x) => typeof x === "string";
const textListe = (x) => { if (!Array.isArray(x) || !x.every(istText)) throw KAPUTT(); return x.slice(); };
const bildOk = (b) => (istText(b) && (/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(b) || /^https:\/\//.test(b)) ? b : null);

const notizOk = (x) => { if (x.notiz !== undefined && !istText(x.notiz)) throw KAPUTT(); return x.notiz ? { notiz: x.notiz } : {}; };
// "ruht": gemerkte allgemeine Note, solange einzelne Punkte gelten
const ruhtOk = (x) => { if (x.ruht === undefined) return {}; if (!Number.isInteger(x.ruht) || x.ruht < 0 || x.ruht > 10) throw KAPUTT(); return { ruht: x.ruht }; };
// Staffeln und Folgen einer Bewertung (optional): Nummern und Punkte werden streng geprueft.
const nrOk = (n) => Number.isInteger(n) && n >= 0 && n <= 10000;
function punkteOk(p) {
  if (!p || typeof p !== "object" || Array.isArray(p)) throw KAPUTT();
  const r = {};
  for (const [k, v] of Object.entries(p)) { if (!Number.isInteger(v) || v < 0 || v > 10) throw KAPUTT(); r[k] = v; }
  return r;
}
function pruefeStaffeln(liste) {
  if (liste === undefined) return [];
  if (!Array.isArray(liste) || liste.length > 500) throw KAPUTT();
  return liste.map((s) => {
    if (!s || typeof s !== "object" || !istText(s.id) || !nrOk(s.nr) || !Array.isArray(s.folgen) || s.folgen.length > 5000) throw KAPUTT();
    if (s.name !== undefined && (!istText(s.name) || s.name.length > 200)) throw KAPUTT();
    const folgen = s.folgen.map((f) => {
      if (!f || typeof f !== "object" || !istText(f.id) || !nrOk(f.nr)) throw KAPUTT();
      if (f.name !== undefined && (!istText(f.name) || f.name.length > 200)) throw KAPUTT();
      return { id: f.id, nr: f.nr, name: f.name || "", punkte: punkteOk(f.punkte), ...ruhtOk(f), ...notizOk(f) };
    });
    return { id: s.id, nr: s.nr, name: s.name || "", punkte: punkteOk(s.punkte), folgen, ...ruhtOk(s), ...notizOk(s) };
  });
}

const GID = /^[a-z0-9-]{1,20}:[A-Za-z0-9_-]{1,40}$/;
// Ordner aus einer Sicherung: nur bekannte Felder, Bilder nur https.
function pruefeGruppe(g) {
  if (!g || typeof g !== "object" || !istText(g.name) || !g.name.trim() || g.name.length > 500 || !Array.isArray(g.teile) || g.teile.length > 200) throw KAPUTT();
  return { name: g.name, ...(bildOk(g.bild) ? { bild: g.bild } : {}), teile: g.teile.map((x) => {
    if (!x || !istText(x.quelle) || !istText(x.quelleId) || !istText(x.titel) || !istText(x.art) || !/^[a-z0-9-]{1,30}$/.test(x.art)) throw KAPUTT();
    return { quelle: x.quelle, quelleId: x.quelleId, titel: x.titel, art: x.art, titelAlt: textListe(x.titelAlt || []), jahr: typeof x.jahr === "number" ? x.jahr : null, format: istText(x.format) ? x.format : "", folgen: typeof x.folgen === "number" ? x.folgen : null, bild: bildOk(x.bild), genres: textListe(x.genres || []), sprachen: textListe(x.sprachen || []), ...(x.offen === true ? { offen: true } : {}), ...(x.vonHand === true ? { vonHand: true } : {}) };
  }) };
}

// Prueft und bereinigt einen Titel aus einer fremden Datei; unbekannte Felder werden verworfen.
function pruefeTitel(schluessel, t) {
  if (!t || typeof t !== "object" || Array.isArray(t)) throw KAPUTT();
  if (t.id !== schluessel || !istText(t.id)) throw KAPUTT();
  if (!istText(t.titel) || !t.titel.trim() || t.titel.length > 500) throw KAPUTT();
  if (!istText(t.art) || !/^[a-z0-9-]{1,30}$/.test(t.art)) throw KAPUTT();
  if (!Array.isArray(t.sichtungen)) throw KAPUTT();
  if (t.jahr !== null && t.jahr !== undefined && !istText(t.jahr) && typeof t.jahr !== "number") throw KAPUTT();
  const sichtungen = t.sichtungen.map((x) => {
    if (!x || typeof x !== "object" || !istText(x.id) || !x.punkte || typeof x.punkte !== "object" || Array.isArray(x.punkte)) throw KAPUTT();
    const punkte = {};
    for (const [k, v] of Object.entries(x.punkte)) { if (!Number.isInteger(v) || v < 0 || v > 10) throw KAPUTT(); punkte[k] = v; }
    for (const f of ["name", "ton", "untertitel", "notiz", "datum"]) if (x[f] !== undefined && !istText(x[f])) throw KAPUTT();
    const staffeln = pruefeStaffeln(x.staffeln);
    return { id: x.id, name: x.name || "", ton: x.ton || "", untertitel: x.untertitel || "", punkte, notiz: x.notiz || "", datum: x.datum || "", ...ruhtOk(x), ...(typeof x.laufend === "boolean" ? { laufend: x.laufend } : {}), ...(staffeln.length ? { staffeln } : {}) };
  });
  let plan; try { plan = planOk(t.folgenPlan); } catch (_) { throw KAPUTT(); }
  const vorgemerkt = textListe(t.vorgemerkt || []); if (vorgemerkt.length > 500 || !vorgemerkt.every((k) => /^\S{1,200}$/.test(k))) throw KAPUTT();
  return {
    id: t.id, quelle: istText(t.quelle) ? t.quelle : "eigen", quelleId: t.quelleId === undefined ? t.id : String(t.quelleId),
    titel: t.titel, titelAlt: textListe(t.titelAlt || []), jahr: t.jahr ?? null, art: t.art, bild: bildOk(t.bild),
    genres: textListe(t.genres || []), eigeneGenres: textListe(t.eigeneGenres || []), sprachen: textListe(t.sprachen || []),
    sichtungen, ...plan, ...(vorgemerkt.length ? { vorgemerkt } : {}), ...(t.favorit === true ? { favorit: true } : {}), ...(t.geplant === true ? { geplant: true } : t.status === "schaut" || t.status === "abgebrochen" ? { status: t.status } : {}), ...(standOk(t.fortschritt) ? { fortschritt: { folge: t.fortschritt.folge, von: t.fortschritt.von } } : {}), ...(istText(t.gruppe) && GID.test(t.gruppe) ? { gruppe: t.gruppe } : {}), hinzugefuegt: istText(t.hinzugefuegt) ? t.hinzugefuegt : undefined,
  };
}

// "watchlog" hiess die App frueher: nur noch lesen, damit alte Sicherungsdateien nicht verloren sind.
export const FORMATE = ["mymedialog", "watchlog"];
export function exportiere(zustand) {
  return JSON.stringify({ format: "mymedialog", version: 1, exportiertAm: new Date().toISOString(), zustand }, null, 1);
}

export function pruefeEinstellungen(roh) {
  const ein = roh && typeof roh === "object" && !Array.isArray(roh) ? roh : {};
  return {
    notizenTeilen: ein.notizenTeilen !== false, hoverMenue: ein.hoverMenue !== false,
    sortierung: ["wertung-ab", "wertung-auf", "az", "neu", "gesehen"].includes(ein.sortierung) ? ein.sortierung : "zuletzt",
    standardTon: istText(ein.standardTon) ? ein.standardTon.slice(0, 40) : "",
  };
}

// Kategorien und Arten aus einer Datei: nur bekannte Felder in der richtigen Form, Unbrauchbares faellt weg (sonst bricht spaeter die Anzeige ab).
const nameOk = (n) => istText(n) && !!n.trim() && n.length <= 200;
const kategorieOk = (c) => (c && istText(c.id) && c.id !== "__proto__" && /^\S{1,200}$/.test(c.id) && nameOk(c.name) ? { id: c.id, name: c.name, benutzt: Number.isInteger(c.benutzt) ? c.benutzt : 0, aktiv: c.aktiv !== false, ...(c.genre === true ? { genre: true } : {}), ...(Array.isArray(c.arten) ? { arten: c.arten.filter(istText) } : {}) } : null);
const artOk = (a) => (a && istText(a.id) && /^[a-z0-9-]{1,30}$/.test(a.id) && nameOk(a.name) ? { id: a.id, name: a.name, plural: nameOk(a.plural) ? a.plural : a.name } : null);

// Fuegt Titel, Bewertungen, Kategorien und Arten aus `z` in `neu` ein (nur Fehlendes; Vorhandenes bleibt). Prueft `z` vorher vollstaendig.
export function ergaenzeAus(neu, z) {
  if (!z || typeof z.titel !== "object" || z.titel === null || Array.isArray(z.titel)) throw new Error("Sicherung ist beschädigt");
  const geprueft = Object.entries(z.titel).map(([id, roh]) => [id, pruefeTitel(id, roh)]); // erst alles pruefen, dann aendern
  const gruppen = Object.entries(z.gruppen || {}).filter(([id]) => GID.test(id)).map(([id, g]) => [id, pruefeGruppe(g)]);
  let hinzugefuegt = 0, uebersprungen = 0;
  // Auf einem neuen Geraet (noch leere Bibliothek) die Profil-ID der Sicherung uebernehmen, damit Freunde dich wiedererkennen
  const leer = !Object.keys(neu.titel).length;
  if (leer && z.einstellungen) neu.einstellungen = pruefeEinstellungen(z.einstellungen); // sonst wuerden z. B. Notizen wieder mitgeschickt
  if (leer && /^[0-9a-f]{16}$/.test(z.profilId || "")) neu.profilId = z.profilId;
  for (const [id, t] of geprueft) {
    if (t.hinzugefuegt === undefined) delete t.hinzugefuegt;
    if (!Object.hasOwn(neu.titel, id)) { Object.defineProperty(neu.titel, id, { value: t, enumerable: true, writable: true, configurable: true }); hinzugefuegt++; continue; }
    const da = neu.titel[id];
    const ids = new Set(da.sichtungen.map((s) => s.id));
    let ergaenzt = 0;
    for (const s of t.sichtungen) if (!ids.has(s.id)) { da.sichtungen.push(s); ergaenzt++; }
    if (ergaenzt) { hinzugefuegt++; delete da.geplant; } else uebersprungen++; // mit neuer Bewertung ist der Titel gesehen
  }
  for (const [id, g] of gruppen) { neu.gruppen = neu.gruppen || {}; if (!Object.hasOwn(neu.gruppen, id)) neu.gruppen[id] = g; }
  for (const [id, t] of geprueft) if (t.gruppe && neu.titel[id] && !neu.titel[id].gruppe) neu.titel[id].gruppe = t.gruppe;
  if (Array.isArray(z.kategorien)) {
    // Leere Bibliothek: Name, Ausblenden und "gilt fuer" der Grundkategorien aus der Sicherung nehmen
    const gut = z.kategorien.map(kategorieOk).filter(Boolean);
    if (leer) neu.kategorien = neu.kategorien.map((c) => gut.find((x) => x.id === c.id) || c);
    const ids = new Set(neu.kategorien.map((c) => c.id));
    for (const c of gut) if (!ids.has(c.id)) { ids.add(c.id); neu.kategorien.push(c); }
  }
  if (Array.isArray(z.arten)) {
    neu.arten = neu.arten || [];
    const ids = new Set(neu.arten.map((a) => a.id));
    for (const a of z.arten.map(artOk).filter(Boolean)) if (!ids.has(a.id)) { ids.add(a.id); neu.arten.push(a); }
  }
  if (z.fremde !== undefined) {
    if (!z.fremde || typeof z.fremde !== "object" || Array.isArray(z.fremde)) throw KAPUTT();
    neu.fremde = neu.fremde || {};
    for (const [id, e] of Object.entries(z.fremde)) {
      if (!/^[0-9a-f]{16}$/.test(id) || !e || typeof e.paket !== "string" || e.paket.length > 40e6) throw KAPUTT();
      let p; try { p = dekodiere(vonBase64url(e.paket)); } catch (_) { throw KAPUTT(); }
      if (p.profilId !== id) throw KAPUTT();
      if (id === neu.profilId || Object.hasOwn(neu.fremde, id) || Object.keys(neu.fremde).length >= 20) continue;
      neu.fremde[id] = { name: p.name || "Ohne Namen", importiertAm: istText(e.importiertAm) ? e.importiertAm : "", titelAnzahl: Object.keys(p.titel).length, paket: e.paket };
      hinzugefuegt++;
    }
  }
  if (!neu.name && istText(z.name) && z.name.trim()) neu.name = z.name.trim().slice(0, 40);
  return { hinzugefuegt, uebersprungen };
}

export function importiere(text, aktuell) {
  let o;
  try { o = JSON.parse(text); } catch (_) { throw new Error("Datei ist keine gültige MyMedialog-Sicherung"); }
  if (!o || !FORMATE.includes(o.format)) throw new Error("Das ist keine MyMedialog-Sicherung");
  if (o.version !== 1) throw new Error("Unbekannte Version " + o.version + " (diese App kennt Version 1)");
  const neu = clone(aktuell);
  const r = ergaenzeAus(neu, o.zustand);
  return { zustand: neu, hinzugefuegt: r.hinzugefuegt, uebersprungen: r.uebersprungen };
}
