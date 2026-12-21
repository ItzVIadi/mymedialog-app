import { h } from "./dom.js";
import { bildAusDatei, dateiAusZwischenablage } from "../bild.js";

// Bildfeld: Datei waehlen (am Handy Galerie/Kamera), Einfuegen mit Strg+V (z. B. aus dem Snipping Tool), Ziehen und Ablegen.
export function bildWahl({ start = null, beiAenderung }) {
  let bild = start;
  const meldung = h("p", { class: "hinweis fehler", "aria-live": "polite" });
  const vorschau = h("div", { class: "bild-vorschau" });
  const datei = h("input", { type: "file", accept: "image/*", class: "versteckt", "aria-label": "Bilddatei wählen", onchange: () => { if (datei.files[0]) nimm(datei.files[0]); datei.value = ""; } });
  const knopf = h("button", { type: "button", class: "sekundaer", onclick: () => datei.click() }, "Datei oder Galerie wählen");
  const weg = h("button", { type: "button", class: "link", onclick: () => setze(null) }, "Bild entfernen");
  const feld = h("div", { class: "bildfeld", tabindex: 0, role: "group", "aria-label": "Bild hinzufügen" },
    vorschau, h("div", { class: "bild-bedienung" }, h("p", null, matchMedia("(pointer: coarse)").matches ? "Aus der Galerie oder mit der Kamera:" : "Bild hierher ziehen, mit Strg+V einfügen (z. B. aus dem Snipping Tool) oder:"), knopf, weg), datei);

  function setze(neu) {
    bild = neu;
    vorschau.replaceChildren(bild ? h("img", { src: bild, alt: "Gewähltes Bild" }) : h("div", { class: "ohnebild klein" }, "?"));
    weg.hidden = !bild;
    if (beiAenderung) beiAenderung(bild);
  }
  async function nimm(f) {
    meldung.textContent = "";
    try { setze(await bildAusDatei(f)); } catch (e) { meldung.textContent = e.message; }
  }

  feld.addEventListener("dragover", (e) => { e.preventDefault(); feld.classList.add("zieht"); });
  feld.addEventListener("dragleave", () => feld.classList.remove("zieht"));
  feld.addEventListener("drop", (e) => { e.preventDefault(); feld.classList.remove("zieht"); const f = e.dataTransfer && e.dataTransfer.files[0]; if (f) nimm(f); });
  const beimEinfuegen = (e) => {
    if (!feld.isConnected) { document.removeEventListener("paste", beimEinfuegen); return; }
    // nur wenn das Bildfeld sichtbar ist (nicht in zugeklapptem Bereich) und nicht beim Schreiben einer Notiz
    if (feld.offsetParent === null || (e.target && e.target.tagName === "TEXTAREA")) return;
    const f = dateiAusZwischenablage(e);
    if (f) { e.preventDefault(); nimm(f); }
  };
  document.addEventListener("paste", beimEinfuegen);
  setze(start);
  const wurzel = h("div", null, feld, meldung);
  wurzel.holeBild = () => bild;
  wurzel.setzeBild = (b) => setze(b);
  return wurzel;
}
