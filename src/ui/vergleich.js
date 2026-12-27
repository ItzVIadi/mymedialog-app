import { h, info } from "./dom.js";
import { symbol } from "./symbole.js";
import { gesamtWertung, woraus } from "../model.js";
import { formatWertung } from "../sortierung.js";
import { vergleiche, uebernimm, fehlendes, anzahl } from "../uebernehmen.js";

const fmt = (x) => (x === null ? "–" : formatWertung(x));

// Vergleich eines eigenen Titels mit dem Eintrag einer anderen Person, in der Ansicht des fremden Profils.
// Was nur dort steht, hat in der eigenen Spalte ein "+": antippen uebernimmt es ohne Note. Der Block zeichnet sich danach selbst neu, die Seite bleibt stehen.
export function vergleichsBlock(ctx, { mein, fremd, profil, vielleicht, geaendert }) {
  const { bib } = ctx, wer = profil.name || "Andere Person", kurz = wer.length > 22 ? wer.slice(0, 21).trim() + "…" : wer, block = h("section", { class: "vergleich" }), geholt = new Set();
  const fehler = h("p", { class: "hinweis fehler", role: "alert" }), notizen = fremd.sichtungen.filter((s) => s.notiz);

  async function nimm(was, schluessel) {
    fehler.textContent = "";
    uebernimm(bib.zustand, mein, was); schluessel.forEach((k) => geholt.add(k));
    try { await ctx.speichern(); } catch (e) { fehler.textContent = "Konnte nicht gespeichert werden: " + e.message; }
    zeichne(); geaendert();
  }
  const plus = (name, was, k) => h("button", { type: "button", class: "plus-knopf", "aria-label": name + " zu mir hinzufügen", title: "Zu mir hinzufügen", onclick: () => nimm(was, [k]) }, symbol("neu"));
  const neuDa = (name) => h("span", { class: "plus-da", role: "img", "aria-label": name + " hinzugefügt" }, symbol("haken"));

  function zeichne() {
    const v = vergleiche(bib.zustand, mein, fremd, profil), f = fehlendes(v), n = anzahl(f), ich = gesamtWertung(mein), sie = gesamtWertung(fremd);
    const reihe = (art) => (z) => {
      const k = art + ":" + z.name.toLowerCase(), diff = z.ich !== null && z.sie !== null ? Math.abs(z.ich - z.sie) : 0;
      return h("tr", { class: diff >= 3 ? "gross" : "" }, h("th", { scope: "row" }, z.name),
        h("td", null, z.fehlt ? plus(z.name, { [art]: [z] }, k) : geholt.has(k) && z.ich === null ? neuDa(z.name) : fmt(z.ich)),
        h("td", null, z.fehlt || z.da ? fmt(z.sie) : ""));
    };
    const tabelle = (name, zeilen) => (zeilen.length ? h("table", { class: "vergleich-tabelle" }, h("thead", null, h("tr", null, h("th", { scope: "col" }, name), h("th", { scope: "col" }, "Du"), h("th", { scope: "col", title: wer }, kurz))), h("tbody", null, zeilen)) : null);
    const jahr = v.jahr || geholt.has("jahr:") ? [h("tr", null, h("th", { scope: "row" }, "Erschienen"), h("td", null, v.jahr ? plus("Jahr " + v.jahr, { jahr: v.jahr }, "jahr:") : neuDa("Jahr")), h("td", null, String(fremd.jahr)))] : [];
    const teile = [tabelle("Genres", v.genres.map(reihe("genres"))), tabelle("Kategorien", v.kategorien.map(reihe("kategorien"))), tabelle("Infos", jahr)].filter(Boolean);
    block.replaceChildren(...[
      vielleicht ? h("p", { class: "hinweis" }, "Gleicher Name und gleiche Art, aber nicht sicher derselbe Titel.") : null,
      h("p", { class: "gesamt" }, "Du: " + (ich !== null ? "★ " + formatWertung(ich) : "noch nicht bewertet") + " · " + wer + ": " + (sie !== null ? "★ " + formatWertung(sie) + " (" + woraus(fremd) + ")" : "unbewertet")),
      ...(teile.length ? teile : [h("p", { class: "hinweis" }, "Hier gibt es noch nichts zu vergleichen.")]),
      fehler,
      h("div", { class: "zeile breit" },
        n > 1 ? h("button", { type: "button", class: "sekundaer alles-knopf", onclick: () => nimm(f, [...f.genres.map((z) => "genres:" + z.name.toLowerCase()), ...f.kategorien.map((z) => "kategorien:" + z.name.toLowerCase()), ...(f.jahr ? ["jahr:"] : [])]) }, "Alles übernehmen (" + n + ")") : null,
        h("a", { class: "knopf-link", href: "#/titel/" + encodeURIComponent(mein.id) }, "Bei mir öffnen")),
      ...notizen.map((s) => h("p", { class: "notiz" }, h("strong", null, wer + (s.ton ? " (" + s.ton + ")" : "") + ": "), s.notiz)),
    ].filter(Boolean));
  }
  zeichne();
  return block;
}

// Einmal oben erklaert, danach steht ueberall nur noch das Zeichen.
export const plusHinweis = () => h("p", { class: "hinweis plus-hinweis" }, h("span", { class: "plus-muster" }, symbol("neu")), h("span", null, "heißt: zu dir hinzufügen, immer ohne Note. "),
  info("Links in der Spalte „Du“ stehst du, rechts die andere Person. Ein Plus steht dort, wo dir etwas fehlt. Genres kommen an deinen Titel, Kategorien warten in deiner Bewertung als leerer Regler, bis du selbst eine Note gibst. Noten und Notizen der anderen Person werden nie deine. Mit dem Pfeil unten nimmst du alles wieder zurück. Ein „–“ heißt: ohne Note. Hervorgehoben ist, wo ihr 3 Punkte oder mehr auseinanderliegt."));
