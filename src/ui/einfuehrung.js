// Kurze Einfuehrung: vier Karten, jederzeit ueberspringbar. Kommt einmal nach der Namenseingabe von selbst, sonst ueber das Menue.
import { h } from "./dom.js";
import { symbol } from "./symbole.js";
import { ordnerMoeglich } from "./autosicherung.js";

const reihe = (...k) => h("div", { class: "einf-reihe" }, k);
const balken = (name, n) => reihe(h("span", { class: "einf-name" }, name), h("span", { class: "einf-balken" }, h("span", { style: "width:" + n * 10 + "%" })), h("b", null, String(n)));

const karten = () => [
  { titel: "Titel hinzufügen", text: "Such nach dem Namen und tippe auf den Treffer. Bild, Jahr und Genres kommen von selbst.",
    bild: [h("div", { class: "einf-feld" }, "Name suchen …"), reihe(h("span", { class: "einf-cover" }, symbol("film")), h("span", { class: "einf-name breit" }, "Dein Film"), h("span", { class: "einf-chip an" }, "+"))] },
  { titel: "Drei Listen", text: "„Angeschaut“ ist fertig, „Schaue gerade“ merkt sich deine Folge, „Noch anschauen“ ist deine Merkliste.",
    bild: [h("span", { class: "einf-chip an" }, "Angeschaut"), h("span", { class: "einf-chip" }, "Schaue gerade"), h("span", { class: "einf-chip" }, "Noch anschauen")] },
  { titel: "Bewerten, wie du magst", text: "Gib eine allgemeine Note von 0 bis 10 oder einzelne für Genres und Kategorien. Den Durchschnitt rechnet die App aus.",
    bild: [balken("Story", 9), balken("Musik", 7), h("strong", { class: "einf-stern" }, "★ 8")] },
  { titel: "Nichts verlieren", text: "Deine Daten liegen nur auf diesem Gerät. " + (ordnerMoeglich() ? "Schalte unter „Sicherung“ einmal die automatische Sicherung ein, danach läuft sie von selbst." : "Speichere unter „Sicherung“ ab und zu eine Datei, die App erinnert dich daran."),
    bild: [h("span", { class: "einf-gross" }, symbol("sicherung"))] },
];

export function zeigeEinfuehrung(root, ctx) {
  const liste = karten(), leer = !Object.keys(ctx.bib.zustand.titel).length;
  let i = 0;
  // Alle Karten liegen uebereinander: So ist der Platz immer gleich hoch und die Knoepfe springen nicht.
  const el = liste.map((k) => h("section", { class: "einf-karte" }, h("div", { class: "einf-bild", "aria-hidden": "true" }, k.bild), h("h2", null, k.titel), h("p", null, k.text)));
  const stand = h("span", { class: "einf-stand", role: "status" });
  const punkte = liste.map(() => h("span", { class: "einf-punkt" }));
  const zu = () => ctx.ersetze("#/");
  const zurueck = h("button", { type: "button", class: "sekundaer", onclick: () => geh(i - 1) }, "Zurück");
  const weiter = h("button", { type: "button", class: "haupt", onclick: () => (i < liste.length - 1 ? geh(i + 1) : leer ? ctx.ersetze("#/neu") : zu()) });
  function geh(n) {
    i = Math.max(0, Math.min(liste.length - 1, n));
    el.forEach((e, k) => { e.classList.toggle("da", k === i); e.inert = k !== i; });
    punkte.forEach((p, k) => p.classList.toggle("da", k === i));
    stand.textContent = i + 1 + " von " + liste.length;
    zurueck.disabled = i === 0;
    weiter.textContent = i < liste.length - 1 ? "Weiter" : leer ? "Ersten Titel hinzufügen" : "Fertig";
  }
  let start = null;
  const feld = h("div", { class: "einf-karten" }, el);
  feld.addEventListener("touchstart", (e) => { start = e.touches.length === 1 ? [e.touches[0].clientX, e.touches[0].clientY] : null; }, { passive: true });
  feld.addEventListener("touchend", (e) => {
    if (!start) return;
    const dx = e.changedTouches[0].clientX - start[0], dy = e.changedTouches[0].clientY - start[1]; start = null;
    if (Math.abs(dx) > 50 && Math.abs(dx) > 1.5 * Math.abs(dy)) geh(i + (dx < 0 ? 1 : -1));
  }, { passive: true });
  const taste = (e) => { if (e.key === "ArrowRight") geh(i + 1); else if (e.key === "ArrowLeft") geh(i - 1); else if (e.key === "Escape") zu(); };
  document.addEventListener("keydown", taste); ctx.beimSchliessen.add(() => document.removeEventListener("keydown", taste));
  geh(0);
  root.append(h("div", { class: "einfuehrung" },
    h("div", { class: "einf-kopf" }, stand, h("button", { type: "button", class: "link", onclick: zu }, "Überspringen")),
    feld, h("div", { class: "einf-punkte", "aria-hidden": "true" }, punkte), h("div", { class: "einf-knoepfe" }, zurueck, weiter)));
}
