// Schieberegler, der sich beim Scrollen nicht verstellt (Nutzerfund 2026-12-26).
// Der Browser setzt den Wert schon beim Auflegen des Fingers. Darum bekommt der Regler auf Touch-Geraeten selbst keine Beruehrung
// (styles.css: pointer-events:none bei pointer:coarse), sondern seine Huelle: senkrecht wischen scrollt nur, antippen oder seitlich ziehen stellt ein.
// Tastatur und (am PC) Maus bedienen weiter den Regler selbst.
import { h } from "./dom.js";

const WEG = 8; // Pixel, ab denen feststeht, wohin der Finger will

export function gleiter(regler) {
  const huelle = h("span", { class: "regler" }, regler);
  let finger = null; // {id, x, y, art: "offen" | "zieht" | "scrollt"}
  const melde = (art) => regler.dispatchEvent(new Event(art, { bubbles: true }));
  const stelle = (x) => {
    const r = regler.getBoundingClientRect(), knopf = Math.min(20, r.width / 4), von = Number(regler.min), bis = Number(regler.max);
    const teil = Math.max(0, Math.min(1, (x - r.left - knopf / 2) / (r.width - knopf))), vorher = regler.value;
    regler.value = von + teil * (bis - von); // der Browser rundet auf ganze Schritte
    return regler.value !== vorher;
  };
  huelle.addEventListener("pointerdown", (e) => { 
    if (e.target === regler || e.button > 0) return; // Maus am PC: der Regler macht das selbst
    finger = e.isPrimary ? { id: e.pointerId, x: e.clientX, y: e.clientY, art: "offen", maus: e.pointerType === "mouse" } : null;
    if (finger && finger.maus) huelle.setPointerCapture(e.pointerId); // Tablet mit Maus: auch neben dem Regler weiterziehen
  });
  huelle.addEventListener("pointermove", (e) => {
    if (!finger || e.pointerId !== finger.id) return;
    const dx = Math.abs(e.clientX - finger.x), dy = Math.abs(e.clientY - finger.y);
    if (finger.art === "offen") { if (dy >= WEG && !finger.maus) finger.art = "scrollt"; else if (dx >= WEG && dx > 2 * dy) finger.art = "zieht"; }
    if (finger.art === "zieht" && (stelle(e.clientX) || regler.classList.contains("ungesetzt"))) melde("input");
  });
  huelle.addEventListener("pointerup", (e) => {
    if (!finger || e.pointerId !== finger.id) return;
    const { art } = finger; finger = null;
    if (art === "scrollt") return;
    if (stelle(e.clientX) || art === "offen") melde("input"); // ein Tipp zaehlt auch, wenn der Knopf dort schon steht
    melde("change");
  });
  huelle.addEventListener("pointercancel", () => { const zog = finger && finger.art === "zieht"; finger = null; if (zog) melde("change"); }); // die Seite scrollt: nichts aendern
  // Maus: ein unberuehrter Regler steht schon auf 5, ein Klick darauf loest kein input/change aus, soll aber zaehlen.
  regler.addEventListener("click", () => { if (regler.classList.contains("ungesetzt")) { melde("input"); melde("change"); } });
  return huelle;
}
