import { importiere } from "../exportimport.js";
import { alsDatei, ausDatei, titelInDatei } from "../sicherungsdatei.js";
import { DATEI, VORHER, vorherFaellig, istTagesdatei, lohntSich, neuesteSicherung, buendler } from "../autosicherung.js";
import { zaehleStand, darfVonSelbst } from "../sicherungshinweis.js";
import { istNativ, gemerkteDatei, letzteSicherung, merkeSicherung, merkeDateiFehler, dateiFehler } from "./sicherung.js";

// Android-App: Der Nutzer waehlt EINMAL einen Ordner, danach schreibt die App selbst dorthin (Plugin "Ordner").
const plugin = () => (istNativ() ? window.Capacitor.Plugins.Ordner : null);
const ZULETZT = "mymedialog.ordner-zuletzt", FEHLER = "mymedialog.ordner-fehler", STAND = "mymedialog.ordner-stand", VORHER_ZEIT = "mymedialog.ordner-vorher", AUFGERAEUMT = "mymedialog.ordner-aufgeraeumt";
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

// true = Datei geschrieben. Ohne Ordner, ohne Titel oder bei Fehler false (der Fehler wird gemerkt und angezeigt).
// Sind viel weniger Titel da als in der Datei, bleibt sie stehen, bis der Nutzer es selbst will (`trotzdem`).
export async function sichereInOrdner(zustand, { trotzdem = false } = {}) {
  if (!plugin() || !lohntSich(zustand) || !(await ordnerStatus()).gewaehlt) return false;
  if (!trotzdem && wartet(zustand)) { melde(); return false; }
  const rev = String(zustand.rev || 0), stand = JSON.parse(JSON.stringify({ titel: zustand.titel, gruppen: zustand.gruppen })), text = await alsDatei(zustand); // Stand festhalten: waehrend des Schreibens kann weiter getippt werden
  const eigene = await gemerkteDatei();
  try {
    await hebeAelterenAuf(eigene, trotzdem);
    if (!eigene || !(await ersetzeEigene(eigene, text))) await plugin().schreiben({ name: DATEI, data: text });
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
async function hebeAelterenAuf(eigene, sofort) {
  if (!sofort && !vorherFaellig(lies(VORHER_ZEIT))) return;
  try {
    const alt = eigene ? (await window.Capacitor.Plugins.Speichern.lesen()).data : ((await plugin().lesen()).dateien.find((d) => d.name === DATEI) || {}).data;
    if (!alt || !(await titelInDatei(alt))) return; // noch keine oder nicht lesbar: nie etwas Kaputtes aufheben
    await plugin().schreiben({ name: VORHER, data: alt });
    merke(VORHER_ZEIT, new Date().toISOString());
  } catch (_) { /* die aktuelle Datei ist wichtiger; naechstes Mal wieder */ }
}

// Bis 0.15.10 gab es eine Datei je Wochentag. Weg damit, sobald der neue Stand geschrieben ist und nicht viel weniger enthaelt.
async function raeumeTagesdateienAuf(zustand, eigene) {
  if (lies(AUFGERAEUMT)) return;
  try {
    const alte = (await plugin().lesen()).dateien.filter((d) => istTagesdatei(d.name) && d.name !== eigene);
    const zahlen = await Promise.all(alte.map((d) => titelInDatei(d.data)));
    if (alte.length && !darfVonSelbst({ titel: Math.max(0, ...zahlen.map((n) => n || 0)) }, zaehleStand(zustand).titel)) return;
    if (alte.length) await plugin().aufraeumen({ ausser: eigene });
    merke(AUFGERAEUMT, "1");
  } catch (_) { /* stoert nicht, naechstes Mal wieder */ }
}

// Ordner waehlen. Ist die Bibliothek leer und liegt dort eine Sicherung, wird sie eingespielt.
// Ergebnis: { gewaehlt, wiederhergestellt } (wiederhergestellt = Anzahl Titel).
export async function waehleOrdner(ctx) {
  const r = await plugin().waehlen();
  if (!r || !r.gewaehlt) return { gewaehlt: false, wiederhergestellt: 0 };
  const { bib } = ctx;
  let wiederhergestellt = 0;
  merke(AUFGERAEUMT, null); merke(VORHER_ZEIT, null);
  const dateien = (await plugin().lesen()).dateien;
  if (!lohntSich(bib.zustand)) {
    const beste = neuesteSicherung(dateien);
    if (beste) {
      const vorher = bib.zustand;
      bib.zustand = importiere(await ausDatei(beste.data), vorher).zustand;
      try { await ctx.speichern(); } catch (e) { bib.zustand = vorher; throw e; }
      wiederhergestellt = Object.keys(bib.zustand.titel).length;
    }
  } else if (!(await gemerkteDatei())) {
    // Liegt dort schon eine vollere Sicherung (z. B. nach einer Neuinstallation), wird sie nicht von selbst ersetzt.
    const da = dateien.find((d) => d.name === DATEI), n = da ? await titelInDatei(da.data) : null;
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
