// QR-Code aus einem Kamerabild lesen (ImageData: data, width, height). Die Erkennung macht die mitgelieferte Bibliothek jsQR (src/vendor).
import "./vendor/jsQR.js";

// Welcher Teil des Kamerabilds im n-ten Versuch gelesen wird (x, y, b, h) und wie gross (zb, zh). Meist das Quadrat in der Mitte in voller
// Schaerfe, abwechselnd in zwei Groessen (die Erkennung schwankt damit), jedes vierte Mal das ganze Bild.
export function ausschnitt(breite, hoehe, n) {
  const ganz = n % 4 === 3, seite = Math.min(breite, hoehe), b = ganz ? breite : seite, h = ganz ? hoehe : seite;
  const f = Math.min(1, (n % 2 && !ganz ? 720 : 900) / Math.max(b, h));
  return { x: Math.round((breite - b) / 2), y: Math.round((hoehe - h) / 2), b, h, zb: Math.round(b * f), zh: Math.round(h * f) };
}

export function leseQr(bild) {
  const r = globalThis.jsQR(bild.data, bild.width, bild.height, { inversionAttempts: "dontInvert" });
  return r && typeof r.data === "string" && r.data ? r.data : null;
}
