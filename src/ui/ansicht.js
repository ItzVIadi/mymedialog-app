import { h } from "./dom.js";

// Kachelgroesse der Bibliothek: 5 Stufen (gross ... sehr klein). Per Zwei-Finger-Zoom (Handy/Tablet), Strg + Mausrad/Touchpad-Zoom (PC)
// oder ueber das Menue rechts neben den Genres. Die Wahl wird je Geraet gemerkt (localStorage).
const STUFEN = [
  { name: "Sehr groß", breite: 300, luft: 14 },
  { name: "Groß", breite: 210, luft: 14 },
  { name: "Mittel", breite: 150, luft: 14 },
  { name: "Klein", breite: 105, luft: 8 },
  { name: "Sehr klein", breite: 72, luft: 5 },
];
const KEY_ALT = "mymedialog.kachelstufe"; // bis 0.14.0: Stufen nur ueber die Mindestbreite, am Handy sahen zwei davon gleich aus
const KEY = "mymedialog.kachelstufe2";
const STANDARD = 2;

const nachBreite = (w) => STUFEN.map((s) => Math.max(1, Math.floor((w + s.luft) / (s.breite + s.luft))));
// Kacheln nebeneinander je Stufe: so viele, wie in der Mindestbreite passen, aber immer mehr als bei der naechstgroesseren Stufe.
export function spaltenFuer(w) { let vor = 0; return nachBreite(w).map((n) => (vor = Math.max(n, vor + 1))); }
// Frueher gewaehlte Stufe -> die Stufe, die gleich viele Kacheln nebeneinander zeigt
export function stufeAusFrueher(alt, w) {
  const n = nachBreite(w)[alt], s = spaltenFuer(w), i = s.indexOf(n);
  return i >= 0 ? i : s.reduce((b, x, k) => (Math.abs(x - n) < Math.abs(s[b] - n) ? k : b), 0);
}
// Schmale Kacheln zeigen weniger Text
export function dichteFuer(w, n) { const b = (w - 14 * (n - 1)) / n; return b < 95 ? "sehr-dicht" : b < 140 ? "dicht" : ""; }

export const stufenListe = () => STUFEN.map((s) => s.name);

// beimOeffnen: wird aufgerufen, wenn die Liste aufgeht (die Bibliothek schliesst dann ihre anderen Listen).
export function ansichtSteuerung(raster, beimOeffnen) {
  const lies = (k) => { try { const v = parseInt(localStorage.getItem(k), 10); return v >= 0 && v < STUFEN.length ? v : null; } catch (_) { return null; } };
  const merke = () => { try { localStorage.setItem(KEY, String(stufe)); } catch (_) {} };
  // Vor dem Einhaengen hat das Raster noch keine Breite: dann die der Seite (#app hat 16 px Rand)
  const breite = () => raster.clientWidth || Math.max(1, ((document.querySelector("#app") || {}).clientWidth || innerWidth) - 32);
  let stufe = lies(KEY);
  if (stufe === null) { const alt = lies(KEY_ALT); stufe = stufeAusFrueher(alt ?? STANDARD, breite()); if (alt !== null) merke(); }
  let offen = false;
  const menue = h("div", { class: "mehr-wrap ansicht-wrap" });

  function spalten() {
    const w = breite(), n = spaltenFuer(w)[stufe], dichte = dichteFuer(w, n);
    raster.style.gridTemplateColumns = "repeat(" + n + ",minmax(0,1fr))";
    raster.classList.toggle("dicht", dichte === "dicht"); raster.classList.toggle("sehr-dicht", dichte === "sehr-dicht");
  }
  function anwenden() { spalten(); zeichneMenue(); }
  let zuletzt = 0; // Drehen, Fenstergroesse
  if (typeof ResizeObserver !== "undefined") new ResizeObserver(() => { const w = raster.clientWidth; if (w && w !== zuletzt) { zuletzt = w; spalten(); } }).observe(raster);
  function setze(n) {
    n = Math.max(0, Math.min(STUFEN.length - 1, n));
    if (n === stufe) return;
    stufe = n;
    merke();
    anwenden();
  }
  function zeichneMenue() {
    menue.replaceChildren(h("button", { class: "chip ansicht-knopf", "aria-label": "Ansicht ändern", title: "Kachelgröße", "aria-expanded": String(offen), onclick: () => { offen = !offen; if (offen && beimOeffnen) beimOeffnen(); zeichneMenue(); } }, "▦ Ansicht"));
    if (offen) menue.append(h("div", { class: "mehr-liste ansicht-liste" },
      STUFEN.map((s, i) => h("button", { class: "chip" + (i === stufe ? " aktiv" : ""), onclick: () => { offen = false; stufe === i ? zeichneMenue() : setze(i); } }, s.name)),
      h("p", { class: "hinweis" }, "Tipp: Mit zwei Fingern zoomen (oder Strg + Mausrad am PC).")));
  }

  // Zwei-Finger-Zoom: auseinander = groessere Kacheln, zusammen = kleinere
  let start = 0;
  const abstand = (t) => Math.hypot(t[0].clientX - t[1].clientX, t[0].clientY - t[1].clientY);
  raster.style.touchAction = "pan-y";
  raster.addEventListener("touchstart", (e) => { start = e.touches.length === 2 ? abstand(e.touches) : 0; }, { passive: true });
  raster.addEventListener("touchmove", (e) => {
    if (e.touches.length !== 2 || !start) return;
    e.preventDefault();
    const r = abstand(e.touches) / start;
    if (r > 1.3) { setze(stufe - 1); start = abstand(e.touches); }
    else if (r < 0.77) { setze(stufe + 1); start = abstand(e.touches); }
  }, { passive: false });
  raster.addEventListener("touchend", () => { start = 0; }, { passive: true });
  // PC: Strg + Mausrad (Touchpad-Pinch kommt auch so an)
  let summe = 0;
  raster.addEventListener("wheel", (e) => {
    if (!e.ctrlKey) return;
    e.preventDefault();
    summe += e.deltaY;
    if (summe <= -60) { setze(stufe - 1); summe = 0; } else if (summe >= 60) { setze(stufe + 1); summe = 0; }
  }, { passive: false });

  anwenden();
  const schliesse = () => { if (offen) { offen = false; zeichneMenue(); } };
  return { menue, setze, schliesse, get offen() { return offen; }, get stufe() { return stufe; } };
}
