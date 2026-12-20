import { h, info } from "./dom.js";
import { gesamtWertung, kategorienSpanne, spanneText } from "../model.js";
import { formatWertung } from "../sortierung.js";

const fmt = (x) => (x === null ? "–" : formatWertung(x));

// Vergleich eines eigenen Titels mit dem Eintrag einer anderen Person (v = Eintrag aus vergleiche() in abgleich.js).
// Wird in der Ansicht des fremden Profils gezeigt, nicht im eigenen Titelprofil.
export function vergleichsBlock(t, v) {
  const sie = gesamtWertung(v.fremd), ich = gesamtWertung(t);
  const reihen = v.kategorien.map((k) => {
    const diff = k.ich !== null && k.sie !== null ? Math.abs(k.ich - k.sie) : 0;
    return h("tr", { class: diff >= 3 ? "gross" : "" }, h("th", { scope: "row" }, k.name), h("td", null, fmt(k.ich)), h("td", null, fmt(k.sie)));
  });
  const notizen = v.fremd.sichtungen.filter((s) => s.notiz);
  return h("section", { class: "vergleich" },
    h("h3", null, "Im Vergleich mit " + v.name + " ", info("Links stehst du, rechts die andere Person (Stand ihres Profils bei dir). Kategorien, bei denen ihr 3 Punkte oder mehr auseinanderliegt, sind hervorgehoben. Ein „–“ heißt: Diese Kategorie wurde dort nicht bewertet.")),
    v.status === "vielleicht" ? h("p", { class: "hinweis" }, "Gleicher Name und gleiche Art, aber nicht sicher derselbe Titel.") : null,
    h("p", { class: "gesamt" }, "Du: " + (ich !== null ? "★ " + formatWertung(ich) : "noch nicht bewertet") + " · " + v.name + ": " + (sie !== null ? "★ " + formatWertung(sie) + " (" + spanneText(kategorienSpanne(v.fremd)) + ")" : "unbewertet")),
    reihen.length ? h("table", { class: "vergleich-tabelle" }, h("thead", null, h("tr", null, h("th", null, "Kategorie"), h("th", null, "Du"), h("th", null, v.name))), h("tbody", null, reihen)) : h("p", { class: "hinweis" }, "Noch keine Punkte zum Vergleichen."),
    notizen.map((s) => h("p", { class: "notiz" }, h("strong", null, v.name + (s.ton ? " (" + s.ton + ")" : "") + ": "), s.notiz)));
}
