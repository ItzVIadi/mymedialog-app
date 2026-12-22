import { neueKategorien, ergaenzeStandard, bereinigeFrueheres } from "./categories.js";
import { standardArten } from "./arten.js";
import { ergaenzeAus, pruefeEinstellungen } from "./exportimport.js";
import { basisVon, fuehreZusammen } from "./zusammenfuehren.js";
import { neueProfilId, dekodiere, nachBase64url, vonBase64url } from "./paket.js";

export function speicherImArbeitsspeicher() {
  const m = new Map();
  return {
    async get(k) { return m.has(k) ? JSON.parse(m.get(k)) : undefined; },
    async set(k, v) { m.set(k, JSON.stringify(v)); },
    async keys() { return [...m.keys()]; },
    async delete(k) { m.delete(k); },
  };
}

export function speicherIndexedDB(dbName = "mymedialog") {
  const offen = new Promise((res, rej) => {
    const r = indexedDB.open(dbName, 1);
    r.onupgradeneeded = () => r.result.createObjectStore("kv");
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  });
  const tx = async (modus, fn) => {
    const db = await offen;
    return new Promise((res, rej) => {
      const t = db.transaction("kv", modus);
      const req = fn(t.objectStore("kv"));
      t.oncomplete = () => res(req.result);
      t.onerror = () => rej(t.error);
      t.onabort = () => rej(t.error || new Error("Speichern abgebrochen (Speicher voll?)"));
    });
  };
  return {
    get: (k) => tx("readonly", (s) => s.get(k)),
    set: (k, v) => tx("readwrite", (s) => s.put(v, k)),
    keys: () => tx("readonly", (s) => s.getAllKeys()),
    delete: (k) => tx("readwrite", (s) => s.delete(k)),
    // Immer nur ein Fenster darf lesen-zusammenfuehren-schreiben, sonst ueberschreiben sich zwei gleichzeitige Speicherungen.
    sperre: (fn) => (globalThis.navigator && navigator.locks ? navigator.locks.request(dbName + "-speichern", fn) : fn()),
  };
}

const frisch = () => ({ version: 1, name: null, profilId: neueProfilId(), fremde: {}, einstellungen: { notizenTeilen: true, hoverMenue: true, sortierung: "zuletzt", standardTon: "" }, kategorien: neueKategorien(), arten: standardArten(), titel: {} });
const gueltig = (z) => z && typeof z === "object" && z.version === 1 && z.titel && typeof z.titel === "object" && Array.isArray(z.kategorien);

export class Bibliothek {
  constructor(adapter, zustand) { this.adapter = adapter; this.zustand = zustand; }
  static async laden(adapter) {
    // Lesefehler: nicht mit leerem Stand weitermachen (sonst wuerde die echte Bibliothek ueberschrieben)
    const z = await adapter.get("zustand");
    let warnung = null, sicherungsKey = null;
    let zustand;
    if (z === undefined || z === null) zustand = frisch();
    else if (gueltig(z)) zustand = z;
    else {
      sicherungsKey = "zustand-defekt-" + Date.now();
      await adapter.set(sicherungsKey, z);
      warnung = "Der gespeicherte Stand konnte nicht gelesen werden (andere Version oder beschädigt). Er wurde unter „" + sicherungsKey + "“ aufbewahrt, du startest mit einer leeren Bibliothek.";
      zustand = frisch();
    }
    if (!Array.isArray(zustand.arten)) zustand.arten = standardArten(); // aeltere Bibliothek
    zustand.kategorien = bereinigeFrueheres(ergaenzeStandard(zustand.kategorien), zustand.titel);
    zustand.einstellungen = pruefeEinstellungen(zustand.einstellungen);
    let neueId = false;
    if (!/^[0-9a-f]{16}$/.test(zustand.profilId || "")) { zustand.profilId = neueProfilId(); neueId = true; }
    if (!zustand.fremde || typeof zustand.fremde !== "object" || Array.isArray(zustand.fremde)) zustand.fremde = {};
    const b = new Bibliothek(adapter, zustand);
    if (neueId) b._dirty = true; // soll beim naechsten Speichern/Ausblenden festgeschrieben werden
    b._basis = basisVon(zustand); // letzter gemeinsamer Stand mit anderen Fenstern
    b.warnung = warnung; b.sicherungsKey = sicherungsKey;
    return b;
  }
  // Schreibvorgaenge laufen nacheinander; Aufrufe waehrend ein Vorgang wartet werden zusammengefasst (es zaehlt der neueste Stand).
  speichern() {
    if (this.vorSpeichern) this.vorSpeichern();
    this._dirty = true;
    if (this._naechste) return this._naechste;
    const davor = this._laufend || Promise.resolve();
    this._naechste = davor.catch(() => {}).then(() => { this._naechste = null; const los = () => this._schreibe(); return this.adapter.sperre ? this.adapter.sperre(los) : los(); });
    this._laufend = this._naechste;
    return this._naechste;
  }
  // Fuer "Tab wird ausgeblendet": nur schreiben, wenn es noch Ungespeichertes gibt (sonst koennte ein veralteter Tab neuere Daten ueberschreiben).
  speichernWennNoetig() { return this._dirty ? this.speichern() : Promise.resolve(); }
  // Hat ein anderes Fenster inzwischen gespeichert, dessen Aenderungen uebernehmen. true, wenn es etwas gab.
  _uebernimm(stand) {
    const fremd = stand && typeof stand.rev === "number" ? stand.rev : 0;
    if (!gueltig(stand) || fremd <= (this.zustand.rev || 0)) return false;
    if (this._basis) { fuehreZusammen(this.zustand, this._basis, stand); this._basis = basisVon(stand); }
    else { try { ergaenzeAus(this.zustand, stand); } catch (_) { /* beschaedigter Fremdstand: nicht uebernehmen */ } }
    this.zustand.rev = fremd;
    if (this.nachFremdem) this.nachFremdem();
    return true;
  }
  // Nur lesen: Neues aus anderen Fenstern holen, ohne zu speichern.
  async uebernehmeFremdes() { return this._uebernimm(await this.adapter.get("zustand")); }
  async _schreibe() {
    const meldung = (s) => { try { if (this.beiStatus) this.beiStatus(s); } catch (_) {} };
    meldung("speichert");
    try {
      // Mehrere Tabs: hat ein anderer Tab inzwischen geschrieben, dessen Neuerungen zuerst uebernehmen (nichts geht verloren).
      const stand = await this.adapter.get("zustand");
      this._uebernimm(stand);
      await this._sichereVorher(stand);
      this._dirty = false;
      const rev = this.zustand.rev || 0, basis = basisVon(this.zustand);
      this.zustand.rev = rev + 1;
      try { await this.adapter.set("zustand", this.zustand); }
      catch (e) { this.zustand.rev = rev; throw e; } // sonst wuerde der naechste Versuch Aenderungen des anderen Fensters uebersehen
      this._basis = basis;
      await this.merkeStand(false);
    } catch (e) { this._dirty = true; meldung("fehler"); throw e; }
    meldung("gespeichert");
  }
  jetzt() { return new Date(); }
  // Vor dem Ueberschreiben: der Stand davor wird als EINE Sicherung "backup-vorher" abgelegt und bei jedem Speichern ersetzt.
  // Ein Fehler hier (z. B. Speicher voll) blockiert das eigentliche Speichern nicht.
  async _sichereVorher(stand) {
    if (!gueltig(stand)) return;
    try {
      await this.adapter.set("backup-vorher", { format: "backup", zeit: this.jetzt().toISOString(), zustand: stand });
      this.sicherungsFehler = null;
    } catch (e) { this.sicherungsFehler = e.message || String(e); }
  }
  // Verlauf in der App: bis zu 2 aeltere Staende (mit "vorher" also 3 Eintraege), frueheste alle 10 Minuten (erzwungen z. B. vor einem Update).
  // Schutz vor versehentlichem Loeschen; beim Deinstallieren sind sie weg. Ein Fehler hier blockiert das Speichern nicht.
  async merkeStand(erzwungen) {
    if (!Object.keys(this.zustand.titel).length) return;
    try {
      const keys = (await this.adapter.keys()).filter((k) => String(k).startsWith("stand-")).sort();
      const jetzt = this.jetzt().getTime();
      if (!erzwungen && keys.length && jetzt - Number(keys[keys.length - 1].slice(6)) < 6e5) return;
      for (const k of keys.slice(0, Math.max(0, keys.length - 1))) await this.adapter.delete(k);
      await this.adapter.set("stand-" + Math.max(jetzt, keys.length ? Number(keys[keys.length - 1].slice(6)) + 1 : 0), { format: "backup", zeit: new Date(jetzt).toISOString(), zustand: this.zustand });
    } catch (e) { this.sicherungsFehler = e.message || String(e); }
  }
  async sicherungen() {
    const eintrag = async (key, art) => { const e = await this.adapter.get(key); return e && gueltig(e.zustand) ? { key, zeit: e.zeit, titel: Object.keys(e.zustand.titel).length, art } : null; };
    const keys = (await this.adapter.keys()).filter((k) => String(k).startsWith("stand-")).sort().reverse().slice(0, 2);
    const liste = [await eintrag("backup-vorher", "vorher")];
    for (const k of keys) liste.push(await eintrag(k, "stand"));
    return liste.filter(Boolean);
  }
  async wiederherstellen(key) {
    const e = await this.adapter.get(key);
    if (!e) throw new Error("Sicherung nicht gefunden");
    if (!gueltig(e.zustand)) throw new Error("Sicherung ist unbrauchbar");
    const stand = await this.adapter.get("zustand");
    const z = e.zustand;
    if (!Array.isArray(z.arten)) z.arten = standardArten();
    z.kategorien = bereinigeFrueheres(ergaenzeStandard(z.kategorien), z.titel);
    z.rev = stand && typeof stand.rev === "number" ? stand.rev : (z.rev || 0); // sonst wuerde der Mehrfach-Tab-Abgleich den alten Stand wieder auffuellen
    this.zustand = z;
    await this.speichern(); // sichert dabei den bisherigen Stand als "backup-vorher" (rueckgaengig moeglich)
  }
  // ---- Fremde Profile (Teilen): getrennt von den eigenen Daten, als geprueftes Paket (Base64url) gespeichert ----
  fremdeProfile() {
    return Object.entries(this.zustand.fremde).map(([profilId, e]) => ({ profilId, name: e.name, importiertAm: e.importiertAm, titelAnzahl: e.titelAnzahl })).sort((a, b) => a.name.localeCompare(b.name, "de"));
  }
  fremdesProfil(profilId) {
    if (!Object.hasOwn(this.zustand.fremde, profilId)) return null;
    const e = this.zustand.fremde[profilId];
    this._profile = this._profile || new Map();
    const da = this._profile.get(profilId);
    if (da && da.paket === e.paket) return da.profil;
    const profil = dekodiere(vonBase64url(e.paket));
    this._profile.set(profilId, { paket: e.paket, profil });
    return profil;
  }
  async profilHinzufuegen(profil, roh) {
    if (profil.profilId === this.zustand.profilId) throw new Error("Das ist dein eigenes Profil.");
    const neu = !Object.hasOwn(this.zustand.fremde, profil.profilId);
    if (neu && Object.keys(this.zustand.fremde).length >= 20) throw new Error("Mehr als 20 fremde Profile sind nicht möglich. Entferne zuerst eines.");
    this.zustand.fremde[profil.profilId] = { name: profil.name || "Ohne Namen", importiertAm: this.jetzt().toISOString(), titelAnzahl: Object.keys(profil.titel).length, paket: nachBase64url(roh) };
    await this.speichern();
    return { neu };
  }
  async profilEntfernen(profilId) {
    if (Object.hasOwn(this.zustand.fremde, profilId)) { delete this.zustand.fremde[profilId]; await this.speichern(); }
  }
  setzeName(name) { this.zustand.name = name && name.trim() ? name.trim() : null; }
  titelHinzufuegen(titel) {
    const da = Object.hasOwn(this.zustand.titel, titel.id) ? this.zustand.titel[titel.id] : undefined;
    if (da) return { titel: da, neu: false };
    this.zustand.titel[titel.id] = titel;
    return { titel, neu: true };
  }
  titelEntfernen(id) { delete this.zustand.titel[id]; }
  sichtungHinzufuegen(titelId, sichtung) {
    const t = Object.hasOwn(this.zustand.titel, titelId) ? this.zustand.titel[titelId] : undefined;
    if (!t) throw new Error("Titel nicht gefunden: " + titelId);
    t.sichtungen.push(sichtung);
    delete t.geplant; // wer eine Bewertung anlegt, hat den Titel gesehen
    return sichtung;
  }
}
