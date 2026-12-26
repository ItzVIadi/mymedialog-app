// PDF erzeugen und ausgeben: Android = "Speichern unter", iPhone/iPad = Teilen-Menue, sonst Download.
import { listePdf } from "../liste-pdf.js";
import { ALT_BASIS, basisName } from "../autosicherung.js";
import { istNativ, istIos, download, alsBase64 } from "./sicherung.js";

const FEIN = 3;
// Japanische, kyrillische usw. Zeichen malt der Browser, das PDF bekommt sie als kleines Bild.
function male(text, fett, g) {
  const c = document.createElement("canvas"), x = c.getContext("2d", { willReadFrequently: true }), schrift = (fett ? "bold " : "") + g * FEIN + "px sans-serif";
  x.font = schrift;
  const px = Math.max(1, Math.ceil(x.measureText(text).width)), py = Math.ceil(g * FEIN * 1.35), unter = Math.round(g * FEIN * 0.3);
  c.width = px; c.height = py;
  x.fillStyle = "#fff"; x.fillRect(0, 0, px, py); x.fillStyle = fett ? "#000" : "#404040"; x.font = schrift; x.fillText(text, 0, py - unter);
  const d = x.getImageData(0, 0, px, py).data, grau = new Uint8Array(px * py);
  for (let i = 0; i < grau.length; i++) grau[i] = (d[i * 4] * 3 + d[i * 4 + 1] * 6 + d[i * 4 + 2]) / 10;
  return { b: px / FEIN, h: py / FEIN, unter: unter / FEIN, px, py, grau };
}

export async function speicherePdf(zustand) {
  const basis = basisName(zustand.name), NAME = (basis === ALT_BASIS ? "MyMedialog-Bibliothek" : basis) + ".pdf";
  const bytes = await listePdf(zustand, { male });
  if (istNativ()) { await window.Capacitor.Plugins.Speichern.speichern({ name: NAME, data: alsBase64(bytes), base64: true, merken: false, mime: "application/pdf" }); return; }
  const datei = typeof File === "function" ? new File([bytes], NAME, { type: "application/pdf" }) : null;
  if (istIos() && datei && navigator.canShare && navigator.canShare({ files: [datei] })) {
    try { await navigator.share({ files: [datei] }); return; } catch (e) { if (e && e.name === "AbortError") return; }
  }
  await download(NAME, bytes, "application/pdf");
}
