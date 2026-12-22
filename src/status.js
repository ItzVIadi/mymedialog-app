// Wie weit ist man mit einem Titel? "geplant" (Merkliste, t.geplant), "schaut" und "abgebrochen" (t.status), sonst "gesehen".
// Der Stand steht in t.fortschritt = { folge, von } (von = null, wenn die Gesamtzahl unbekannt ist). Status und Stand sind privat.
export const STATUS = [["gesehen", "Angeschaut"], ["schaut", "Schaue gerade"], ["geplant", "Noch anschauen"], ["abgebrochen", "Abgebrochen"]];
const EINHEIT = { manga: "Kapitel", buch: "Seite", film: null, spiel: null };
const HOECHSTENS = 100000;

export const statusVon = (t) => (t.geplant === true ? "geplant" : t.status === "schaut" || t.status === "abgebrochen" ? t.status : "gesehen");
export const statusName = (t) => STATUS.find(([k]) => k === statusVon(t))[1];

const teilVon = (zustand, t) => { const g = t.gruppe && (zustand.gruppen || {})[t.gruppe]; return (g && g.teile.find((x) => x.quelle === t.quelle && x.quelleId === t.quelleId)) || null; };
// Womit wird gezaehlt? null = kein Zaehler (Filme, Spiele, Anime-Filme).
export function einheit(zustand, t) {
  if ((teilVon(zustand, t) || {}).format === "MOVIE") return null;
  return Object.hasOwn(EINHEIT, t.art) ? EINHEIT[t.art] : "Folge";
}

export function setzeStatus(zustand, t, status) {
  if (!STATUS.some(([k]) => k === status)) throw new Error("Unbekannter Status: " + status);
  delete t.geplant; delete t.status;
  if (status === "geplant") t.geplant = true;
  else if (status !== "gesehen") t.status = status;
  if (status === "gesehen") delete t.fortschritt; // fertig: beim naechsten Mal wieder von vorn
  if (status === "schaut" && !t.fortschritt && einheit(zustand, t)) t.fortschritt = { folge: 0, von: (teilVon(zustand, t) || {}).folgen || null };
}

export function weiter(t, schritt = 1) {
  const f = t.fortschritt || (t.fortschritt = { folge: 0, von: null });
  f.folge = Math.max(0, Math.min(f.von || HOECHSTENS, f.folge + schritt));
}
const zahl = (x) => (/^\d{1,6}$/.test(String(x).trim()) ? Number(x) : NaN);
export const standOk = (f) => !!f && Number.isInteger(f.folge) && f.folge >= 0 && f.folge <= HOECHSTENS && (f.von === null || (Number.isInteger(f.von) && f.von >= 1 && f.von <= HOECHSTENS && f.folge <= f.von));
export function setzeStand(t, folge, von) {
  const f = { folge: zahl(folge), von: String(von ?? "").trim() === "" ? null : zahl(von) };
  if (!standOk({ folge: f.folge, von: null }) || (f.von !== null && !standOk({ folge: 0, von: f.von }))) throw new Error("Bitte ganze Zahlen eingeben.");
  if (!standOk(f)) throw new Error("Der Stand kann nicht größer sein als die Gesamtzahl.");
  t.fortschritt = f;
}
export const fertig = (t) => !!(t.fortschritt && t.fortschritt.von && t.fortschritt.folge >= t.fortschritt.von);

// "Folge 7 von 12"; leer, wenn es nichts zu zaehlen gibt.
export function standText(zustand, t) {
  const e = einheit(zustand, t), f = t.fortschritt;
  if (!e || !f) return "";
  if (!f.folge) return e === "Kapitel" ? "Noch kein Kapitel" : "Noch keine " + e;
  return e + " " + f.folge + (f.von ? " von " + f.von : "");
}

// Was andere sehen duerfen: nie die Merkliste; Angefangenes und Abgebrochenes nur, wenn es bewertet ist (ohne Status und Stand).
export const teilbar = (t) => statusVon(t) === "gesehen" || (t.geplant !== true && (t.sichtungen || []).length > 0);
