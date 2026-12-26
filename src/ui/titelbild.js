// Titelbild; ohne Bild eine farbige Flaeche mit dem Symbol der Art und dem Anfangsbuchstaben.
import { h } from "./dom.js";
import { symbol } from "./symbole.js";

const FARBTON = { anime: 285, serie: 210, film: 355, manga: 325, buch: 28, spiel: 150, sonstiges: 230 };
// Eigene Arten bekommen einen festen Farbton aus ihrem Namen.
const farbton = (art) => FARBTON[art] ?? [...String(art)].reduce((n, c) => (n * 31 + c.charCodeAt(0)) % 360, 7);

export function ohneBild(art, name, klasse = "") {
  const el = h("div", { class: "ohnebild" + (klasse ? " " + klasse : ""), "aria-hidden": "true" }, symbol(art), h("span", { class: "anfang" }, String(name || "?").trim().slice(0, 1).toUpperCase()));
  el.style.setProperty("--ton", farbton(art));
  return el;
}
// data-titel: hier setzt bildsuche.js ein nachgeladenes Bild ein.
const mitKennung = (el, id) => { if (id) el.dataset.titel = id; return el; };
// data-art: laedt das Bild nicht, setzt app.js damit die passende Flaeche ein.
export const titelBild = (t, { bild = t.bild, klein = false } = {}) => (bild ? h("img", { src: bild, alt: "", loading: "lazy", "data-art": t.art }) : mitKennung(ohneBild(t.art, t.titel, klein ? "klein" : ""), t.id));
