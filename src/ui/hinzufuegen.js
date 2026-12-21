import { h, leeren, info } from "./dom.js";
import { artName } from "../arten.js";
import { sucheAlle } from "../sources/suche.js";
import { istGeplant } from "../model.js";

export function zeigeHinzufuegen(root, ctx) {
  const { bib, tmdbKey, rawgKey, speichern, gehe } = ctx;
  let lauf = 0;
  // Die letzte Suche bleibt erhalten, damit man aus der Vorschau zu den Treffern zurueckkommt
  const S = ctx.suche || (ctx.suche = { text: "", letzte: null, filterArt: "alle" });
  let uhr = null;
  const liste = h("div", { class: "treffer" });
  const hinweis = h("p", { class: "hinweis", "aria-live": "polite" });
  const feld = h("input", { type: "search", placeholder: "Name eingeben, z. B. Attack on Titan", "aria-label": "Titel suchen", autofocus: true, oninput: () => { clearTimeout(uhr); uhr = setTimeout(suche, 300); } });

  const eigenLink = (text = "Nichts dabei? Dann leg den Titel selbst an, zum Beispiel ein Buch oder Spiel, mit eigenem Bild.") => h("div", { class: "aktion-zeile" },
    h("a", { class: "knopf-link haupt-knopf", href: "#/eigen?name=" + encodeURIComponent(feld.value.trim()) }, "Eigenen Titel anlegen"), h("span", { class: "hinweis" }, text));

  async function suche() {
    const q = feld.value.trim();
    const mein = ++lauf;
    leeren(liste); hinweis.textContent = "";
    if (!q) return;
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
      liste.append(h("p", { class: "leer" }, r.fehler.length ? "Keine Treffer, und nicht alle Quellen waren erreichbar." : "Keine Treffer."), eigenLink());
      return;
    }
    const zahl = {}; for (const t of r.treffer) zahl[t.art] = (zahl[t.art] || 0) + 1;
    const arten = Object.keys(zahl).sort((a, b) => zahl[b] - zahl[a]);
    if (arten.length > 1) {
      const chip = (wert, name) => h("button", { type: "button", class: "chip" + (S.filterArt === wert ? " aktiv" : ""), onclick: () => { S.filterArt = wert; S.zeige = 20; zeigeTreffer(); } }, name);
      liste.append(h("div", { class: "chips" }, chip("alle", "Alle (" + r.treffer.length + ")"), ...arten.map((a) => chip(a, artName(bib.zustand.arten, a) + " (" + zahl[a] + ")"))));
    }
    liste.append(eigenLink());
    const passend = r.treffer.filter((x) => S.filterArt === "alle" || x.art === S.filterArt);
    for (const t of passend.slice(0, S.zeige || 20)) {
      const da = Object.hasOwn(bib.zustand.titel, t.quelle + ":" + t.quelleId) ? bib.zustand.titel[t.quelle + ":" + t.quelleId] : null;
      liste.append(h("button", { class: "treffer-zeile" + (da ? " vorhanden" : ""), onclick: () => waehle(t) },
        t.bild ? h("img", { src: t.bild, alt: "", loading: "lazy" }) : h("div", { class: "ohnebild klein" }, t.titel.slice(0, 1)),
        h("div", { class: "kachel-text" }, h("strong", null, t.titel), h("span", null, [artName(bib.zustand.arten, t.art), t.jahr, t.sprachen.join(", "), (t.autoren || []).join(", ")].filter(Boolean).join(" · ")), h("span", { class: "genres" }, t.genres.slice(0, 4).join(", ")), da ? h("span", { class: "schon" }, istGeplant(da) ? "✓ Schon auf deiner Merkliste" : "✓ Schon in deiner Bibliothek") : null)));
    }
    const rest = passend.length - (S.zeige || 20);
    if (rest > 0) liste.append(h("button", { type: "button", class: "sekundaer", onclick: () => { S.zeige = (S.zeige || 20) + 20; zeigeTreffer(); } }, "Mehr anzeigen (" + rest + " weitere)"));
  }

  // Ein Klick auf einen Treffer zeigt zuerst nur die Vorschau; gespeichert wird erst mit "Hinzufuegen" dort.
  function waehle(t) {
    const id = t.quelle + ":" + t.quelleId;
    if (Object.hasOwn(bib.zustand.titel, id)) { gehe("#/titel/" + encodeURIComponent(id) + "?vorhanden=1"); return; }
    ctx.vorschau = t;
    gehe("#/vorschau");
  }

  root.append(h("h2", null, "Hinzufügen"), feld, hinweis, liste, h("div", { class: "aktion-zeile" }, h("a", { class: "knopf-link haupt-knopf", href: "#/eigen" }, "Eigenen Titel anlegen"), h("span", { class: "hinweis" }, "Für alles, was die Suche nicht kennt: Buch, Spiel, Film … mit eigenem Bild.")));
  if (rawgKey) root.append(h("p", { class: "hinweis" }, "Spieledaten von ", h("a", { href: "https://rawg.io", target: "_blank", rel: "noopener noreferrer" }, "RAWG")));
  if (S.letzte) { feld.value = S.text; zeigeTreffer(); }
  setTimeout(() => feld.focus(), 0);
}
