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

// Wie viele Titel stecken in der Datei? null = nicht lesbar
export async function titelInDatei(text) {
  try { const z = JSON.parse(await ausDatei(text)).zustand; return Object.keys(z.titel).length; } catch (_) { return null; }
}
