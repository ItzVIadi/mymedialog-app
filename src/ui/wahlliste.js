// Liste zum Durchschauen und Antippen mit Suche und eigener Eingabe, gemeinsam fuer Genres und Kategorien. Aendert nur ueber "umschalten".
import { h } from "./dom.js";

// hat(): gewaehlte Kennungen, fest(): davon nicht abwaehlbare, festText: warum nicht.
// gruppen(): {oben, rest} (rest = Gruppen anderer Arten, stehen darunter) mit je {name, eintraege: [{id, name}]}; suche(text): {treffer, neu, hinweis} (neu = als eigener Eintrag anlegbar).
// umschalten(eintrag, an) speichert (id fehlt bei einer eigenen Eingabe); danach zeichnet sich die Liste selbst neu.
// Kopf der aufklappbaren Auswahl: ein deutlicher Knopf ueber den Noten (Nutzerwunsch 2026-12-26). Der Text wechselt per CSS.
export const auswahlKopf = (was) => h("summary", null, h("span", { class: "wenn-zu" }, "Weitere " + was + " anzeigen"), h("span", { class: "wenn-auf" }, was + " ausblenden"));

export function wahlListe({ was, klasse = "", hat, fest = () => [], festText = "", gruppen, suche, umschalten }) {
  const klein = (l) => new Set(l.map((x) => x.toLowerCase()));
  const platzhalter = was + " suchen oder " + (was === "Genre" ? "eigenes" : "eigene") + " eingeben";
  const feld = h("input", { type: "search", maxlength: 30, placeholder: was === "Genre" ? "Suchen oder eigenes eingeben" : "Suchen oder eigene eingeben", "aria-label": platzhalter, oninput: () => zeichne() });
  const platz = h("div", { class: "genre-gruppen" }), fehler = h("p", { class: "hinweis fehler", role: "alert" });
  const finde = (id) => [...platz.querySelectorAll(".chip")].find((x) => x.dataset.wahl === id), oben = (b) => b.getBoundingClientRect().top;
  // Zeichnet neu und haelt das Angetippte unter dem Finger, auch wenn darueber etwas dazukam. aendere() laeuft bis zu seinem ersten await.
  const haltend = (id, aendere) => {
    const mitFokus = platz.contains(document.activeElement), alt = finde(id), stelle = alt && oben(alt), innen = alt && stelle - oben(platz);
    const p = aendere();
    zeichne();
    const neu = finde(id);
    if (neu && platz.isConnected) {
      if (alt) {
        platz.scrollTop += oben(neu) - oben(platz) - innen;
        const rest = oben(neu) - stelle; if (Math.abs(rest) > 1) scrollBy({ top: rest, behavior: "instant" });
      }
      if (mitFokus) neu.focus({ preventScroll: true });
    }
    return p;
  };
  const schalte = async (e, an) => {
    fehler.textContent = "";
    if (e.id && klein(hat()).has(e.id.toLowerCase()) === an) { zeichne(); return; } // schneller Doppeltipp: schon erledigt
    const p = haltend(e.id, () => umschalten(e, an)), stand = hat().join("\n"); // vor dem Speichern, sonst sieht man die Liste kurz springen
    try { await p; } catch (x) { fehler.textContent = x.message; }
    if (!e.id || fehler.textContent || hat().join("\n") !== stand) haltend(e.id, () => {});
  };
  function zeichne() {
    const da = klein(hat()), gebunden = klein(fest()), q = feld.value.trim();
    const chip = (e) => { const an = da.has(e.id.toLowerCase()), f = gebunden.has(e.id.toLowerCase()); return h("button", { type: "button", "data-wahl": e.id, class: "chip" + (an ? " aktiv" : "") + (/\S{22}/.test(e.name) ? " lang" : ""), "aria-pressed": String(an), disabled: f, title: f ? festText : false, onclick: () => schalte(e, !an) }, e.name); };
    const gruppe = (g) => (g.eintraege.length ? h("section", null, h("h4", null, g.name), h("div", { class: "chips" }, g.eintraege.map(chip))) : null);
    if (q) {
      const s = suche(q);
      platz.replaceChildren(...[gruppe({ name: "Treffer", eintraege: s.treffer }), s.hinweis ? h("p", { class: "hinweis" }, s.hinweis) : null,
        s.neu ? h("p", null, h("button", { type: "button", class: "sekundaer eigener-eintrag", onclick: async () => { await schalte({ id: null, name: s.neu }, true); if (!fehler.textContent) { feld.value = ""; zeichne(); } } }, "„" + s.neu + "“ als " + (was === "Genre" ? "eigenes Genre" : "eigene Kategorie") + " hinzufügen")) : null].filter(Boolean));
      return;
    }
    const { oben, rest } = gruppen();
    platz.replaceChildren(...oben.concat(rest).map(gruppe).filter(Boolean));
  }
  feld.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); const b = platz.querySelector(".eigener-eintrag"); if (b) b.click(); } });
  zeichne();
  const el = h("div", { class: ("genre-wahl " + klasse).trim() }, feld, fehler, platz);
  el.zeichne = zeichne; // wenn sich die Auswahl von aussen geaendert hat
  return el;
}
