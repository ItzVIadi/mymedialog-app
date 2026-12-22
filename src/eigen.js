import { newTitel } from "./model.js";
import { suchSchluessel } from "./suchtext.js";

export function pruefeJahr(wert) {
  const s = String(wert === null || wert === undefined ? "" : wert).trim();
  if (!s) return null;
  if (!/^\d{4}$/.test(s)) throw new Error("Das Jahr muss eine vierstellige Zahl sein, z. B. 2019.");
  const j = Number(s);
  const max = new Date().getFullYear() + 5;
  if (j < 1850 || j > max) throw new Error("Das Jahr muss zwischen 1850 und " + max + " liegen.");
  return j;
}

const norm = (s) => String(s).trim().toLowerCase().replace(/\s+/g, " ");
const lose = (s) => norm(suchSchluessel(s || ""));

// Gibt es den Titel wahrscheinlich schon? Gleicher Name (auch Zweitname, ohne Akzente) und gleiche Art; verschiedene Jahre sind verschiedene Titel.
export function doppelter(zustand, { titel, art, jahr }) {
  const n = lose(titel);
  if (!n) return null;
  return Object.values(zustand.titel).find((t) => t.art === art && (!t.jahr || !jahr || String(t.jahr) === String(jahr)) && [t.titel].concat(t.titelAlt || []).some((x) => lose(x) === n)) || null;
}

export function erstelleEigenenTitel(zustand, e) {
  const name = String((e && e.titel) || "").trim();
  if (!name || name.length > 200) throw new Error("Bitte einen Namen mit 1 bis 200 Zeichen eingeben.");
  if (!(zustand.arten || []).some((a) => a.id === e.art)) throw new Error("Bitte eine Art wählen.");
  const jahr = pruefeJahr(e.jahr);
  const bild = e.bild || null;
  if (bild !== null && !/^data:image\/(jpeg|png|webp);base64,/.test(bild)) throw new Error("Das Bild ist ungültig. Bitte ein anderes wählen.");
  const da = Object.values(zustand.titel).find((t) => norm(t.titel) === norm(name) && t.art === e.art && (t.jahr || null) === jahr);
  if (da) throw new Error("„" + da.titel + "“ gibt es schon in deiner Bibliothek.");
  return newTitel({ quelle: "eigen", titel: name, art: e.art, jahr, bild });
}
