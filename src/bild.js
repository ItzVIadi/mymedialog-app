const ERLAUBT = new Set(["image/png", "image/jpeg", "image/webp", "image/gif", "image/bmp"]);
export const MAX_BYTES = 20 * 1024 * 1024;

export function istBildDatei(f) {
  return !!f && ERLAUBT.has(f.type) && typeof f.size === "number" && f.size <= MAX_BYTES;
}

export function zielGroesse(breite, hoehe, max = 600) {
  if (!(breite > 0) || !(hoehe > 0)) throw new Error("Ungültige Bildgröße");
  const f = Math.min(1, max / Math.max(breite, hoehe));
  return { breite: Math.max(1, Math.round(breite * f)), hoehe: Math.max(1, Math.round(hoehe * f)) };
}

// Browser: Datei -> verkleinertes JPEG als data-Adresse (hoechstens 600 px lang), nichts verlaesst das Geraet.
export async function bildAusDatei(datei, max = 600) {
  if (!istBildDatei(datei)) throw new Error("Das ist keine passende Bilddatei (erlaubt: PNG, JPG, WebP bis 20 MB).");
  let bmp;
  try { bmp = await createImageBitmap(datei); }
  catch (_) {
    // Android liefert ein gerade gewaehltes Foto manchmal erst beim zweiten Zugriff (im Emulator direkt nach der Installation gesehen)
    try { await new Promise((r) => setTimeout(r, 400)); bmp = await createImageBitmap(new Blob([await datei.arrayBuffer()], { type: datei.type })); }
    catch (_) { throw new Error("Das Bild konnte nicht gelesen werden."); }
  }
  const { breite, hoehe } = zielGroesse(bmp.width, bmp.height, max);
  const c = document.createElement("canvas");
  c.width = breite; c.height = hoehe;
  const g = c.getContext("2d");
  g.fillStyle = "#fff"; g.fillRect(0, 0, breite, hoehe); // Transparenz -> weiss (JPEG kennt keine)
  g.drawImage(bmp, 0, 0, breite, hoehe);
  if (bmp.close) bmp.close();
  return c.toDataURL("image/jpeg", 0.85);
}

export function dateiAusZwischenablage(ev) {
  const items = (ev.clipboardData && ev.clipboardData.items) || [];
  for (const it of items) if (it.kind === "file" && it.type.startsWith("image/")) return it.getAsFile();
  return null;
}
