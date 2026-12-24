import { exportiere, importiere } from "../exportimport.js";
import { autoName, lohntSich, neuesteSicherung, buendler } from "../autosicherung.js";
import { istNativ } from "./sicherung.js";

// Android-App: Der Nutzer waehlt EINMAL einen Ordner, danach schreibt die App selbst dorthin (Plugin "Ordner").
const plugin = () => (istNativ() ? window.Capacitor.Plugins.Ordner : null);
const ZULETZT = "mymedialog.ordner-zuletzt", FEHLER = "mymedialog.ordner-fehler";
const merke = (k, v) => { try { if (v) localStorage.setItem(k, v); else localStorage.removeItem(k); } catch (_) {} };
const lies = (k) => { try { return localStorage.getItem(k); } catch (_) { return null; } };

export const ordnerMoeglich = () => !!plugin();
export const ordnerZuletzt = () => lies(ZULETZT);
export const ordnerFehler = () => lies(FEHLER);
export async function ordnerStatus() {
  if (!plugin()) return { gewaehlt: false };
  try { return await plugin().status(); } catch (_) { return { gewaehlt: false }; }
}

// true = Datei geschrieben. Ohne Ordner, ohne Titel oder bei Fehler false (der Fehler wird gemerkt und angezeigt).
export async function sichereInOrdner(zustand) {
  if (!plugin() || !lohntSich(zustand) || !(await ordnerStatus()).gewaehlt) return false;
  try {
    await plugin().schreiben({ name: autoName(new Date()), data: exportiere(zustand) });
    merke(ZULETZT, new Date().toISOString()); merke(FEHLER, null);
    return true;
  } catch (e) { merke(FEHLER, String((e && e.message) || e)); return false; }
}

// Ordner waehlen. Ist die Bibliothek leer und liegt dort eine Sicherung, wird sie eingespielt.
// Ergebnis: { gewaehlt, wiederhergestellt } (wiederhergestellt = Anzahl Titel).
export async function waehleOrdner(ctx) {
  const r = await plugin().waehlen();
  if (!r || !r.gewaehlt) return { gewaehlt: false, wiederhergestellt: 0 };
  const { bib } = ctx;
  let wiederhergestellt = 0;
  if (!lohntSich(bib.zustand)) {
    const beste = neuesteSicherung((await plugin().lesen()).dateien);
    if (beste) {
      const vorher = bib.zustand;
      bib.zustand = importiere(beste.data, vorher).zustand;
      try { await ctx.speichern(); } catch (e) { bib.zustand = vorher; throw e; }
      wiederhergestellt = Object.keys(bib.zustand.titel).length;
    }
  }
  await sichereInOrdner(bib.zustand);
  return { gewaehlt: true, wiederhergestellt };
}

// Ein Knopf, fertig: Ab Android 10 darf die App ihre eigenen Dateien ohne Nachfrage in "Dokumente/MyMedialog" ablegen.
// Auf aelteren Geraeten bleibt es beim Ordner-Fenster. true = eingeschaltet.
export async function schalteEin(ctx) {
  if (!(await ordnerStatus()).einfachMoeglich) return (await waehleOrdner(ctx)).gewaehlt;
  await plugin().einschalten();
  if (lohntSich(ctx.bib.zustand) && !(await sichereInOrdner(ctx.bib.zustand))) { const grund = ordnerFehler(); await schalteAus(); throw new Error(grund || "Schreiben fehlgeschlagen"); }
  return true;
}
export async function schalteAus() { await plugin().ausschalten(); merke(ZULETZT, null); merke(FEHLER, null); }

let schreiber = null;
// Nach jedem Speichern aufrufen: schreibt gebuendelt kurz danach.
export function planeSicherung(bib) {
  if (!plugin()) return;
  if (!schreiber) {
    schreiber = buendler(() => sichereInOrdner(bib.zustand), 3000);
    document.addEventListener("visibilitychange", () => { if (document.visibilityState === "hidden") schreiber.sofort(); });
  }
  schreiber.plane();
}

// Vor einem Update: Stand in der App festhalten und in den Ordner schreiben. false = der Nutzer will doch nicht.
export async function sichereVorUpdate(ctx) {
  await ctx.bib.merkeStand(true);
  if (!plugin() || !lohntSich(ctx.bib.zustand)) return true;
  if (!(await ordnerStatus()).gewaehlt) {
    if (confirm("Vor dem Update sichern? Damit schaltest du die automatische Sicherung auf diesem Handy ein.\n\n„Abbrechen“ aktualisiert ohne Sicherungsdatei (deine Daten bleiben beim Update trotzdem erhalten).")) { try { await schalteEin(ctx); } catch (e) { return confirm("Die Sicherung hat nicht geklappt. Trotzdem aktualisieren?"); } }
    return true;
  }
  return (await sichereInOrdner(ctx.bib.zustand)) || confirm("Die Sicherung in den Ordner hat nicht geklappt. Trotzdem aktualisieren?");
}
