// Vergleichstext fuer die Suche in der Bibliothek: ohne Gross/Klein, ohne Akzente (é -> e), ß -> ss.
const ohneAkzente = (s) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "");
export const suchSchluessel = (s) => ohneAkzente(String(s).toLowerCase().replace(/ß/g, "ss"));
// Zweite Schreibweise: ä/ö/ü als ae/oe/ue, so wie man sie ohne Umlaut-Taste tippt ("ueber" findet "Über").
export const suchSchluesselUmlaut = (s) => suchSchluessel(String(s).toLowerCase().replace(/ä/g, "ae").replace(/ö/g, "oe").replace(/ü/g, "ue"));

const woerter = (s) => s.match(/[\p{L}\p{N}]+/gu) || [];
// Satzzeichen, Zusammenschreibung und Reihenfolge sind egal: "spiderman" findet "Spider-Man", "titan attack" findet "Attack on Titan".
function passt(t, q) {
  if (t.includes(q)) return true;
  const wt = woerter(t), wq = woerter(q), dicht = wq.join("");
  if (!dicht) return false;
  if (dicht.length >= 4 && wt.join("").includes(dicht)) return true;
  return wq.every((w) => wt.some((x) => (w.length < 3 ? x.startsWith(w) : x.includes(w)))); // sehr kurze Woerter nur am Wortanfang
}

export function passtZuSuche(text, anfrage) {
  const q = String(anfrage || "").trim();
  if (!q) return true;
  return passt(suchSchluessel(text), suchSchluessel(q)) || passt(suchSchluesselUmlaut(text), suchSchluesselUmlaut(q));
}
