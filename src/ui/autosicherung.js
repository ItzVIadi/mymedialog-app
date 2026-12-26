import { importiere } from "../exportimport.js";
import { alsDatei, ausDatei, titelInDatei, werInDatei, jePerson, gleicherName } from "../sicherungsdatei.js";
import { ALT_BASIS, DATEI_ENDE, VORHER_ENDE, basisName, heisstNach, vorherFaellig, istTagesdatei, lohntSich, buendler } from "../autosicherung.js";
import { zaehleStand, darfVonSelbst } from "../sicherungshinweis.js";
import { istNativ, gemerkteDatei, letzteSicherung, merkeSicherung, merkeDateiFehler, dateiFehler } from "./sicherung.js";

// Android-App: Der Nutzer waehlt EINMAL einen Ordner, danach schreibt die App selbst dorthin (Plugin "Ordner").
const plugin = () => (istNativ() ? window.Capacitor.Plugins.Ordner : null);
const ZULETZT = "mymedialog.ordner-zuletzt", FEHLER = "mymedialog.ordner-fehler", STAND = "mymedialog.ordner-stand", VORHER_ZEIT = "mymedialog.ordner-vorher", AUFGERAEUMT = "mymedialog.ordner-aufgeraeumt",
  NAME = "mymedialog.ordner-name", NAME_VORHER = "mymedialog.ordner-name-vorher", NAME_EIGENE = "mymedialog.datei-name", FREMD = "mymedialog.ordner-fremd"; // so heissen die Dateien gerade (ohne Ende)
const merke = (k, v) => { try { if (v) localStorage.setItem(k, v); else localStorage.removeItem(k); } catch (_) {} };
const lies = (k) => { try { return localStorage.getItem(k); } catch (_) { return null; } };

export const ordnerMoeglich = () => !!plugin();
export const ordnerZuletzt = () => lies(ZULETZT);
export const ordnerFehler = () => lies(FEHLER);
const melde = () => window.dispatchEvent(new Event("mymedialog-ordner"));
// Steckt der jetzige Stand (Speicherzaehler `rev`) schon in der automatischen Sicherung?
export const ordnerAktuell = (zustand) => lies(STAND) === String(zustand.rev || 0);
export async function ordnerStatus() {
  if (!plugin()) return { gewaehlt: false };
  try { return await plugin().status(); } catch (_) { return { gewaehlt: false }; }
}

// Wohin die Automatik schreibt: in die ausgewaehlte Datei, sonst in den Ordner. Es gibt immer nur EINE aktuelle Datei.
export const wartet = (zustand) => { const l = letzteSicherung(); return !!l && !darfVonSelbst(l, zaehleStand(zustand).titel); };
export const ordnerVorher = () => lies(VORHER_ZEIT);

// So heissen die beiden Dateien im Ordner (fuer die Anzeige)
export const ordnerNamen = (zustand) => ({ datei: (lies(NAME) || basisName(zustand.name)) + DATEI_ENDE, vorher: (lies(NAME_VORHER) || basisName(zustand.name)) + VORHER_ENDE });
// Gehoert diese Datei zu meinem Profil? Unlesbares, namenloses und vom Nutzer Abgelehntes nicht.
async function istMeine(d, name) {
  let fremd = []; try { fremd = JSON.parse(lies(FREMD)) || []; } catch (_) {}
  if (!d || fremd.includes(d.name)) return false;
  const w = await werInDatei(d.data);
  return !!w && !!w.name && gleicherName(w.name, name);
}
// Hat sich der Profilname geaendert (oder hiessen sie noch wie bis 0.16.0), werden die vorhandenen Dateien umbenannt, statt neue danebenzulegen.
// Nie eine fremde Datei umbenennen oder ueberschreiben: Als eigene gilt nur, was diese App hier schon schreibt oder was meinen Profilnamen enthaelt. Ist der Name belegt, kommt "-2" dahinter.
// Fehler beim Lesen des Ordners gehen weiter nach oben: dann wird gar nichts geschrieben.
async function benenneUm(zustand) {
  const wunsch = basisName(zustand.name);
  if (lies(NAME) === wunsch && lies(NAME_VORHER) === wunsch) return ordnerNamen(zustand);
  const dateien = (await plugin().lesen()).dateien, finde = (n) => dateien.find((d) => d.name === n), schonHier = !!lies(ZULETZT);
  let soll = wunsch;
  for (const [k, ende] of [[NAME, DATEI_ENDE], [NAME_VORHER, VORHER_ENDE]]) {
    const hat = lies(k) || ALT_BASIS, quelle = finde(hat + ende), ziel = finde(soll + ende);
    const eigen = !!quelle && (!!lies(k) || schonHier || (await istMeine(quelle, zustand.name)));
    let neu = soll;
    if (hat === soll ? !eigen && ziel : ziel) {
      if (eigen) neu = hat; // meine heisst noch anders, der neue Name ist belegt
      else if (!(await istMeine(ziel, zustand.name))) { let n = 2; while (finde(soll + "-" + n + DATEI_ENDE) || finde(soll + "-" + n + VORHER_ENDE)) n++; neu = soll + "-" + n; }
    } else if (hat !== soll && eigen) {
      try { if (!(await plugin().umbenennen({ von: hat + ende, nach: soll + ende })).ok) neu = hat; } catch (_) { neu = hat; }
    }
    merke(k, neu); soll = neu; // die aeltere Datei heisst wie die aktuelle
  }
  return ordnerNamen(zustand);
}
// Name der vom Nutzer ausgewaehlten Datei ("" = keine). Traegt sie noch einen Namen, den die App vorgeschlagen hat, bekommt sie den neuen; selbst benannte bleiben.
export async function eigeneDatei(zustand) {
  const name = await gemerkteDatei(), soll = basisName(zustand.name);
  if (!name) return "";
  if (heisstNach(name, soll)) { merke(NAME_EIGENE, soll); return name; }
  if (!heisstNach(name, lies(NAME_EIGENE) || ALT_BASIS)) return name;
  try { if ((await window.Capacitor.Plugins.Speichern.umbenennen({ name: soll + DATEI_ENDE })).ok) merke(NAME_EIGENE, soll); } catch (_) { /* dieser Speicherort kann nicht umbenennen: der alte Name bleibt */ }
  return gemerkteDatei();
}

// true = Datei geschrieben. Ohne Ordner, ohne Titel oder bei Fehler false (der Fehler wird gemerkt und angezeigt).
// Sind viel weniger Titel da als in der Datei, bleibt sie stehen, bis der Nutzer es selbst will (`trotzdem`).
export async function sichereInOrdner(zustand, { trotzdem = false } = {}) {
  if (!plugin() || !lohntSich(zustand) || !(await ordnerStatus()).gewaehlt) return false;
  if (!trotzdem && wartet(zustand)) { melde(); return false; }
  const rev = String(zustand.rev || 0), stand = JSON.parse(JSON.stringify({ titel: zustand.titel, gruppen: zustand.gruppen })), text = await alsDatei(zustand); // Stand festhalten: waehrend des Schreibens kann weiter getippt werden
  const eigene = await eigeneDatei(zustand);
  try {
    const namen = await benenneUm(zustand);
    await hebeAelterenAuf(eigene, trotzdem, namen);
    if (!eigene || !(await ersetzeEigene(eigene, text))) await plugin().schreiben({ name: namen.datei, data: text });
    merke(ZULETZT, new Date().toISOString()); merke(FEHLER, null); merkeSicherung(stand); merke(STAND, rev);
    await raeumeTagesdateienAuf(zustand, eigene);
    return true;
  } catch (e) { (e && e.eigene ? merkeDateiFehler : (t) => merke(FEHLER, t))(String((e && e.message) || e)); return false; }
  finally { melde(); }
}

// Die vom Nutzer ausgewaehlte Datei ersetzen. Nie ein Fenster von selbst (`nurErsetzen`). false = es gibt sie nicht mehr.
async function ersetzeEigene(name, text) {
  let r;
  try { r = await window.Capacitor.Plugins.Speichern.speichern({ name, data: text, mime: "application/json", ersetzen: true, nurErsetzen: true }); }
  catch (e) { throw Object.assign(new Error(String((e && e.message) || e)), { eigene: true }); }
  return !!(r && r.gespeichert);
}

// Einmal in der Woche: Was bisher in der Datei steht (also der Stand von frueher), wird die aeltere Datei. `sofort`: gleich geht eine vollere Sicherung verloren.
async function hebeAelterenAuf(eigene, sofort, namen) {
  if (!sofort && !vorherFaellig(lies(VORHER_ZEIT))) return;
  try {
    const alt = eigene ? (await window.Capacitor.Plugins.Speichern.lesen()).data : ((await plugin().lesen()).dateien.find((d) => d.name === namen.datei) || {}).data;
    if (!alt || !(await titelInDatei(alt))) return; // noch keine oder nicht lesbar: nie etwas Kaputtes aufheben
    await plugin().schreiben({ name: namen.vorher, data: alt });
    merke(VORHER_ZEIT, new Date().toISOString());
  } catch (_) { /* die aktuelle Datei ist wichtiger; naechstes Mal wieder */ }
}

// Bis 0.15.10 gab es eine Datei je Wochentag. Weg damit, sobald der neue Stand geschrieben ist und nicht viel weniger enthaelt.
// Nur die mit meinem Profilnamen: lieber bleibt eine alte Datei liegen, als dass die eines anderen verschwindet.
async function raeumeTagesdateienAuf(zustand, eigene) {
  if (lies(AUFGERAEUMT)) return;
  try {
    const alte = [];
    for (const d of (await plugin().lesen()).dateien) if (istTagesdatei(d.name) && d.name !== eigene && (await istMeine(d, zustand.name))) alte.push(d);
    const zahlen = await Promise.all(alte.map((d) => titelInDatei(d.data)));
    if (alte.length && !darfVonSelbst({ titel: Math.max(0, ...zahlen.map((n) => n || 0)) }, zaehleStand(zustand).titel)) return;
    if (alte.length) await plugin().aufraeumen({ ausser: eigene, nur: alte.map((d) => d.name) });
    merke(AUFGERAEUMT, "1");
  } catch (_) { /* stoert nicht, naechstes Mal wieder */ }
}

// Liegen Sicherungen mehrerer Personen im Ordner (oder eine mit anderem Namen), entscheidet der Nutzer, welche seine ist.
async function waehlePerson(liste, ich) {
  const meine = ich ? liste.find((p) => gleicherName(p.name, ich)) : liste.length === 1 ? liste[0] : null;
  return meine || liste.find((p) => confirm("Ist das deine Sicherung?\n\n„" + (p.name || "Ohne Namen") + "“, " + p.titel + " Titel" + (Date.parse(p.zeit) ? ", vom " + new Date(p.zeit).toLocaleDateString("de-DE") : ""))) || null;
}

// Ordner waehlen. Ist die Bibliothek leer und liegt dort eine Sicherung, wird sie eingespielt.
// Ergebnis: { gewaehlt, wiederhergestellt } (wiederhergestellt = Anzahl Titel).
export async function waehleOrdner(ctx) {
  const r = await plugin().waehlen();
  if (!r || !r.gewaehlt) return { gewaehlt: false, wiederhergestellt: 0 };
  const { bib } = ctx;
  let wiederhergestellt = 0;
  for (const k of [AUFGERAEUMT, VORHER_ZEIT, NAME, NAME_VORHER, FREMD, ZULETZT]) merke(k, null); // neuer Ordner: nichts darin gilt von selbst als eigene Datei
  const dateien = (await plugin().lesen()).dateien;
  if (!lohntSich(bib.zustand)) {
    const beste = await waehlePerson(await jePerson(dateien), bib.zustand.name);
    if (!beste && dateien.length) merke(FREMD, JSON.stringify(dateien.map((d) => d.name))); // „Nein“ heisst: nicht meine, also nie anfassen
    if (beste) {
      const vorher = bib.zustand;
      bib.zustand = importiere(await ausDatei(beste.data), vorher).zustand;
      try { await ctx.speichern(); } catch (e) { bib.zustand = vorher; throw e; }
      wiederhergestellt = Object.keys(bib.zustand.titel).length;
    }
  } else if (!(await gemerkteDatei())) {
    // Liegt dort schon eine vollere Sicherung (z. B. nach einer Neuinstallation), wird sie nicht von selbst ersetzt.
    let da = null;
    for (const b of [ALT_BASIS, basisName(bib.zustand.name)]) { const d = dateien.find((x) => x.name === b + DATEI_ENDE); if (!da && (await istMeine(d, bib.zustand.name))) da = d; }
    const n = da ? await titelInDatei(da.data) : null;
    if (n && !darfVonSelbst({ titel: n }, zaehleStand(bib.zustand).titel)) merkeSicherung(JSON.parse(await ausDatei(da.data)).zustand);
  }
  await sichereInOrdner(bib.zustand);
  return { gewaehlt: true, wiederhergestellt };
}

// Ein Knopf, fertig: Ab Android 10 darf die App ihre eigenen Dateien ohne Nachfrage in "Dokumente/MyMedialog" ablegen.
// Auf aelteren Geraeten bleibt es beim Ordner-Fenster. true = eingeschaltet.
export async function schalteEin(ctx) {
  if (!(await ordnerStatus()).einfachMoeglich) return (await waehleOrdner(ctx)).gewaehlt;
  await plugin().einschalten();
  if (lohntSich(ctx.bib.zustand) && !wartet(ctx.bib.zustand) && !(await sichereInOrdner(ctx.bib.zustand))) { const grund = ordnerFehler() || dateiFehler(); await schalteAus(); throw new Error(grund || "Schreiben fehlgeschlagen"); }
  return true;
}
export async function schalteAus() { await plugin().ausschalten(); for (const k of [ZULETZT, FEHLER, STAND, VORHER_ZEIT]) merke(k, null); merkeDateiFehler(null); }

let schreiber = null;
// Nach jedem Speichern aufrufen: schreibt gebuendelt kurz danach.
export function planeSicherung(bib) {
  if (!plugin()) return;
  if (!schreiber) {
    schreiber = buendler(() => sichereInOrdner(bib.zustand), 3000);
    document.addEventListener("visibilitychange", () => { if (document.visibilityState === "hidden") schreiber.sofort(); });
  }
  schreiber.plane(); melde();
}
// Beim Start: Wurde die App beendet, bevor die letzte Aenderung in der Sicherung stand, jetzt nachholen.
export function holeSicherungNach(bib) { if (plugin() && lohntSich(bib.zustand) && !ordnerAktuell(bib.zustand)) planeSicherung(bib); }

// Vor einem Update: Stand in der App festhalten und in den Ordner schreiben. false = der Nutzer will doch nicht.
export async function sichereVorUpdate(ctx) {
  await ctx.bib.merkeStand(true);
  if (!plugin() || !lohntSich(ctx.bib.zustand)) return true;
  if (!(await ordnerStatus()).gewaehlt) {
    if (confirm("Vor dem Update sichern? Damit schaltest du die automatische Sicherung auf diesem Handy ein.\n\n„Abbrechen“ aktualisiert ohne Sicherungsdatei (deine Daten bleiben beim Update trotzdem erhalten).")) { try { await schalteEin(ctx); } catch (e) { return confirm("Die Sicherung hat nicht geklappt. Trotzdem aktualisieren?"); } }
    return true;
  }
  if (wartet(ctx.bib.zustand)) return true; // die vollere Datei bleibt stehen, der jetzige Stand ist in der App aufgehoben
  return (await sichereInOrdner(ctx.bib.zustand)) || confirm("Die Sicherung hat nicht geklappt. Trotzdem aktualisieren?");
}
