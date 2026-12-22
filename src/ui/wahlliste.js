// Liste zum Durchschauen und Antippen mit Suche und eigener Eingabe, gemeinsam fuer Genres und Kategorien. Aendert nur ueber "umschalten".
import { h } from "./dom.js";

// hat(): gewaehlte Kennungen, fest(): davon nicht abwaehlbare, festText: warum nicht.
// gruppen(): {oben, rest} mit je {name, eintraege: [{id, name}]}; suche(text): {treffer, neu, hinweis} (neu = als eigener Eintrag anlegbar).
// umschalten(eintrag, an) speichert (id fehlt bei einer eigenen Eingabe); danach zeichnet sich die Liste selbst neu.
export function wahlListe({ was, klasse = "", hat, fest = () => [], festText = "", gruppen, suche, umschalten }) {
  const klein = (l) => new Set(l.map((x) => x.toLowerCase()));
  const platzhalter = was + " suchen oder " + (was === "Genre" ? "eigenes" : "eigene") + " eingeben";
  const feld = h("input", { type: "search", maxlength: 30, placeholder: was === "Genre" ? "Suchen oder eigenes eingeben" : "Suchen oder eigene eingeben", "aria-label": platzhalter, oninput: () => zeichne() });
  const platz = h("div", { class: "genre-gruppen" }), fehler = h("p", { class: "hinweis fehler", role: "alert" });
  let restOffen = false;
  const schalte = async (e, an) => {
    fehler.textContent = "";
    const finde = () => [...platz.querySelectorAll(".chip")].find((x) => x.dataset.wahl === e.id), oben = (b) => b.getBoundingClientRect().top;
    const mitFokus = platz.contains(document.activeElement), alt = finde();
    const stelle = alt && oben(alt), innen = alt && stelle - oben(platz);
    if (!e.id || klein(hat()).has(e.id.toLowerCase()) !== an) { try { await umschalten(e, an); } catch (x) { fehler.textContent = x.message; } } // sonst schneller Doppeltipp: schon erledigt
    zeichne();
    const neu = finde(); if (!neu || !platz.isConnected) return;
    if (alt) {
      platz.scrollTop += oben(neu) - oben(platz) - innen; // die Liste ist neu gebaut: das Angetippte bleibt unter dem Finger
      const rest = oben(neu) - stelle; if (Math.abs(rest) > 1) scrollBy({ top: rest, behavior: "instant" }); // auch wenn darueber etwas dazukam
    }
    if (mitFokus) neu.focus({ preventScroll: true });
  };
  function zeichne() {
    const da = klein(hat()), gebunden = klein(fest()), q = feld.value.trim();
    const chip = (e) => { const an = da.has(e.id.toLowerCase()), f = gebunden.has(e.id.toLowerCase()); return h("button", { type: "button", "data-wahl": e.id, class: "chip" + (an ? " aktiv" : ""), "aria-pressed": String(an), disabled: f, title: f ? festText : false, onclick: () => schalte(e, !an) }, (an ? "✓ " : "") + e.name); };
    const gruppe = (g) => (g.eintraege.length ? h("section", null, h("h4", null, g.name), h("div", { class: "chips" }, g.eintraege.map(chip))) : null);
    if (q) {
      const s = suche(q);
      platz.replaceChildren(...[gruppe({ name: "Treffer", eintraege: s.treffer }), s.hinweis ? h("p", { class: "hinweis" }, s.hinweis) : null,
        s.neu ? h("p", null, h("button", { type: "button", class: "sekundaer eigener-eintrag", onclick: async () => { await schalte({ id: null, name: s.neu }, true); if (!fehler.textContent) { feld.value = ""; zeichne(); } } }, "„" + s.neu + "“ als " + (was === "Genre" ? "eigenes Genre" : "eigene Kategorie") + " hinzufügen")) : null].filter(Boolean));
      return;
    }
    const { oben, rest } = gruppen();
    platz.replaceChildren(...[...oben.map(gruppe),
      rest.length ? h("details", { open: restOffen, ontoggle: (e) => { restOffen = e.target.open; } }, h("summary", null, "Weitere: " + rest.map((g) => g.name).join(", ")), rest.map(gruppe)) : null].filter(Boolean));
  }
  feld.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); const b = platz.querySelector(".eigener-eintrag"); if (b) b.click(); } });
  zeichne();
  const el = h("div", { class: ("genre-wahl " + klasse).trim() }, feld, fehler, platz);
  el.zeichne = zeichne; // wenn sich die Auswahl von aussen geaendert hat
  return el;
}
