// Die Bibliothek als lesbares PDF (zum Ansehen und Ausdrucken, nicht zum Einspielen).
import { neuesPdf } from "./pdf.js";
import { gesamtWertung, durchschnitt, staffelWert, punkteMittel, geltend, hatGesamt, datumText, heuteLokal } from "./model.js";
import { statusVon, statusName, standText } from "./status.js";
import { genresVon } from "./genres.js";
import { kategorieName } from "./categories.js";
import { sortiereTitel, formatWertung } from "./sortierung.js";

const RAND = 48, UNTEN = 790;
const noten = (zustand, punkte) => Object.entries(geltend(punkte)).map(([id, w]) => kategorieName(zustand.kategorien || [], id) + " " + w).join(" · ");
const viele = (n) => n + " Titel";

export async function listePdf(zustand, { male = null, heute = heuteLokal() } = {}) {
  const pdf = neuesPdf({ male, titel: "MyMedialog – Bibliothek" }), platz = pdf.BREIT - 2 * RAND;
  let y = 0;
  const neueSeite = () => { pdf.seite(); y = RAND + 6; };
  const brauche = (h) => { if (y + h > UNTEN) neueSeite(); };
  const zeilen = (text, { x = 0, g = 9, fett = false, grau = 0.25, nach = 0 } = {}) => {
    for (const z of pdf.umbruch(text, platz - x, fett, g)) { brauche(g * 1.4); y += g * 1.4; pdf.text(z, RAND + x, y, { g, fett, grau }); }
    y += nach;
  };
  const alle = Object.values(zustand.titel || {}), merk = alle.filter((t) => statusVon(t) === "geplant"), gesehen = alle.filter((t) => statusVon(t) !== "geplant");

  neueSeite();
  y += 14; pdf.text("Meine Bibliothek", RAND, y, { g: 22, fett: true }); y += 8;
  zeilen([zustand.name, "Stand " + datumText(heute), viele(gesehen.length), merk.length ? merk.length + " auf der Merkliste" : ""].filter(Boolean).join(" · "), { g: 10, grau: 0.35 });
  const ueberschrift = (text, n) => { brauche(70); y += 30; pdf.text(text, RAND, y, { g: 14, fett: true }); const s = viele(n); pdf.text(s, RAND + platz - pdf.breite(s, false, 9), y, { g: 9, grau: 0.35 }); y += 6; pdf.linie(RAND, RAND + platz, y, 0.6); y += 4; };

  function titel(t) {
    const w = gesamtWertung(t), wert = w === null ? "" : formatWertung(w) + " / 10", breit = wert ? pdf.breite(wert, true, 11) + 12 : 0;
    const name = pdf.umbruch(t.titel, platz - breit, true, 11);
    brauche(name.length * 15 + 32); y += 5;
    name.forEach((z, i) => { y += 15; pdf.text(z, RAND, y, { g: 11, fett: true }); if (!i && wert) pdf.text(wert, RAND + platz - breit + 12, y, { g: 11, fett: true }); });
    zeilen([t.jahr, statusVon(t) === "geplant" ? "" : statusName(t), standText(zustand, t), t.favorit ? "Favorit" : "", genresVon(t).join(", ")].filter(Boolean).join(" · ") || "Ohne Angaben", { grau: 0.4 });
    for (const s of t.sichtungen || []) {
      const d = durchschnitt(s);
      zeilen([s.name || "Bewertung", d === null ? "" : formatWertung(d) + " / 10", s.datum ? datumText(s.datum) : "", s.ton ? "Ton: " + s.ton : "", s.untertitel ? "Untertitel: " + s.untertitel : ""].filter(Boolean).join(" · "), { x: 12, fett: true, grau: 0.15 });
      if (noten(zustand, s.punkte)) zeilen(noten(zustand, s.punkte), { x: 12 });
      if (s.notiz) zeilen("Notiz: " + s.notiz, { x: 12 });
      for (const st of s.staffeln || []) {
        const zaehlt = !hatGesamt(s), sw = zaehlt ? staffelWert(st) : null, n = zaehlt ? noten(zustand, st.punkte) : ""; // unter einer allgemeinen Note nur noch die Notizen
        if (sw !== null || st.notiz) zeilen("Staffel " + st.nr + (st.name ? " " + st.name : "") + (sw === null ? "" : " · " + formatWertung(sw) + " / 10") + (n ? " · " + n : ""), { x: 24 });
        if (st.notiz) zeilen("Notiz: " + st.notiz, { x: 24 });
        for (const f of st.folgen || []) {
          const fw = zaehlt && !hatGesamt(st) ? punkteMittel(f.punkte) : null; if (fw === null && !f.notiz) continue;
          zeilen("Staffel " + st.nr + ", Folge " + f.nr + (f.name ? " " + f.name : "") + (fw === null ? "" : " · " + formatWertung(fw) + " / 10 · " + noten(zustand, f.punkte)) + (f.notiz ? " · Notiz: " + f.notiz : ""), { x: 36 });
        }
      }
    }
    y += 5;
  }

  const arten = (zustand.arten || []).map((a) => [a.id, a.plural || a.name]), kennt = new Set(arten.map(([id]) => id));
  if (gesehen.some((t) => !kennt.has(t.art))) arten.push([null, "Weitere"]);
  for (const [id, name] of arten) {
    const liste = gesehen.filter((t) => (id === null ? !kennt.has(t.art) : t.art === id));
    if (!liste.length) continue;
    ueberschrift(name, liste.length); sortiereTitel(liste, "az").forEach(titel);
  }
  if (merk.length) { ueberschrift("Noch anschauen", merk.length); sortiereTitel(merk, "az").forEach(titel); }

  for (let i = 0; i < pdf.seiten; i++) { pdf.waehle(i); const s = "Seite " + (i + 1) + " von " + pdf.seiten; pdf.text("MyMedialog", RAND, 815, { g: 8, grau: 0.45 }); pdf.text(s, RAND + platz - pdf.breite(s, false, 8), 815, { g: 8, grau: 0.45 }); }
  return pdf.fertig();
}
