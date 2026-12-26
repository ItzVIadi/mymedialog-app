import { GESAMT, geltend, hatGesamt } from "./model.js";
import { teilbar } from "./status.js";
// Teilen-Paket: kompaktes Binaerformat (Version 1) -> deflate-raw -> Base64url.
// Nutzt nur Browser-/Node-Bordmittel (TextEncoder, CompressionStream), keine Bibliothek.
//
// Aufbau (alle Zahlen als Varint, sofern nicht anders):
//   "WL" | Version(1 Byte) | Flags(1 Byte, Bit0 = mit Notizen) | Profil-ID (8 Byte) | Name
//   Kategorien: Anzahl, je (id, Name)
//   Textliste: Anzahl, je Text   (Quellen, Arten, Sprachen, Genres - einmal gespeichert, danach nur Nummern)
//   Titel: Anzahl, je (Quelle#, Kennung, Name, Jahr, Genres[#], Bewertungen)
//   Bewertung: Ton#, Untertitel#, Datum(Tage seit 1999-12-31, 0 = unbekannt), Bitmaske der bewerteten Kategorien,
//             Punkte als 4-Bit-Werte (zwei je Byte, 15 = Fuellwert), [Notiz]
//   Ab Version 2 nach der Notiz: Staffeln: Anzahl, je (Nr, Name, Punkte wie oben, Folgen: Anzahl, je (Nr, Name, Punkte))
//   Ab Version 3 nach den Titeln: Ordner: Anzahl, je (Name, Anzahl, Titelnummern). Ordnerbilder reisen nicht mit.
//   Ab Version 4: Datum = 2 x Tage (ab 2000) bzw. 2 x Tage davor + 1, damit auch Daten vor 2000 passen (0 = unbekannt).
//   Pruefsumme CRC32 (4 Byte) ueber alles davor.

const MAGIC = [0x57, 0x4c]; // "WL"
const VERSION = 4;          // 2 = mit Staffeln/Folgen, 3 = mit Ordnern, 4 = mit "Gesehen am" vor 2000; sonst wird die niedrigste passende geschrieben (aeltere Apps lesen es)
const MIN_VERSION = 1;
const MAX_ENTPACKT = 20 * 1024 * 1024;   // Schutz gegen Zip-Bomben
const MAX_TITEL = 50000;
const MAX_TEXTE = 100000;
const MAX_KATEGORIEN = 200;
const GRENZE = { name: 80, katName: 40, text: 60, titel: 500, qid: 64, notiz: 5000, stName: 200 };
const MAX_STAFFELN = 500, MAX_FOLGEN = 5000, MAX_NR = 100000;
const TAGE_BIS_2000 = 10956; // Tage von 1970-01-01 bis 1999-12-31

const enc = new TextEncoder();
const dec = new TextDecoder("utf-8", { fatal: true });
const KAPUTT = (grund) => new Error("Das Paket ist beschädigt" + (grund ? " (" + grund + ")" : ""));

let tabelle = null;
function crc32(bytes) {
  if (!tabelle) { tabelle = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; tabelle[n] = c >>> 0; } }
  let c = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) c = tabelle[(c ^ bytes[i]) & 255] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

export function neueProfilId() {
  const b = new Uint8Array(8);
  (globalThis.crypto || {}).getRandomValues ? globalThis.crypto.getRandomValues(b) : b.forEach((_, i) => { b[i] = Math.floor(Math.random() * 256); });
  return [...b].map((x) => x.toString(16).padStart(2, "0")).join("");
}

// Der Empfaenger lehnt zu lange Texte ab: beim Schreiben kuerzen (gezaehlt in ganzen Zeichen wie beim Lesen).
const kurz = (s, max) => { s = String(s ?? ""); return s.length <= max ? s : [...s].slice(0, max).join(""); };

class Schreiber {
  constructor() { this.b = []; }
  byte(n) { this.b.push(n & 255); }
  varint(n) { if (!Number.isInteger(n) || n < 0) throw new Error("Ungültige Zahl im Paket: " + n); while (n >= 128) { this.b.push((n % 128) | 128); n = Math.floor(n / 128); } this.b.push(n); }
  str(s) { const e = enc.encode(String(s)); this.varint(e.length); for (const x of e) this.b.push(x); }
}

class Leser {
  constructor(bytes) { this.b = bytes; this.p = 0; }
  byte() { if (this.p >= this.b.length) throw KAPUTT("unvollständig"); return this.b[this.p++]; }
  varint() { let n = 0, f = 1; for (let i = 0; i < 6; i++) { const x = this.byte(); n += (x & 127) * f; if (x < 128) return n; f *= 128; } throw KAPUTT("Zahl zu lang"); }
  str(max) {
    const l = this.varint();
    if (l > max * 4 || this.p + l > this.b.length) throw KAPUTT("Text zu lang");
    let s;
    try { s = dec.decode(this.b.subarray(this.p, this.p + l)); } catch (_) { throw KAPUTT("Text ungültig"); }
    this.p += l;
    if ([...s].length > max) throw KAPUTT("Text zu lang");
    return s;
  }
  roh(n) { if (this.p + n > this.b.length) throw KAPUTT("unvollständig"); const r = this.b.subarray(this.p, this.p + n); this.p += n; return r; }
}

const hexZuBytes = (h) => { if (!/^[0-9a-f]{16}$/.test(h || "")) throw new Error("Ungültige Profil-ID"); return Uint8Array.from(h.match(/../g).map((x) => parseInt(x, 16))); };
const bytesZuHex = (b) => [...b].map((x) => x.toString(16).padStart(2, "0")).join("");
// Tage seit 1999-12-31: 1 = 2000-01-01, 0 und kleiner = davor; null = kein gueltiges Datum
const tageVon = (datum) => { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(datum || ""); if (!m || +m[1] < 1800) return null; const t = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3])); return t.toISOString().slice(0, 10) === datum ? Math.round(t / 864e5) - TAGE_BIS_2000 : null; };
const tageAls = (d, version) => (version >= 4 ? (d === null ? 0 : d >= 1 ? 2 * d : 1 - 2 * d) : d !== null && d >= 1 ? d : 0);
const datumVon = (n, version) => { if (!n) return ""; const d = new Date(((version < 4 ? n : n % 2 ? (1 - n) / 2 : n / 2) + TAGE_BIS_2000) * 864e5); if (Number.isNaN(d.getTime())) throw KAPUTT("Datum"); return d.toISOString().slice(0, 10); };
const jahrVon = (j) => { const n = parseInt(j, 10); return Number.isInteger(n) && n >= 1800 && n <= 2200 ? n - 1799 : 0; };

// opts: { notizen = true, ids = null (nur diese Titel), profilId, name }
export function kodiere(zustand, opts = {}) {
  const notizen = opts.notizen !== false;
  const profilId = opts.profilId || zustand.profilId;
  const nurIds = opts.ids ? new Set(opts.ids) : null;
  // Nur was zaehlt, reist mit: unter einer allgemeinen Note bleiben die einzelnen Noten privat, und aeltere Apps rechnen denselben Wert aus
  const nurGeltend = (s) => ({ ...s, punkte: geltend(s.punkte), staffeln: hatGesamt(s) ? [] : (s.staffeln || []).map((st) => ({ ...st, punkte: geltend(st.punkte), folgen: hatGesamt(st) ? [] : (st.folgen || []).map((f) => ({ ...f, punkte: geltend(f.punkte) })) })) });
  const titel = Object.values(zustand.titel).filter((t) => teilbar(t) && (!nurIds || nurIds.has(t.id))).map((t) => ({ ...t, sichtungen: t.sichtungen.map(nurGeltend) })); // Merkliste und Angefangenes bleiben privat
  const katNamen = new Map((zustand.kategorien || []).map((c) => [c.id, c.name + (c.id.startsWith("genre-") ? " (Genre)" : "")]));
  katNamen.set(GESAMT, "Gesamtnote");
  const kats = [];
  const merke = (p) => { for (const k of Object.keys(p || {})) if (!kats.includes(k)) kats.push(k); };
  let mitStaffeln = false, vor2000 = false;
  for (const t of titel) for (const s of t.sichtungen) { const d = tageVon(s.datum); if (d !== null && d < 1) vor2000 = true; merke(s.punkte); for (const st of s.staffeln || []) { mitStaffeln = true; merke(st.punkte); for (const f of st.folgen || []) merke(f.punkte); } }
  if (kats.length > MAX_KATEGORIEN) throw new Error("Zu viele Kategorien im Paket");

  const texte = []; const index = new Map();
  const nr = (s) => { s = kurz(s || "", GRENZE.text); if (!index.has(s)) { index.set(s, texte.length); texte.push(s); } return index.get(s); };
  const genresVon = (t) => { const aus = []; for (const g of [].concat(t.genres || [], t.eigeneGenres || [])) if (typeof g === "string" && g.trim() && !aus.includes(g)) aus.push(g); return aus; };
  // Textliste vor dem Schreiben fuellen (feste Reihenfolge = deterministisch)
  for (const t of titel) { nr(t.id.slice(0, t.id.indexOf(":"))); nr(t.art); genresVon(t).forEach(nr); for (const s of t.sichtungen) { nr(s.ton); nr(s.untertitel); } }

  const ordner = new Map();
  titel.forEach((t, n) => { if (t.gruppe && (zustand.gruppen || {})[t.gruppe]) ordner.set(t.gruppe, (ordner.get(t.gruppe) || []).concat(n)); });
  const version = vor2000 ? 4 : ordner.size ? 3 : mitStaffeln ? 2 : 1;

  const w = new Schreiber();
  w.byte(MAGIC[0]); w.byte(MAGIC[1]); w.byte(version); w.byte(notizen ? 1 : 0);
  for (const x of hexZuBytes(profilId)) w.byte(x);
  w.str(kurz(opts.name ?? zustand.name, GRENZE.name));
  w.varint(kats.length); for (const k of kats) { w.str(k); w.str(kurz(katNamen.get(k) || k, GRENZE.katName)); }
  w.varint(texte.length); for (const s of texte) w.str(s);
  w.varint(titel.length);
  const maskBytes = Math.ceil(kats.length / 8);
  const schreibePunkte = (punkte) => {
    const maske = new Array(maskBytes).fill(0); const werte = [];
    kats.forEach((k, n) => { if (Object.hasOwn(punkte || {}, k)) { maske[n >> 3] |= 1 << (n & 7); werte.push(punkte[k]); } });
    for (const m of maske) w.byte(m);
    for (let n = 0; n < werte.length; n += 2) w.byte((werte[n] & 15) | ((n + 1 < werte.length ? werte[n + 1] : 15) << 4));
  };
  for (const t of titel) {
    const i = t.id.indexOf(":");
    w.varint(nr(t.id.slice(0, i))); w.str(t.id.slice(i + 1)); w.str(kurz(t.titel, GRENZE.titel)); w.varint(nr(t.art)); w.varint(jahrVon(t.jahr));
    const g = genresVon(t); w.varint(g.length); for (const x of g) w.varint(nr(x));
    w.varint(t.sichtungen.length);
    for (const s of t.sichtungen) {
      w.varint(nr(s.ton)); w.varint(nr(s.untertitel)); w.varint(tageAls(tageVon(s.datum), version));
      schreibePunkte(s.punkte);
      if (notizen) w.str(kurz(s.notiz, GRENZE.notiz));
      if (version >= 2) {
        const sts = s.staffeln || []; w.varint(sts.length);
        for (const st of sts) {
          w.varint(st.nr); w.str(kurz(st.name, GRENZE.stName)); schreibePunkte(st.punkte);
          const fs = st.folgen || []; w.varint(fs.length);
          for (const f of fs) { w.varint(f.nr); w.str(kurz(f.name, GRENZE.stName)); schreibePunkte(f.punkte); }
        }
      }
    }
  }
  if (version >= 3) {
    w.varint(ordner.size);
    for (const [gid, nummern] of ordner) { w.str(String(zustand.gruppen[gid].name).slice(0, GRENZE.stName)); w.varint(nummern.length); nummern.forEach((n) => w.varint(n)); }
  }
  const body = Uint8Array.from(w.b);
  const aus = new Uint8Array(body.length + 4);
  aus.set(body); new DataView(aus.buffer).setUint32(body.length, crc32(body), true);
  return aus;
}

export function dekodiere(bytes) {
  if (!(bytes instanceof Uint8Array) || bytes.length < 4 || bytes[0] !== MAGIC[0] || bytes[1] !== MAGIC[1]) throw new Error("Das ist kein MyMedialog-Paket");
  if (bytes.length < 12) throw KAPUTT("unvollständig");
  const version = bytes[2];
  if (version < MIN_VERSION || version > VERSION) throw new Error("Unbekannte Paket-Version " + bytes[2] + " (diese App kennt Version " + VERSION + "). Bitte die App aktualisieren.");
  const body = bytes.subarray(0, bytes.length - 4);
  if (new DataView(bytes.buffer, bytes.byteOffset + bytes.length - 4, 4).getUint32(0, true) !== crc32(body)) throw KAPUTT("Prüfsumme");
  const r = new Leser(body); r.p = 3;
  const notizen = (r.byte() & 1) === 1;
  const profilId = bytesZuHex(r.roh(8));
  const name = r.str(GRENZE.name);
  const nKat = r.varint(); if (nKat > MAX_KATEGORIEN) throw KAPUTT("zu viele Kategorien");
  const kategorien = [];
  for (let i = 0; i < nKat; i++) { const id = r.str(GRENZE.katName); if (!/^[a-z0-9äöüß-]{1,40}$/.test(id)) throw KAPUTT("Kategorie-Kennung"); kategorien.push({ id, name: r.str(GRENZE.katName) }); }
  const nTexte = r.varint(); if (nTexte > MAX_TEXTE || nTexte > body.length) throw KAPUTT("zu viele Texte");
  const texte = []; for (let i = 0; i < nTexte; i++) texte.push(r.str(GRENZE.text));
  const text = (n) => { if (n >= texte.length) throw KAPUTT("Textverweis"); return texte[n]; };
  const nTitel = r.varint(); if (nTitel > MAX_TITEL || nTitel > body.length) throw KAPUTT("zu viele Titel (zu groß)");
  const maskBytes = Math.ceil(nKat / 8);
  const lesePunkte = () => {
    const maske = r.roh(maskBytes); const punkte = {}; const gesetzt = [];
    for (let k = 0; k < nKat; k++) if (maske[k >> 3] & (1 << (k & 7))) gesetzt.push(kategorien[k].id);
    for (let n = 0; n < gesetzt.length; n += 2) {
      const bt = r.byte(); const a = bt & 15, b = bt >> 4;
      if (a > 10) throw KAPUTT("Punktwert"); punkte[gesetzt[n]] = a;
      if (n + 1 < gesetzt.length) { if (b > 10) throw KAPUTT("Punktwert"); punkte[gesetzt[n + 1]] = b; } else if (b !== 15) throw KAPUTT("Füllwert");
    }
    return punkte;
  };
  const titel = {};
  for (let i = 0; i < nTitel; i++) {
    const quelle = text(r.varint()); const qid = r.str(GRENZE.qid);
    if (!/^[a-z0-9-]{1,20}$/.test(quelle) || !/^[A-Za-z0-9_.-]{1,64}$/.test(qid)) throw KAPUTT("Kennung");
    const id = quelle + ":" + qid;
    if (Object.hasOwn(titel, id)) throw KAPUTT("doppelter Titel");
    const name_ = r.str(GRENZE.titel); const art = text(r.varint());
    if (!/^[a-z0-9-]{1,30}$/.test(art)) throw KAPUTT("Art");
    const j = r.varint(); const jahr = j ? String(j + 1799) : null;
    const nG = r.varint(); if (nG > 200) throw KAPUTT("zu viele Genres");
    const genres = []; for (let g = 0; g < nG; g++) genres.push(text(r.varint()));
    const nS = r.varint(); if (nS > 1000) throw KAPUTT("zu viele Bewertungen");
    const sichtungen = [];
    for (let s = 0; s < nS; s++) {
      const ton = text(r.varint()), untertitel = text(r.varint()); const datum = datumVon(r.varint(), version);
      const punkte = lesePunkte();
      const eintrag = { id: profilId + "-" + id + "-" + s, ton, untertitel, datum, punkte, notiz: notizen ? r.str(GRENZE.notiz) : "" };
      if (version >= 2) {
        const nSt = r.varint(); if (nSt > MAX_STAFFELN) throw KAPUTT("zu viele Staffeln");
        if (nSt) eintrag.staffeln = [];
        for (let a = 0; a < nSt; a++) {
          const nr = r.varint(); if (nr > MAX_NR) throw KAPUTT("Staffelnummer");
          const stName = r.str(GRENZE.stName); const stPunkte = lesePunkte();
          const nF = r.varint(); if (nF > MAX_FOLGEN) throw KAPUTT("zu viele Folgen");
          const folgen = [];
          for (let c = 0; c < nF; c++) {
            const fnr = r.varint(); if (fnr > MAX_NR) throw KAPUTT("Folgennummer");
            folgen.push({ id: eintrag.id + "-s" + a + "-f" + c, nr: fnr, name: r.str(GRENZE.stName), punkte: lesePunkte() });
          }
          eintrag.staffeln.push({ id: eintrag.id + "-s" + a, nr, name: stName, punkte: stPunkte, folgen });
        }
      }
      sichtungen.push(eintrag);
    }
    Object.defineProperty(titel, id, { value: { id, quelle, quelleId: qid, titel: name_, art, jahr, genres, sichtungen }, enumerable: true, writable: true, configurable: true });
  }
  const gruppen = {};
  if (version >= 3) {
    const reihenfolge = Object.values(titel);
    const n = r.varint(); if (n > nTitel) throw KAPUTT("zu viele Ordner");
    for (let i = 0; i < n; i++) {
      const gid = "p:" + i;
      gruppen[gid] = { name: r.str(GRENZE.stName) };
      const k = r.varint(); if (k > nTitel) throw KAPUTT("Ordnergröße");
      for (let j = 0; j < k; j++) { const t = reihenfolge[r.varint()]; if (!t) throw KAPUTT("Ordnerverweis"); t.gruppe = gid; }
    }
  }
  if (r.p !== body.length) throw KAPUTT("Rest am Ende");
  return { version, profilId, name, notizen, kategorien, titel, gruppen };
}

export async function packe(bytes) {
  const s = new Blob([bytes]).stream().pipeThrough(new CompressionStream("deflate-raw"));
  return new Uint8Array(await new Response(s).arrayBuffer());
}

export async function entpacke(bytes, maxBytes = MAX_ENTPACKT) {
  let s;
  try { s = new Blob([bytes]).stream().pipeThrough(new DecompressionStream("deflate-raw")); } catch (_) { throw KAPUTT("Entpacken nicht möglich"); }
  const teile = []; let summe = 0;
  const leser = s.getReader();
  try {
    for (;;) {
      const { done, value } = await leser.read();
      if (done) break;
      summe += value.length;
      if (summe > maxBytes) { await leser.cancel().catch(() => {}); throw new Error("Das Paket ist zu groß (entpackt über " + Math.round(maxBytes / 1048576) + " MB)"); }
      teile.push(value);
    }
  } catch (e) { if (/zu groß/.test(e.message)) throw e; throw KAPUTT("Entpacken fehlgeschlagen"); }
  const aus = new Uint8Array(summe); let p = 0; for (const t of teile) { aus.set(t, p); p += t.length; }
  return aus;
}

export function nachBase64url(bytes) {
  let s = ""; for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}
export function vonBase64url(text) {
  if (typeof text !== "string" || !/^[A-Za-z0-9_-]+$/.test(text) || text.length % 4 === 1) throw new Error("Der Link-Text ist ungültig");
  const b = atob(text.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((text.length + 3) % 4));
  return Uint8Array.from(b, (c) => c.charCodeAt(0));
}

export async function erzeugePaket(zustand, opts = {}) {
  const bytes = await packe(kodiere(zustand, opts));
  const text = nachBase64url(bytes);
  return { bytes, text, laenge: text.length };
}
// Liefert das gelesene Profil und die ungepackten, geprueften Paket-Bytes (zum Speichern).
export async function lesePaketRoh(eingabe) {
  const bytes = typeof eingabe === "string" ? vonBase64url(eingabe.trim()) : eingabe;
  const roh = await entpacke(bytes);
  return { profil: dekodiere(roh), roh };
}
export async function lesePaket(eingabe) { return (await lesePaketRoh(eingabe)).profil; }

// nur fuer Tests
export const __test = {
  mitNeuerPruefsumme(bytes, aendere) {
    const body = Uint8Array.from(bytes.subarray(0, bytes.length - 4)); aendere(body);
    const aus = new Uint8Array(body.length + 4); aus.set(body); new DataView(aus.buffer).setUint32(body.length, crc32(body), true); return aus;
  },
  paketMitTitelzahl(n) {
    const w = new Schreiber(); w.byte(MAGIC[0]); w.byte(MAGIC[1]); w.byte(VERSION); w.byte(0);
    for (let i = 0; i < 8; i++) w.byte(i); w.str("A"); w.varint(0); w.varint(0); w.varint(n);
    const body = Uint8Array.from(w.b); const aus = new Uint8Array(body.length + 4); aus.set(body); new DataView(aus.buffer).setUint32(body.length, crc32(body), true); return aus;
  },
};
