// "Einzelne Punkte" oder "Allgemein" (eine einzige Note), gemeinsam fuer Bewertung, Staffel und Folge (Nutzerwunsch 2026-12-26).
// Es zaehlt immer nur eine Seite; die Rechnung und das Umschalten stehen in src/model.js (GESAMT, stelleUm).
import { h, info } from "./dom.js";
import { gleiter } from "./regler.js";
import { GESAMT } from "../model.js";

// Wer zuletzt allgemein bewertet hat, bekommt bei neuen, leeren Bewertungen gleich diese Seite (je Geraet).
const KEY = "mymedialog.bewertungsart";
export const zuletztAllgemein = () => { try { return localStorage.getItem(KEY) === "allgemein"; } catch (_) { return false; } };

export const artInfo = () => info("„Allgemein“ ist eine einzige Note. Bei „Einzelne Punkte“ benotest du Genres und Kategorien, und die App rechnet den Durchschnitt aus. Es zählt immer nur, was du hier ausgewählt hast. Die andere Seite bleibt gemerkt, du kannst jederzeit zurückschalten.");

export function artWahl(umschalten) {
  const knopf = (an, text) => h("button", { type: "button", class: "chip", "data-art": an ? "allgemein" : "einzeln", onclick: () => { try { localStorage.setItem(KEY, an ? "allgemein" : "einzeln"); } catch (_) {} umschalten(an); } }, text);
  const knoepfe = [knopf(false, "Einzelne Punkte"), knopf(true, "Allgemein")];
  const el = h("div", { class: "bewertungsart", role: "group", "aria-label": "Wie bewerten?" }, knoepfe);
  el.zeige = (allgemein) => knoepfe.forEach((b, i) => { const da = (i === 1) === allgemein; b.classList.toggle("aktiv", da); b.setAttribute("aria-pressed", String(da)); });
  return el;
}

// Der eine Regler. beiEingabe laeuft beim Ziehen, beiFertig beim Loslassen, weg() entfernt die Note.
export function allgemeinZeile({ wert, beiEingabe = () => {}, beiFertig = () => {}, weg }) {
  const hat = wert !== undefined, zahl = h("output", { class: "punktwert" }, hat ? String(wert) : "–");
  const regler = h("input", { type: "range", min: 0, max: 10, step: 1, value: hat ? wert : 5, class: hat ? "" : "ungesetzt", "aria-label": "Allgemeine Note" });
  const kreuz = h("button", { type: "button", class: "link", "aria-label": "Note entfernen: Allgemeine Note", style: hat ? false : "visibility:hidden", onclick: weg }, "×");
  regler.addEventListener("input", () => { zahl.textContent = regler.value; regler.classList.remove("ungesetzt"); kreuz.style.visibility = ""; beiEingabe(Number(regler.value)); });
  regler.addEventListener("change", () => beiFertig(Number(regler.value)));
  return h("div", { class: "punktzeile", "data-kategorie": GESAMT }, h("span", { class: "kat" }, "Allgemeine Note"), gleiter(regler), zahl, kreuz);
}

// Sagt, was gerade gemerkt ist und nicht zaehlt ("" = nichts). darunter: Staffeln oder Folgen haben eigene Noten.
export function artHinweis({ punkte = {}, ruht }, allgemein, darunter = false) {
  const einzelne = darunter || Object.keys(punkte).some((id) => id !== GESAMT);
  if (!allgemein) return ruht !== undefined ? "Deine allgemeine Note " + ruht + " ist gemerkt, zählt aber nicht mit." : "";
  if (!einzelne) return "";
  return GESAMT in punkte ? "Deine einzelnen Noten sind gemerkt, zählen aber nicht mit." : "Bis du hier eine Note gibst, zählen weiter deine einzelnen Noten.";
}
