// Notiz zu einer Staffel oder Folge, die gerade getippt wird: Beim Neuladen oder Schliessen wartet der Browser nicht auf die Datenbank.
// Deshalb steht sie sofort in localStorage, bis sie gespeichert ist, und wird sonst beim naechsten Start uebernommen.
import { staffelFinden, folgeFinden } from "./model.js";

const PLATZ = "mymedialog.folgen-notiz";
const ablage = () => { try { return globalThis.localStorage || null; } catch (_) { return null; } };
// stelle: { titel, sichtung, nr, name, folge: { nr, name } oder null }
export function notiereFolge(stelle, notiz, ort = ablage()) { try { ort.setItem(PLATZ, JSON.stringify({ ...stelle, notiz })); } catch (_) { /* gesperrt oder voll */ } }
export function vergissFolge(ort = ablage()) { try { ort.removeItem(PLATZ); } catch (_) { /* gesperrt */ } }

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
