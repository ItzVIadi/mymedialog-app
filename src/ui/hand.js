// Bedienung mit rechter oder linker Hand (Nutzerwunsch 2026-12-26). Gilt nur fuer dieses Geraet.
// "links" spiegelt in styles.css, was der Daumen erreichen muss: rundes Plus, Pfeile und den freien Streifen neben den Auswahllisten.
import { h, info } from "./dom.js";

const KEY = "mymedialog.hand";
const lese = () => { try { return localStorage.getItem(KEY) === "links" ? "links" : "rechts"; } catch (_) { return "rechts"; } };
const wendeAn = (hand) => { document.documentElement.dataset.hand = hand; };

export function starteHand() {
  wendeAn(lese());
  addEventListener("storage", (e) => { if (e.key === KEY || e.key === null) wendeAn(lese()); });
}

export function handAbschnitt() {
  const fehler = h("p", { class: "hinweis fehler", role: "alert" }), platz = h("div");
  const setze = (hand) => { wendeAn(hand); try { localStorage.setItem(KEY, hand); fehler.textContent = ""; } catch (_) { fehler.textContent = "Die Wahl konnte nicht gespeichert werden und gilt nur bis zum Schließen."; } zeichne(); };
  const zeichne = () => { const jetzt = document.documentElement.dataset.hand; platz.replaceChildren(h("div", { class: "chips wahl-raster", role: "group", "aria-label": "Bedienung mit" }, [["links", "Linke Hand"], ["rechts", "Rechte Hand"]].map(([k, n]) => h("button", { type: "button", class: "chip" + (jetzt === k ? " aktiv" : ""), "aria-pressed": String(jetzt === k), onclick: () => setze(k) }, n)))); };
  zeichne();
  return h("section", { class: "einst" }, h("h3", null, "Bedienung ", info("Mit welcher Hand hältst du das Handy? Auf diese Seite kommen das runde Plus, die Pfeile für „Rückgängig“ und der freie Streifen zum Scrollen neben den Listen. Gilt nur auf diesem Gerät.")), platz, fehler);
}
