// Wie gut passt ein Titel zum Suchbegriff? 1 = genau, 0 = gar nicht. Vertraegt Tippfehler, Satzzeichen, Akzente und Zusatzwoerter.
const ROEMISCH = { ii: "2", iii: "3", iv: "4", v: "5", vi: "6", vii: "7", viii: "8", ix: "9", x: "10" };
export const woerter = (s) => String(s || "").toLowerCase().normalize("NFD").replace(/\p{M}/gu, "").split(/[^\p{L}\p{N}]+/u).filter(Boolean).map((w) => ROEMISCH[w] || w);

// Unter "Alle" sollen Buecher (Begleitbuecher, Kalender, Baende) die anderen Treffer nicht zudecken. Unter "Buch" stehen alle.
export function begrenzeBuecher(treffer, hoechstens = 5) {
  if (treffer.every((t) => t.art === "buch")) return { liste: treffer, weg: 0 };
  let n = 0;
  const liste = treffer.filter((t) => t.art !== "buch" || ++n <= hoechstens);
  return { liste, weg: treffer.length - liste.length };
}

function abstand(a, b) {
  let vor = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const zeile = [i];
    for (let j = 1; j <= b.length; j++) zeile[j] = Math.min(vor[j] + 1, zeile[j - 1] + 1, vor[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    vor = zeile;
  }
  return vor[b.length];
}
function wortGleich(q, w) {
  if (q === w) return 1;
  if (/^\d+$/.test(q) || /^\d+$/.test(w)) return 0;
  if (q.length >= 4 && w.startsWith(q)) return 0.9;
  const s = 1 - abstand(q, w) / Math.max(q.length, w.length);
  return s >= 0.7 ? s : 0;
}
function einName(qw, name) {
  const nw = woerter(name);
  if (!qw.length || !nw.length) return 0;
  if (qw.join(" ") === nw.join(" ")) return 1;
  if (qw.join("") === nw.join("")) return 0.99; // zusammen- oder auseinandergeschrieben
  // "gta" = Anfangsbuchstaben aufeinanderfolgender Woerter (Grand Theft Auto)
  const anfaenge = nw.map((w) => w[0]).join("");
  const wert = qw.map((q) => Math.max(q.length >= 3 && anfaenge.includes(q) ? 0.95 : 0, ...nw.map((w) => wortGleich(q, w))));
  const gedeckt = wert.reduce((a, b) => a + b, 0) / qw.length;
  // Kuerzere Titel bei gleicher Deckung zuerst
  return Math.max(0, gedeckt * 0.97 - Math.min(0.07, Math.max(0, nw.length - qw.length) * 0.01));
}
export const passung = (frage, namen) => Math.max(0, ...namen.filter(Boolean).map((n) => einName(woerter(frage), n)));

// Treffer aus der Nachsuche zaehlen nur so viel, wie der Nachsuch-Begriff von der Anfrage abdeckt.
export function rettungsWert(namen, q, begriffe) {
  const inhalt = woerter(q).filter((w) => !FUELL.has(w)).length || 1;
  return Math.max(passung(q, namen), ...begriffe.map((b) => passung(b, namen) * (0.5 + 0.5 * Math.min(1, woerter(b).length / inhalt))));
}

// Die Rechtschreibhilfe liegt manchmal daneben ("Frieren" -> "frieden"). Uebernommen wird sie nur,
// wenn der eingegebene Begriff unter den Treffern nicht ohnehin vorkommt.
export function korrekturSinnvoll(q, korrektur, treffer) {
  const qw = woerter(q), kw = woerter(korrektur);
  if (qw.join("") === kw.join("")) return true; // nur Leerzeichen/Schreibweise
  if (qw.some((w) => w.length < 4 && !kw.includes(w))) return false; // Abkuerzungen nicht verbiegen
  const mit = treffer.filter((t) => [t.titel].concat(t.titelAlt || []).some((n) => { const nw = woerter(n); return qw.every((w) => nw.includes(w)); }));
  if (mit.some((t) => ["film", "serie", "anime", "manga", "spiel"].includes(t.art))) return false;
  return mit.length < (qw.length > 1 ? 2 : 3);
}

// Findet nichts Passendes: mit den aussagekraeftigen Woertern nachsuchen, auch in englischer Form.
const FUELL = new Set("der die das den dem des ein eine einen einem einer und oder ich du er sie es in im am an auf zu von mit als wie the a an of and or to is my".split(" "));
const ENGLISCH = { reinkarniert: "reincarnated", reinkarnation: "reincarnation", wiedergeboren: "reincarnated", wiedergeburt: "reincarnation", zeit: "time", gott: "god", schleim: "slime", held: "hero", welt: "world", koenig: "king", konig: "king", daemon: "demon", damon: "demon", magie: "magic", ritter: "knight", drache: "dragon", schwert: "sword", toten: "dead", krieg: "war", liebe: "love", leben: "life" };
export function rettungsBegriffe(frage) {
  const alle = woerter(frage).filter((w) => w.length > 2 && !FUELL.has(w));
  if (woerter(frage).length < 2 || !alle.length) return [];
  const englisch = alle.map((w) => ENGLISCH[w] || w);
  const lang = englisch.slice().sort((a, b) => b.length - a.length);
  const paar = englisch.filter((w) => w === lang[0] || w === "time" || w === lang[1]).slice(0, 2);
  const uebersetzt = englisch.filter((w, i) => w !== alle[i]);
  const erstes = uebersetzt.length ? englisch.filter((w) => w !== "god").slice(0, 2) : paar;
  return [...new Set([erstes.join(" "), paar.join(" "), lang[0]])].filter((b) => b.length > 3 && b !== woerter(frage).join(" ")).slice(0, 3);
}
