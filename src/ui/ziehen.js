// Nach unten ziehen (Handy, ganz oben auf der Seite): sofort nach einem Update suchen, ohne die App zu schliessen (Nutzerwunsch 2026-12-26).
// Die Seite selbst wird nicht neu geladen, eine angefangene Eingabe bleibt also stehen.
import { h } from "./dom.js";
import { symbol } from "./symbole.js";
import { sucheUpdate } from "./update.js";

const WEIT = 80; // so weit muss gezogen werden
const TEXT = { aktuell: (v) => "Du hast die neueste Version" + (v ? " (" + v + ")" : "") + ".", neu: () => "Neue Version da: Tippe oben rechts auf „Update“.", leiste: () => "Neue Version da.", fehler: () => "Suche nach Update nicht möglich. Bist du online?" };

let anzeige = null, uhr = null, laeuft = false;
function zeige(text, weg = 0) {
  clearTimeout(uhr);
  if (!anzeige) { anzeige = h("div", { class: "zieh-anzeige", role: "status" }, symbol("neuladen"), h("span")); document.body.append(anzeige); }
  anzeige.style.top = document.querySelector(".kopf").getBoundingClientRect().bottom + 8 + "px";
  anzeige.lastChild.textContent = text;
  if (weg) uhr = setTimeout(schliesse, weg);
}
function schliesse() { clearTimeout(uhr); if (anzeige) anzeige.remove(); anzeige = null; }

export async function sucheJetzt() {
  if (laeuft) return;
  laeuft = true;
  zeige("Suche nach Update …"); anzeige.classList.add("sucht"); anzeige.style.opacity = "";
  const [r] = await Promise.all([sucheUpdate().catch(() => ({ art: "fehler" })), new Promise((f) => setTimeout(f, 500))]); // kurz sichtbar, sonst wirkt es, als waere nichts passiert
  laeuft = false;
  zeige(TEXT[r.art](r.version), 3500); anzeige.classList.remove("sucht");
}

// Darf hier gezogen werden? Nicht in Listen, die selbst noch nach oben scrollen, nicht im Menue, nicht beim Auswaehlen.
function frei(ziel) {
  if (scrollY > 0 || laeuft || !document.querySelector(".kopf") || document.body.classList.contains("waehlt-aus") || document.querySelector(".seitenleiste.offen,.scanner,dialog[open]")) return false;
  for (let e = ziel; e && e !== document.body; e = e.parentElement) if (e.scrollTop > 0 || e.matches("input[type=range],.kopf,.auswahl-leiste,.update-leiste")) return false;
  return true;
}

export function starteZiehen() {
  let von = null, weit = 0;
  const ende = () => { if (von && weit && !laeuft) schliesse(); von = null; weit = 0; };
  document.addEventListener("touchstart", (e) => { ende(); if (e.touches.length === 1 && frei(e.target)) von = [e.touches[0].clientX, e.touches[0].clientY]; }, { passive: true });
  document.addEventListener("touchmove", (e) => {
    if (!von) return;
    const dx = e.touches[0].clientX - von[0], dy = e.touches[0].clientY - von[1];
    if (e.touches.length > 1 || scrollY > 0 || (!weit && Math.abs(dx) > Math.max(10, dy)) || dy < -10) { ende(); return; }
    if (dy < 16) { if (weit) { weit = 0; schliesse(); } return; }
    weit = dy;
    zeige(dy >= WEIT ? "Loslassen: nach Update suchen" : "Ziehen: nach Update suchen");
    const teil = Math.min(1, dy / WEIT);
    anzeige.style.opacity = String(0.35 + 0.65 * teil); anzeige.firstChild.style.transform = "rotate(" + Math.round(teil * 270) + "deg)"; anzeige.classList.toggle("bereit", dy >= WEIT);
  }, { passive: true });
  // Stockt das Handy, kommt die letzte Bewegung nicht mehr an: Es zaehlt die Stelle beim Loslassen.
  document.addEventListener("touchend", (e) => { const los = von && weit && e.changedTouches[0].clientY - von[1] >= WEIT; if (los) { von = null; weit = 0; sucheJetzt(); } else ende(); });
  document.addEventListener("touchcancel", ende);
}
