import { h, leeren, info, beiEnter } from "./dom.js";
import { begrenzeBuecher } from "../suchwert.js";
import { quellenZeile } from "./quellen.js";
import { artName } from "../arten.js";
import { sucheAlle } from "../sources/suche.js";
import { trefferZeile, stelleScrollHer } from "./treffer.js";

export function zeigeHinzufuegen(root, ctx) {
  const { bib, tmdbKey, rawgKey, speichern, gehe } = ctx;
  let lauf = 0;
  // Die letzte Suche bleibt erhalten, damit man aus der Vorschau zu den Treffern zurueckkommt
  const S = ctx.suche || (ctx.suche = { text: "", letzte: null, filterArt: "alle" });
  let uhr = null;
  const liste = h("div", { class: "treffer" });
  const hinweis = h("p", { class: "hinweis", "aria-live": "polite" });
  const feld = h("input", { type: "search", placeholder: "Name eingeben, z. B. Attack on Titan", "aria-label": "Titel suchen", autofocus: !S.letzte && !S.text, oninput: () => { clearTimeout(uhr); uhr = setTimeout(() => { uhr = null; suche(); }, 450); } });

  const eigen = h("a", { class: "knopf-link", href: "#/eigen" }, "Eigenen Titel anlegen"); // nimmt den Suchtext als Namen mit
  const setzeEigen = () => { const n = feld.value.trim(); eigen.setAttribute("href", "#/eigen" + (n ? "?name=" + encodeURIComponent(n) : "")); };
  feld.addEventListener("input", setzeEigen);
  // Enter sucht sofort; am Handy geht dabei die Tastatur zu, damit man die Treffer sieht.
  beiEnter(feld, () => { if (uhr) { clearTimeout(uhr); uhr = null; suche(); } if (matchMedia("(pointer: coarse)").matches) feld.blur(); });

  async function suche() {
    const q = feld.value.trim();
    const mein = ++lauf;
    leeren(liste); hinweis.textContent = "";
    if (!q) { S.letzte = null; S.text = ""; return; } // geleert: beim Zurueckkommen nicht die alte Suche zeigen
    hinweis.textContent = "Suche läuft…";
    const r = await sucheAlle(q, { tmdbKey, rawgKey });
    if (mein !== lauf) return; // veraltete Antwort
    hinweis.textContent = r.fehler.join(" · ");
    S.letzte = r; S.filterArt = "alle"; S.zeige = 20; S.text = feld.value;
    zeigeTreffer();
  }

  function zeigeTreffer() {
    const r = S.letzte;
    leeren(liste);
    if (!r.treffer.length) {
      liste.append(h("p", { class: "leer" }, r.fehler.length ? "Keine Treffer, und nicht alle Quellen waren erreichbar." : "Keine Treffer."), h("p", null, "Leg den Titel oben über „Eigenen Titel anlegen“ selbst an, auch mit eigenem Bild."));
      return;
    }
    const zahl = {}; for (const t of r.treffer) zahl[t.art] = (zahl[t.art] || 0) + 1;
    const arten = Object.keys(zahl).sort((a, b) => zahl[b] - zahl[a]);
    if (arten.length > 1) {
      const chip = (wert, name) => h("button", { type: "button", class: "chip" + (S.filterArt === wert ? " aktiv" : ""), onclick: () => { S.filterArt = wert; S.zeige = 20; zeigeTreffer(); } }, name);
      liste.append(h("div", { class: "chips" }, chip("alle", "Alle (" + r.treffer.length + ")"), ...arten.map((a) => chip(a, artName(bib.zustand.arten, a) + " (" + zahl[a] + ")"))));
    }
    if (r.korrektur) liste.append(h("p", { class: "hinweis" }, "Auch gesucht nach „" + r.korrektur + "“."));
    const { liste: passend, weg } = S.filterArt === "alle" ? begrenzeBuecher(r.treffer) : { liste: r.treffer.filter((x) => x.art === S.filterArt), weg: 0 };
    for (const t of passend.slice(0, S.zeige || 20)) liste.append(trefferZeile(ctx, t));
    const rest = passend.length - (S.zeige || 20);
    if (rest > 0) liste.append(h("button", { type: "button", class: "sekundaer", onclick: () => { S.zeige = (S.zeige || 20) + 20; zeigeTreffer(); } }, "Mehr anzeigen (" + rest + " weitere)"));
    if (weg && rest <= 0) liste.append(h("button", { type: "button", class: "sekundaer", onclick: () => { S.filterArt = "buch"; S.zeige = 20; zeigeTreffer(); scrollTo(0, 0); } }, weg + (weg === 1 ? " weiteres Buch" : " weitere Bücher") + " ansehen"));
  }

  root.append(h("h2", null, "Hinzufügen"), feld, h("div", { class: "aktion-zeile" }, h("a", { class: "knopf-link", href: "#/entdecken" }, "Entdecken: beliebte und beste Titel"), eigen), hinweis, liste, quellenZeile());
  if (rawgKey) root.append(h("p", { class: "hinweis" }, "Spieledaten von ", h("a", { href: "https://rawg.io", target: "_blank", rel: "noopener noreferrer" }, "RAWG")));
  if (S.text) { feld.value = S.text; setzeEigen(); }
  if (S.letzte) zeigeTreffer(); else if (S.text) suche(); // Text aus der Bibliothek: gleich suchen
  // Nach der Rueckkehr nicht fokussieren: am Handy ginge sonst jedes Mal die Tastatur auf
  if (!stelleScrollHer(ctx) && !S.letzte && !S.text) setTimeout(() => feld.focus(), 0);
}
