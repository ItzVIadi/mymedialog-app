// Rueckgaengig fuer alles: Vor jedem Speichern wird festgehalten, was sich geaendert hat; "zurueck" stellt genau das wieder her.
// Unveraenderte Titel teilen sich die Abbilder, deshalb kosten 20 Schritte kaum Speicher. Gilt nur, solange die App offen ist.
import { ausOrdner } from "./gruppen.js";

const TEILE = ["name", "profilId", "kategorien", "arten", "einstellungen", "gruppen", "fremde", "titel"];
const istObjekt = (x) => !!x && typeof x === "object" && !Array.isArray(x);

export function gleich(a, b) {
  if (a === b) return true;
  if (!a || !b || typeof a !== "object" || typeof b !== "object" || Array.isArray(a) !== Array.isArray(b)) return false;
  const da = (o) => Object.keys(o).filter((k) => o[k] !== undefined), ka = da(a);
  return ka.length === da(b).length && ka.every((k) => Object.hasOwn(b, k) && gleich(a[k], b[k]));
}
const setze = (o, k, v) => Object.defineProperty(o, k, { value: v, enumerable: true, writable: true, configurable: true });
// Wie structuredClone, aber Texte (grosse Bilder) werden geteilt statt kopiert.
function kopie(x) {
  if (Array.isArray(x)) return x.map(kopie);
  if (!istObjekt(x)) return x;
  const neu = {};
  for (const k of Object.keys(x)) setze(neu, k, kopie(x[k]));
  return neu;
}
// Abbild des Stands; was sich seit `alt` nicht geaendert hat, ist dasselbe Objekt. Ganz unveraendert: `alt` selbst.
function abbild(z, alt) {
  const neu = {};
  for (const f of TEILE) {
    if (alt && gleich(z[f], alt[f])) { neu[f] = alt[f]; continue; }
    if (!istObjekt(z[f])) { neu[f] = kopie(z[f]); continue; }
    neu[f] = {};
    for (const [k, v] of Object.entries(z[f])) { const a = alt && alt[f] && Object.hasOwn(alt[f], k) ? alt[f][k] : undefined; setze(neu[f], k, a !== undefined && gleich(v, a) ? a : kopie(v)); }
  }
  return alt && TEILE.every((f) => neu[f] === alt[f]) ? alt : neu;
}

const kennung = (x) => (istObjekt(x) ? x.id ?? (x.quelleId !== undefined ? x.quelle + ":" + x.quelleId : undefined) : undefined);
const mitKennung = (l) => Array.isArray(l) && l.every((x) => kennung(x) !== undefined);
function wendeListeAn(ziel, von, nach) {
  const nachId = (l) => new Map(l.map((x) => [kennung(x), x])), z = nachId(ziel), v = nachId(von), n = nachId(nach), aus = [];
  for (const [id, x] of n) {
    if (z.has(id)) { if (v.has(id)) wendeAn(z.get(id), v.get(id), x); aus.push(z.get(id)); }
    else if (!v.has(id) || !gleich(v.get(id), x)) aus.push(kopie(x));
  }
  return aus.concat(ziel.filter((x) => !n.has(kennung(x)) && !v.has(kennung(x)))); // inzwischen Dazugekommenes (anderes Fenster) bleibt
}
// Setzt in `ziel` nur das um, was sich zwischen `von` und `nach` unterscheidet. Objekte bleiben dieselben (offene Ansichten zeigen darauf).
// Nur eigene Felder lesen, damit ein Schluessel wie __proto__ aus einer fremden Datei nie an Object.prototype kommt.
const eigen = (o, k) => (Object.hasOwn(o, k) ? o[k] : undefined);
function wendeAn(ziel, von, nach) {
  for (const k of new Set([...Object.keys(von), ...Object.keys(nach)])) {
    const v = eigen(von, k), n = eigen(nach, k), z = eigen(ziel, k);
    if (gleich(v, n)) continue;
    if (n === undefined) delete ziel[k];
    else if (istObjekt(v) && istObjekt(n) && istObjekt(z)) wendeAn(z, v, n);
    else if (mitKennung(v) && mitKennung(n) && mitKennung(z)) setze(ziel, k, wendeListeAn(z, v, n));
    else setze(ziel, k, kopie(n));
  }
}

const FELDER = [["favorit", "Favorit bei "], ["geplant", "Status von "], ["status", "Status von "], ["fortschritt", "Stand von "], ["bild", "Bild von "], ["titel", "Name von "], ["jahr", "Jahr von "], ["eigeneGenres", "Genres von "], ["vorgemerkt", "Kategorien von "], ["folgenPlan", "Staffeln und Folgen von "], ["gruppe", "Ordner von "]];
const unterschied = (a = {}, b = {}) => {
  const x = a || {}, y = b || {}, ids = [...new Set([...Object.keys(x), ...Object.keys(y)])];
  return { neu: ids.filter((k) => !Object.hasOwn(x, k)), weg: ids.filter((k) => !Object.hasOwn(y, k)), anders: ids.filter((k) => Object.hasOwn(x, k) && Object.hasOwn(y, k) && !gleich(x[k], y[k])) };
};
// Kurzer Text, was geaendert wurde (steht nach dem Zuruecknehmen in der Leiste).
export function beschreibe(a, b) {
  const t = unterschied(a.titel, b.titel), g = unterschied(a.gruppen, b.gruppen), q = (s) => "„" + s + "“";
  if (g.weg.length) return "Ordner " + q(a.gruppen[g.weg[0]].name) + " aufgelöst";
  if (g.neu.length) return "Ordner " + q(b.gruppen[g.neu[0]].name) + " angelegt";
  if (t.weg.length) return (t.weg.length === 1 ? q(a.titel[t.weg[0]].titel) : t.weg.length + " Titel") + " gelöscht";
  if (t.neu.length) return (t.neu.length === 1 ? q(b.titel[t.neu[0]].titel) : t.neu.length + " Titel") + " hinzugefügt";
  if (t.anders.length === 1) {
    const x = a.titel[t.anders[0]], y = b.titel[t.anders[0]], n = y.sichtungen.length - x.sichtungen.length;
    if (!gleich(x.sichtungen, y.sichtungen)) return "Bewertung von " + q(y.titel) + (n > 0 ? " gespeichert" : n < 0 ? " gelöscht" : " geändert");
    const f = FELDER.find(([k]) => !gleich(x[k], y[k]));
    return (f ? f[1] : "Änderung an ") + q(y.titel);
  }
  if (g.anders.length) return "Ordner " + q(b.gruppen[g.anders[0]].name) + " geändert";
  if (t.anders.length) return t.anders.length + " Titel geändert";
  const p = unterschied(a.fremde, b.fremde);
  if (p.weg.length) return "Profil von " + q(a.fremde[p.weg[0]].name) + " entfernt";
  if (p.neu.length || p.anders.length) return "Profil von " + q(b.fremde[p.neu[0] || p.anders[0]].name) + " hinzugefügt";
  if (!gleich(a.name, b.name)) return "Dein Name";
  if (!gleich(a.einstellungen, b.einstellungen)) return "Einstellung";
  if (!gleich(a.arten, b.arten)) return "Neue Art";
  return "Eigene Kategorie";
}

export const SCHRITTE = 20;
const TIPP_PAUSE = 1500; // so lange zaehlt Tippen im selben Feld als ein Schritt

// Schritte: {stand} = gespeicherte Aenderung, {form} = Eingabe in einem offenen Formular, {tat} = eigene Ruecknahme.
export class Verlauf {
  constructor(hole, beiAenderung = () => {}) { this.hole = hole; this.melde = beiAenderung; this.liste = []; this.vorListe = []; this.formulare = new Map(); this.letztes = abbild(hole(), null); }
  _rein(e, neu = true) { if (neu) this.vorListe = []; this.liste.push(e); if (this.liste.length > SCHRITTE) this.liste.shift(); this.melde(); return e; }
  // Vor jedem Speichern. still: gehoert zu keinem eigenen Schritt (z. B. automatisch Nachgeladenes).
  halteFest(still = false) {
    const neu = abbild(this.hole(), this.letztes), alt = this.letztes;
    if (neu === alt) return null;
    this.letztes = neu;
    // Der erste Name beim Einrichten ist kein Schritt: Zurueck fuehrte wieder zur Namensfrage.
    return still || (!alt.name && neu.name) ? null : this._rein({ art: "stand", vorher: alt, nachher: neu, text: beschreibe(alt, neu) });
  }
  tat(text, zurueck) { return this._rein({ art: "tat", text, zurueck }); }

  // Ein offenes Formular: setze(wert) stellt eine fruehere Eingabe wieder her.
  meldeFormular(key, setzeWert) { this.formulare.set(key, setzeWert); this.melde(); return () => { if (this.formulare.get(key) === setzeWert) { this.formulare.delete(key); this.melde(); } }; }
  // quelle = Eingabefeld (Ziehen und Tippen im selben Feld ist ein Schritt), fertig = Regler losgelassen.
  formSchritt(key, vorher, nachher, text, quelle = null, { regler = false, fertig = false } = {}, jetzt = Date.now()) {
    const l = this.liste.at(-1), weiter = l && l.art === "form" && l.key === key && quelle && l.quelle === quelle && (regler ? !l.fertig : jetzt - l.zeit < TIPP_PAUSE);
    if (weiter && fertig) l.fertig = true;
    if (gleich(vorher, nachher)) return;
    this.vorListe = [];
    if (!weiter) { this._rein({ art: "form", key, vorher, nachher, text, quelle, fertig, zeit: jetzt }); return; }
    l.nachher = nachher; l.zeit = jetzt;
    if (gleich(l.vorher, nachher)) { this.liste.pop(); this.melde(); }
  }
  vergissFormular(key) { this.liste = this.liste.filter((e) => e.key !== key); this.vorListe = this.vorListe.filter((e) => e.key !== key); this.melde(); }

  // Eingaben in einem gerade nicht offenen Formular warten, bis es wieder offen ist.
  _letzter(l) { return [...l].reverse().find((e) => e.art !== "form" || this.formulare.has(e.key)) || null; }
  naechster() { return this._letzter(this.liste); }
  naechsterVor() { return this._letzter(this.vorListe); }
  // Nimmt den letzten (oder den angegebenen) Schritt zurueck. Ergebnis: der Schritt oder null.
  zurueck(e = this.naechster()) {
    const i = this.liste.indexOf(e);
    if (i < 0) return null;
    this.liste.splice(i, 1);
    this._gehe(e, e.nachher, e.vorher);
    if (e.art !== "tat") this.vorListe.push(e);
    this.melde();
    return e;
  }
  // Doch nicht: den gerade zurueckgenommenen Schritt wiederholen.
  wiederhole(e) { this.vorListe = this.vorListe.filter((x) => x !== e); this._gehe(e, e.vorher, e.nachher); this._rein(e, false); }
  // Wieder vor: den zuletzt zurueckgenommenen Schritt. Nach einer neuen Aenderung gibt es keinen mehr.
  vor() { const e = this.naechsterVor(); if (e) this.wiederhole(e); return e; }
  _gehe(e, von, nach) {
    if (e.art === "stand") { wendeAn(this.hole(), von, nach); this.letztes = abbild(this.hole(), this.letztes); }
    else if (e.art === "form") { const f = this.formulare.get(e.key); if (f) f(nach); }
    else e.zurueck();
  }
}

export function loescheTitel(zustand, id) { ausOrdner(zustand, id); delete zustand.titel[id]; }
export function loescheSichtung(zustand, titelId, sichtungId) { const t = zustand.titel[titelId]; t.sichtungen = t.sichtungen.filter((s) => s.id !== sichtungId); }
