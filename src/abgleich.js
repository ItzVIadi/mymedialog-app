import { statusVon } from "./status.js";
import { suchSchluessel } from "./suchtext.js";
// Vergleicht ein fremdes Profil mit der eigenen Bibliothek und uebernimmt Titel auf die Merkliste ("Noch anschauen").
import { newTitel, setzeGeplant, istGeplant, gesamtWertung, geltend } from "./model.js";

const norm = (s) => suchSchluessel(s || "").trim().replace(/\s+/g, " "); // ohne Akzente: "Pokémon" = "Pokemon"
const jahrGleich = (a, b) => !a || !b || String(a) === String(b);

// Fuer jeden Titel des Profils: "habe" (gleiche Kennung), "vielleicht" (gleicher Name und gleiche Art, Jahr passt) oder "fehlt".
export function abgleich(zustand, profil) {
  const eigene = Object.values(zustand.titel);
  return Object.values(profil.titel).map((t) => {
    if (Object.hasOwn(zustand.titel, t.id)) return { t, status: "habe", mein: zustand.titel[t.id] };
    const n = norm(t.titel);
    const mein = eigene.find((e) => e.art === t.art && jahrGleich(e.jahr, t.jahr) && [e.titel].concat(e.titelAlt || []).some((x) => norm(x) === n));
    return mein ? { t, status: "vielleicht", mein } : { t, status: "fehlt", mein: null };
  });
}

// Legt den Titel in die eigene Bibliothek, ohne fremde Wertung und Notiz (Genres und Kategorien: holeTitel in uebernehmen.js). Gibt {neu} zurueck; ist er schon da, bleibt alles wie es ist.
// geplant: "Noch anschauen", sonst "Angeschaut".
export function uebernehmeTitel(bib, t, geplant = true) {
  const z = bib.zustand;
  if (!z.arten.some((a) => a.id === t.art)) { const n = t.art.charAt(0).toUpperCase() + t.art.slice(1); z.arten = z.arten.concat([{ id: t.art, name: n, plural: n }]); }
  const n = newTitel({ art: t.art, titel: t.titel, jahr: t.jahr, quelle: t.quelle, quelleId: t.quelleId });
  n.id = t.id;
  setzeGeplant(n, geplant);
  return bib.titelHinzufuegen(n);
}

// Mittelwert je Kategorie ueber alle Bewertungen, die diese Kategorie bewertet haben ({kategorieId: Mittelwert}).
export function kategorieMittel(t) {
  const summe = {}, anzahl = {};
  for (const s of t.sichtungen || []) for (const [k, v] of Object.entries(geltend(s.punkte))) { summe[k] = (summe[k] || 0) + v; anzahl[k] = (anzahl[k] || 0) + 1; }
  return Object.fromEntries(Object.keys(summe).map((k) => [k, summe[k] / anzahl[k]]));
}

// Abstand der Mittelwerte (du gegen die andere Person), null wenn einer von beiden nichts bewertet hat.
export function unterschied(r) {
  if (!r.mein) return null;
  const a = gesamtWertung(r.t), b = gesamtWertung(r.mein);
  return a === null || b === null ? null : Math.abs(a - b);
}

// Beide haben den Titel gesehen (bei dir nicht auf der Merkliste).
export const beideGesehen = (r) => (r.status === "habe" || r.status === "vielleicht") && !!r.mein && !istGeplant(r.mein) && (statusVon(r.mein) === "gesehen" || gesamtWertung(r.mein) !== null);
