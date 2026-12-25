import { h, leeren, info, beiEnter } from "./dom.js";
import { begrenzeBuecher } from "../suchwert.js";
import { quellenZeile } from "./quellen.js";
import { artName } from "../arten.js";
import { sucheAlle, haltePlaetze } from "../sources/suche.js";
import { trefferZeile, stelleScrollHer } from "./treffer.js";

export function zeigeHinzufuegen(root, ctx) {
  const { bib, tmdbKey, rawgKey, speichern, gehe } = ctx;
  // Die letzte Suche bleibt erhalten, damit man aus der Vorschau zu den Treffern zurueckkommt
  const S = ctx.suche || (ctx.suche = { text: "", letzte: null, filterArt: "alle", lauf: 0 });
  S.lauf = S.lauf || 0; // die Bibliothek legt ctx.suche ohne Zaehler an
  let uhr = null;
  const liste = h("div", { class: "treffer" });
  const zeilen = new Map(); // Treffer -> Zeile: kommen Treffer dazu, bleiben die vorhandenen Zeilen dieselben (kein Flackern, kein verlorener Tipp)
  const hinweis = h("p", { class: "hinweis", "aria-live": "polite" });
  const feld = h("input", { type: "search", placeholder: "Name eingeben, z. B. Attack on Titan", "aria-label": "Titel suchen", autofocus: !S.letzte && !S.text, oninput: () => { clearTimeout(uhr); uhr = setTimeout(() => { uhr = null; suche(); }, 450); } });

  const eigen = h("a", { class: "knopf-link", href: "#/eigen" }, "Eigenen Titel anlegen"); // nimmt den Suchtext als Namen mit
  const setzeEigen = () => { const n = feld.value.trim(); eigen.setAttribute("href", "#/eigen" + (n ? "?name=" + encodeURIComponent(n) : "")); };
  feld.addEventListener("input", setzeEigen);
  // Enter sucht sofort; am Handy geht dabei die Tastatur zu, damit man die Treffer sieht.
  beiEnter(feld, () => { if (uhr) { clearTimeout(uhr); uhr = null; suche(); } if (matchMedia("(pointer: coarse)").matches) feld.blur(); });

  async function suche() {
    const q = feld.value.trim();
    const mein = ++S.lauf;
    leeren(liste); zeilen.clear(); hinweis.textContent = ""; S.laeuft = false;
    if (!q) { S.letzte = null; S.text = ""; return; } // geleert: beim Zurueckkommen nicht die alte Suche zeigen
    hinweis.textContent = "Suche läuft…";
    const text = feld.value; let erste = true;
    S.letzte = null; S.text = text; // wer jetzt weggeht und zurueckkommt, sucht das Neue
    const nimm = (r, laeuft) => {
      if (mein !== S.lauf) return; // veraltete Antwort
      if (erste) { S.filterArt = "alle"; S.zeige = 20; S.arten = []; S.knoepfe = false; }
      else r.treffer = haltePlaetze(S.sichtbar ? S.sichtbar() : [], r.treffer);
      erste = false; S.letzte = r; S.text = text; S.laeuft = laeuft;
      S.zeichne(true); // die gerade offene Ansicht, auch wenn man inzwischen in der Vorschau war
    };
    nimm(await sucheAlle(q, { tmdbKey, rawgKey, zwischen: (r) => nimm(r, true) }), false);
  }

  // Treffer bis zum unteren Bildschirmrand: die sieht man gerade, sie bleiben stehen
  const sichtbare = () => (liste.isConnected ? [...liste.querySelectorAll(".treffer-zeile")].filter((e) => e.getBoundingClientRect().top < innerHeight).map((e) => e.treffer) : []);
  function zeile(t) {
    const k = JSON.stringify(t); let e = zeilen.get(k);
    if (!e) { e = trefferZeile(ctx, t); zeilen.set(k, e); }
    e.treffer = t; return e;
  }

  function zeigeTreffer(vonSelbst = false) {
    let links = 0;
    const r = S.letzte, teile = [], anker = vonSelbst && [...liste.querySelectorAll(".treffer-zeile")].find((e) => e.getBoundingClientRect().bottom > 0), vorher = anker && anker.getBoundingClientRect().top;
    hinweis.textContent = r.fehler.join(" · ");
    if (!r.treffer.length) {
      liste.replaceChildren(h("p", { class: "leer" }, r.fehler.length ? "Keine Treffer, und nicht alle Quellen waren erreichbar." : "Keine Treffer."), h("p", null, "Leg den Titel oben über „Eigenen Titel anlegen“ selbst an, auch mit eigenem Bild."));
      return;
    }
    const zahl = {}; for (const t of r.treffer) zahl[t.art] = (zahl[t.art] || 0) + 1;
    // Knoepfe, die schon da sind, behalten ihren Platz; neue Arten kommen dahinter
    const arten = S.arten = (S.arten || []).filter((a) => zahl[a]).concat(Object.keys(zahl).filter((a) => !(S.arten || []).includes(a)).sort((a, b) => zahl[b] - zahl[a]));
    if (arten.length > 1 || S.laeuft || S.knoepfe) { // steht die Reihe einmal da, bleibt sie, sonst rutschen die Treffer
      S.knoepfe = true;
      const chip = (wert, name) => h("button", { type: "button", class: "chip" + (S.filterArt === wert ? " aktiv" : ""), onclick: () => { S.filterArt = wert; S.zeige = 20; zeigeTreffer(); } }, name);
      const reihe = liste.querySelector(".chips"); links = reihe ? reihe.scrollLeft : 0;
      teile.push(h("div", { class: "chips art-reihe" }, chip("alle", "Alle (" + r.treffer.length + ")"), ...arten.map((a) => chip(a, artName(bib.zustand.arten, a) + " (" + zahl[a] + ")"))));
    }
    if (r.korrektur) teile.push(h("p", { class: "hinweis" }, "Auch gesucht nach „" + r.korrektur + "“."));
    const { liste: passend, weg } = S.filterArt === "alle" ? begrenzeBuecher(r.treffer) : { liste: r.treffer.filter((x) => x.art === S.filterArt), weg: 0 };
    for (const t of passend.slice(0, S.zeige || 20)) teile.push(zeile(t));
    const rest = passend.length - (S.zeige || 20);
    if (rest > 0) teile.push(h("button", { type: "button", class: "sekundaer", onclick: () => { S.zeige = (S.zeige || 20) + 20; zeigeTreffer(); } }, "Mehr anzeigen (" + rest + " weitere)"));
    if (weg && rest <= 0) teile.push(h("button", { type: "button", class: "sekundaer", onclick: () => { S.filterArt = "buch"; S.zeige = 20; zeigeTreffer(); scrollTo(0, 0); } }, weg + (weg === 1 ? " weiteres Buch" : " weitere Bücher") + " ansehen"));
    if (S.laeuft) teile.push(h("p", { class: "hinweis" }, "Weitere Treffer werden gesucht…"));
    // Nur austauschen, was sich geaendert hat; rutscht die Liste dabei, scrollt die Seite um genau so viel mit
    const neu = new Set(teile); for (const e of [...liste.children]) if (!neu.has(e)) e.remove();
    let stelle = liste.firstChild; for (const e of teile) { if (e === stelle) stelle = stelle.nextSibling; else liste.insertBefore(e, stelle); }
    if (links) liste.querySelector(".chips").scrollLeft = links;
    if (anker && anker.isConnected) { const d = anker.getBoundingClientRect().top - vorher; if (d) scrollBy(0, d); }
  }
  S.zeichne = zeigeTreffer; S.sichtbar = sichtbare;

  root.append(h("h2", null, "Hinzufügen"), feld, h("div", { class: "aktion-zeile breit" }, h("a", { class: "knopf-link", href: "#/entdecken" }, "Entdecken: beliebte und beste Titel"), eigen), hinweis, liste, quellenZeile());
  if (rawgKey) root.append(h("p", { class: "hinweis" }, "Spieledaten von ", h("a", { href: "https://rawg.io", target: "_blank", rel: "noopener noreferrer" }, "RAWG")));
  if (S.text) { feld.value = S.text; setzeEigen(); }
  if (S.letzte) zeigeTreffer(); else if (S.text) suche(); // Text aus der Bibliothek: gleich suchen
  // Nach der Rueckkehr nicht fokussieren: am Handy ginge sonst jedes Mal die Tastatur auf
  if (!stelleScrollHer(ctx) && !S.letzte && !S.text) setTimeout(() => feld.focus(), 0);
}
