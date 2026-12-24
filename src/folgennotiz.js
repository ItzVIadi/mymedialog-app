// Notiz zu einer Staffel oder Folge, die gerade getippt wird: Beim Neuladen oder Schliessen wartet der Browser nicht auf die Datenbank.
// Deshalb steht sie sofort in localStorage, bis sie gespeichert ist, und wird sonst beim naechsten Start uebernommen.
// Android schreibt localStorage erst Sekunden spaeter auf die Platte. Deshalb steht sie zusaetzlich klein in der Datenbank; der neuere Stand zaehlt.
import { staffelFinden, folgeFinden } from "./model.js";

const PLATZ = "mymedialog.folgen-notiz", KEY = "folgennotiz";
const ablage = () => { try { return globalThis.localStorage || null; } catch (_) { return null; } };
// stelle: { titel, sichtung, nr, name, folge: { nr, name } oder null }
const schreibe = (adapter, wert) => Promise.resolve().then(() => adapter.set(KEY, wert)).catch(() => { /* voll: dann bleibt localStorage */ });
export function notiereFolge(stelle, notiz, adapter, ort = ablage()) {
  const n = { ...stelle, notiz, zeit: Date.now() };
  try { ort.setItem(PLATZ, JSON.stringify(n)); } catch (_) { /* gesperrt oder voll */ }
  schreibe(adapter, n);
}
// Statt zu loeschen bleibt die Uhrzeit stehen: So erkennt der naechste Start einen aelteren Rest in localStorage.
export function vergissFolge(adapter, ort = ablage()) { try { ort.removeItem(PLATZ); } catch (_) { /* gesperrt */ } schreibe(adapter, { zeit: Date.now(), erledigt: true }); }
// Beim Start, vor uebernehmeFolge: Ist der Stand in der Datenbank neuer, gilt er.
export async function gleicheFolgeAb(adapter, ort = ablage()) {
  const d = await adapter.get(KEY); if (!d || typeof d.zeit !== "number") return;
  let n = null; try { n = JSON.parse(ort.getItem(PLATZ)); } catch (_) { /* kaputt */ }
  if (n && n.zeit > d.zeit) return;
  if (d.erledigt) ort.removeItem(PLATZ); else ort.setItem(PLATZ, JSON.stringify(d));
}

// Traegt eine liegengebliebene Notiz in die Bibliothek ein. true = etwas geaendert, dann speichern und erst danach vergissFolge().
export function uebernehmeFolge(zustand, ort = ablage()) {
  let n; try { n = JSON.parse(ort.getItem(PLATZ)); } catch (_) { return false; }
  if (!n || typeof n.notiz !== "string" || !Number.isInteger(n.nr) || (n.folge && !Number.isInteger(n.folge.nr))) return false;
  const t = Object.hasOwn(zustand.titel, n.titel) ? zustand.titel[n.titel] : null, s = t && t.sichtungen.find((x) => x.id === n.sichtung);
  if (!s) return false;
  const an = !!n.notiz, st = staffelFinden(s, n.nr, an, n.name), o = st && n.folge ? folgeFinden(st, n.folge.nr, an, n.folge.name) : st;
  if (!o || (o.notiz || "") === n.notiz) return false;
  if (an) o.notiz = n.notiz; else delete o.notiz;
  return true;
}
