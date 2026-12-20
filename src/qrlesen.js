// QR-Code aus einem Kamerabild lesen (ImageData: data, width, height). Die Erkennung macht die mitgelieferte Bibliothek jsQR (src/vendor).
import "./vendor/jsQR.js";

export function leseQr(bild) {
  const r = globalThis.jsQR(bild.data, bild.width, bild.height, { inversionAttempts: "dontInvert" });
  return r && typeof r.data === "string" && r.data ? r.data : null;
}
