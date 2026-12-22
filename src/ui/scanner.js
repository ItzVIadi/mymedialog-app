import { h } from "./dom.js";
import { leseQr, ausschnitt } from "../qrlesen.js";

// Oeffnet die Kamera (Hinterkamera am Handy) und sucht darin einen QR-Code. Bei Fund: Kamera aus, beiText(text).
// Gibt eine Funktion zurueck, die den Scanner wieder schliesst.
export function oeffneScanner({ beiText, beiFehler }) {
  const video = h("video", { playsinline: true, muted: true, autoplay: true, class: "scanner-video", "aria-label": "Kamerabild" });
  const hinweis = h("p", { class: "hinweis" }, "Halte die Kamera auf den QR-Code. Er wird automatisch erkannt.");
  const box = h("div", { class: "scanner", role: "dialog", "aria-modal": "true", "aria-label": "QR-Code scannen" },
    h("div", { class: "scanner-inhalt" }, h("h3", null, "QR-Code scannen"), video, hinweis,
      h("button", { type: "button", class: "sekundaer", onclick: () => schliesse() }, "Abbrechen")));
  let strom = null, lauf = true, raf = 0, versuch = 0;
  const leinwand = document.createElement("canvas");
  const zeichen = leinwand.getContext("2d", { willReadFrequently: true });

  const beiTaste = (e) => { if (e.key === "Escape") schliesse(); };
  function schliesse() {
    document.removeEventListener("keydown", beiTaste);
    lauf = false; cancelAnimationFrame(raf);
    if (strom) for (const s of strom.getTracks()) s.stop();
    strom = null; box.remove();
  }
  function schleife() {
    if (!lauf) return;
    if (video.readyState >= 2 && video.videoWidth) {
      const a = ausschnitt(video.videoWidth, video.videoHeight, versuch++);
      leinwand.width = a.zb; leinwand.height = a.zh;
      zeichen.drawImage(video, a.x, a.y, a.b, a.h, 0, 0, a.zb, a.zh);
      const text = leseQr(zeichen.getImageData(0, 0, leinwand.width, leinwand.height));
      if (text) { schliesse(); beiText(text); return; }
    }
    raf = requestAnimationFrame(schleife);
  }

  document.body.append(box);
  document.addEventListener("keydown", beiTaste);
  box.querySelector("button").focus({ preventScroll: true });
  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
    hinweis.textContent = "Dieser Browser darf hier keine Kamera nutzen (das geht nur über https oder auf diesem Rechner). Öffne den Link stattdessen mit der Handykamera.";
    return schliesse;
  }
  navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: "environment" }, width: { ideal: 1920 }, height: { ideal: 1080 } }, audio: false }).then((s) => {
    if (!lauf) { for (const t of s.getTracks()) t.stop(); return; }
    strom = s; video.srcObject = s; video.play().catch(() => {}); schleife();
  }).catch((e) => {
    video.hidden = true; hinweis.className = "hinweis fehler";
    hinweis.textContent = e && e.name === "NotAllowedError" ? "Die Kamera ist nicht erlaubt. Erlaube sie im Browser (Schloss-Symbol neben der Adresse) und versuche es nochmal." : e && e.name === "NotFoundError" ? "Es wurde keine Kamera gefunden." : "Die Kamera konnte nicht gestartet werden.";
    if (beiFehler) beiFehler(e);
  });
  return schliesse;
}
