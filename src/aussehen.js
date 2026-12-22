// Aussehen (je Geraet, wie ein Handy-Hintergrund): dunkles/helles Design und eigener Hintergrund aus Farbe oder Bild.
// Hier nur die Rechnung, damit Text lesbar bleibt; angewendet wird es in src/ui/aussehen.js.
export const DESIGNS = [["dunkel", "Dunkel"], ["hell", "Hell"], ["geraet", "Wie das Gerät"]];
export const GRUND = { dunkel: "#10151f", hell: "#f3f5f9" };
// Schwaechste Schriftfarbe (--leise). Auf eigenem Hintergrund kraeftiger als sonst; muss zu styles.css passen.
export const LEISE = { dunkel: { farbe: "#c3ccdb" }, hell: { farbe: "#3d485c" } };
const ZIEL = 4.6; // etwas ueber 4,5 : 1 wegen Rundung

const FARBE = /^#[0-9a-f]{6}$/i;
const teile = (f) => [1, 3, 5].map((i) => parseInt(f.slice(i, i + 2), 16));
const zuHex = (l) => "#" + l.map((x) => Math.round(x).toString(16).padStart(2, "0")).join("");
const linear = (x) => { x /= 255; return x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; };
export const helligkeit = ([r, g, b]) => 0.2126 * linear(r) + 0.7152 * linear(g) + 0.0722 * linear(b);
const verhaeltnis = (a, b) => (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
export const kontrast = (a, b) => verhaeltnis(helligkeit(teile(a)), helligkeit(teile(b)));
const mische = (f, grund, a) => f.map((x, i) => x * (1 - a) + grund[i] * a);

// Farbe nur so weit Richtung Design abdunkeln/aufhellen, bis die leise Schrift darauf lesbar ist.
export function lesbareFarbe(farbe, design) {
  for (let a = 0; a <= 1; a += 0.02) { const f = zuHex(mische(teile(farbe), teile(GRUND[design]), a)); if (kontrast(LEISE[design].farbe, f) >= ZIEL) return f; }
  return GRUND[design];
}
// Wie stark das Bild ueberdeckt werden muss. unten/oben: Helligkeit (0 bis 1) der dunkelsten und hellsten groesseren Bildteile.
export function schleierFuer(unten, oben, design) {
  const l = design === "dunkel" ? oben : unten;
  const s = l <= 0.0031308 ? l * 12.92 : 1.055 * l ** (1 / 2.4) - 0.055, grau = [1, 1, 1].map(() => s * 255);
  const leise = helligkeit(teile(LEISE[design].farbe));
  for (let a = 0.3; a < 0.9; a += 0.02) if (verhaeltnis(leise, helligkeit(mische(grau, teile(GRUND[design]), a))) >= ZIEL) return Math.round(a * 100) / 100;
  return 0.9;
}

// schleier null = automatisch
export function pruefeAussehen(roh) {
  const r = roh && typeof roh === "object" ? roh : {}, anteil = (x, sonst) => (typeof x === "number" && x >= 0 && x <= 1 ? x : sonst);
  return {
    design: DESIGNS.some(([k]) => k === r.design) ? r.design : "dunkel",
    hintergrund: ["farbe", "bild"].includes(r.hintergrund) ? r.hintergrund : "standard",
    farbe: FARBE.test(r.farbe) ? r.farbe.toLowerCase() : "#1b2a4a",
    schleier: anteil(r.schleier, null), unten: anteil(r.unten, 0), oben: anteil(r.oben, 1),
  };
}
