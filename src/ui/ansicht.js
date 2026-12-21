import { h } from "./dom.js";

// Kachelgroesse der Bibliothek: 5 Stufen (gross ... sehr klein). Per Zwei-Finger-Zoom (Handy/Tablet), Strg + Mausrad/Touchpad-Zoom (PC)
// oder ueber das Menue rechts neben den Genres. Die Wahl wird je Geraet gemerkt (localStorage).
const STUFEN = [
  { name: "Sehr groß", breite: 300, klasse: "" },
  { name: "Groß", breite: 210, klasse: "" },
  { name: "Mittel", breite: 150, klasse: "" },
  { name: "Klein", breite: 105, klasse: "dicht" },
  { name: "Sehr klein", breite: 72, klasse: "sehr-dicht" },
];
const KEY = "mymedialog.kachelstufe";
const STANDARD = 2;

export const stufenListe = () => STUFEN.map((s) => s.name);

// beimOeffnen: wird aufgerufen, wenn die Liste aufgeht (die Bibliothek schliesst dann ihre anderen Listen).
export function ansichtSteuerung(raster, beimOeffnen) {
  let stufe = STANDARD;
  try { const v = parseInt(localStorage.getItem(KEY), 10); if (Number.isInteger(v) && v >= 0 && v < STUFEN.length) stufe = v; } catch (_) {}
  let offen = false;
  const menue = h("div", { class: "mehr-wrap ansicht-wrap" });

  function anwenden() {
    const s = STUFEN[stufe];
    raster.style.gridTemplateColumns = "repeat(auto-fill,minmax(" + s.breite + "px,1fr))";
    raster.classList.remove("dicht", "sehr-dicht");
    if (s.klasse) raster.classList.add(s.klasse);
    zeichneMenue();
  }
  function setze(n) {
    n = Math.max(0, Math.min(STUFEN.length - 1, n));
    if (n === stufe) return;
    stufe = n;
    try { localStorage.setItem(KEY, String(stufe)); } catch (_) {}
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
