// Genres zum Durchschauen und Antippen: fertige Liste, Suche, eigene Eingabe. Aendert nur ueber "umschalten".
import { h } from "./dom.js";
import { gruppenFuer, ALLE_GENRES } from "../genreliste.js";
import { normalisiereGenres } from "../genres.js";
import { passtZuSuche } from "../suchtext.js";

// hat(): alle Genres des Titels, fest(): die aus der Quelle (nicht abwaehlbar), benutzt: Namen aus der eigenen Bibliothek,
// umschalten(name, an): speichert; danach zeichnet sich die Liste selbst neu.
export function genreWahl({ art, hat, fest = () => [], benutzt = [], umschalten }) {
  const klein = (l) => new Set(l.map((x) => x.toLowerCase()));
  const feld = h("input", { type: "search", maxlength: 30, placeholder: "Genre suchen oder eigenes eingeben", "aria-label": "Genre suchen oder eigenes eingeben", oninput: () => zeichne() });
  const platz = h("div", { class: "genre-gruppen" }), fehler = h("p", { class: "hinweis fehler", role: "alert" });
  let restOffen = false;
  const schalte = async (name, an) => {
    fehler.textContent = "";
    if (klein(hat()).has(name.toLowerCase()) !== an) { try { await umschalten(name, an); } catch (e) { fehler.textContent = e.message; } } // sonst schneller Doppeltipp: schon erledigt
    const mitFokus = platz.contains(document.activeElement);
    const finde = () => [...platz.querySelectorAll(".chip")].find((x) => x.dataset.genre === name), hoehe = (b) => b.getBoundingClientRect().top - platz.getBoundingClientRect().top;
    const alt = finde(), stelle = alt && hoehe(alt);
    zeichne();
    const neu = finde(); if (!neu) return;
    if (alt) platz.scrollTop += hoehe(neu) - stelle; // die Liste ist neu gebaut: das angetippte Genre bleibt unter dem Finger
    if (mitFokus) neu.focus({ preventScroll: true });
  };
  function zeichne() {
    const da = klein(hat()), quelle = klein(fest()), q = feld.value.trim();
    const chip = (g) => { const an = da.has(g.toLowerCase()), f = quelle.has(g.toLowerCase()); return h("button", { type: "button", "data-genre": g, class: "chip" + (an ? " aktiv" : ""), "aria-pressed": String(an), disabled: f, title: f ? "Kommt vom Titel selbst" : false, onclick: () => schalte(g, !an) }, (an ? "✓ " : "") + g); };
    const gruppe = (name, genres) => (genres.length ? h("section", null, h("h4", null, name), h("div", { class: "chips" }, genres.map(chip))) : null);
    const bekannt = klein(ALLE_GENRES), eigene = [...new Set(benutzt.concat(hat()))].filter((g) => !bekannt.has(g.toLowerCase()));
    const { oben, rest } = gruppenFuer(art);
    if (q) {
      const treffer = [...new Set(ALLE_GENRES.concat(eigene))].filter((g) => passtZuSuche(g, q)), neu = normalisiereGenres([q])[0] || q;
      const genau = treffer.some((g) => g.toLowerCase() === neu.toLowerCase());
      platz.replaceChildren(...[gruppe("Treffer", treffer), genau ? null : h("p", null, h("button", { type: "button", class: "sekundaer", onclick: async () => { await schalte(neu, true); if (!fehler.textContent) { feld.value = ""; zeichne(); } } }, "„" + neu + "“ als eigenes Genre hinzufügen"))].filter(Boolean));
      return;
    }
    platz.replaceChildren(...[gruppe("Deine eigenen", eigene), ...oben.map((g) => gruppe(g.name, g.genres)),
      rest.length ? h("details", { open: restOffen, ontoggle: (e) => { restOffen = e.target.open; } }, h("summary", null, "Weitere: " + rest.map((g) => g.name).join(", ")), rest.map((g) => gruppe(g.name, g.genres))) : null].filter(Boolean));
  }
  feld.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); const b = platz.querySelector("p>button"); if (b) b.click(); } });
  zeichne();
  return h("div", { class: "genre-wahl" }, feld, fehler, platz);
}
