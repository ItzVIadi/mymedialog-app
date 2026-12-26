// Sicherungsdatei: der ganze Stand, gepackt (nur fuer die App lesbar). Aeltere, ungepackte Dateien (Version 1) gehen weiter.
// Vorn stehen Zeit und Anzahl offen, damit man die Datei einordnen kann, ohne sie zu entpacken.
import { exportiere, FORMATE } from "./exportimport.js";
import { packe, entpacke, nachBase64url, vonBase64url } from "./paket.js";

const HOECHSTENS = 100 * 1024 * 1024;

export async function alsDatei(zustand) {
  const o = JSON.parse(exportiere(zustand)), klein = JSON.stringify(o);
  if (typeof CompressionStream !== "function") return klein; // sehr alter Browser: ungepackt
  return JSON.stringify({ format: "mymedialog", version: 2, exportiertAm: o.exportiertAm, titel: Object.keys(zustand.titel || {}).length, daten: nachBase64url(await packe(new TextEncoder().encode(klein))) });
}

// Gibt den Text zurueck, den `importiere` versteht. Alles, was nicht gepackt ist, bleibt unveraendert.
export async function ausDatei(text) {
  let o;
  try { o = JSON.parse(text); } catch (_) { return text; }
  if (!o || !FORMATE.includes(o.format) || o.version !== 2) return text;
  if (typeof DecompressionStream !== "function") throw new Error("Dieser Browser ist zu alt für die Sicherungsdatei");
  try { return new TextDecoder("utf-8", { fatal: true }).decode(await entpacke(vonBase64url(o.daten), HOECHSTENS)); }
  catch (_) { throw new Error("Sicherung ist beschädigt"); }
}

// Wem gehoert die Datei, und wie viele Titel stecken darin? null = nicht lesbar
export async function werInDatei(text) {
  try { const o = JSON.parse(await ausDatei(text)); return { name: typeof o.zustand.name === "string" ? o.zustand.name.trim() : "", titel: Object.keys(o.zustand.titel).length, zeit: String(o.exportiertAm || "") }; } catch (_) { return null; }
}
export const titelInDatei = async (text) => { const w = await werInDatei(text); return w && w.titel; };

export const gleicherName = (a, b) => String(a || "").trim().toLowerCase() === String(b || "").trim().toLowerCase();
// Einspielen mischt die Titel in die eigene Bibliothek: bei der Sicherung eines anderen erst fragen. null = keine Frage noetig
export async function frageBeiFremder(text, zustand) {
  const w = await werInDatei(text);
  if (!w || !w.name || !zustand.name || gleicherName(w.name, zustand.name) || !Object.keys(zustand.titel || {}).length) return null;
  return "Diese Sicherung gehört „" + w.name + "“ (" + w.titel + " Titel), dein Name ist „" + zustand.name + "“.\n\nBeim Einspielen kommen alle diese Titel in deine Bibliothek. Willst du nur sehen, was der andere geschaut hat, lass dir stattdessen über „Teilen“ sein Profil schicken.\n\nTrotzdem einspielen?";
}

// Alle Sicherungen eines Ordners nach Person: je Name nur die juengste, die neueste zuerst.
export async function jePerson(dateien) {
  const m = new Map();
  for (const d of dateien || []) {
    const w = await werInDatei(d.data);
    if (!w) continue;
    const k = w.name.toLowerCase(), da = m.get(k);
    if (!da || w.zeit > da.zeit) m.set(k, { ...w, data: d.data });
  }
  return [...m.values()].sort((a, b) => (a.zeit < b.zeit ? 1 : -1));
}
