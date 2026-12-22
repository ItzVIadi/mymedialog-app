import { h, leeren, info } from "./dom.js";
import { statistik, rueckblick, jahreVon } from "../statistik.js";
import { formatWertung } from "../sortierung.js";
import { artName } from "../arten.js";

const MONATE = ["Januar", "Februar", "März", "April", "Mai", "Juni", "Juli", "August", "September", "Oktober", "November", "Dezember"];
const mehrzahl = (n, eins, viele) => n + " " + (n === 1 ? eins : viele);
const kachel = (name, wert) => h("div", { class: "st-kachel" }, h("span", { class: "st-wert" }, wert), h("span", { class: "st-name" }, name));
const karte = (titel, hilfe, ...inhalt) => h("section", { class: "st-karte" }, h("h3", null, titel, hilfe ? [" ", info(hilfe)] : null), inhalt);

// Liegende Balken: [{ name, wert (Zahl), text, zusatz, mehr }]
const balken = (zeilen, hoechst) => h("ul", { class: "st-balken" }, zeilen.map((z) => h("li", { title: z.name + ": " + z.mehr },
  h("span", { class: "st-zeile" }, h("span", null, z.name), z.zusatz ? h("span", { class: "st-zusatz" }, z.zusatz) : null),
  h("span", { class: "st-spur" }, !z.wert ? null : h("span", { class: "st-fuell", style: "width:calc((100% - 44px) * " + (hoechst ? z.wert / hoechst : 0) + ")" }), h("span", { class: "st-zahl" }, z.text)))));

// Stehende Saeulen mit der Zahl obendrauf (0 bleibt leer).
const saeulen = (werte, namen, lang) => {
  const max = Math.max(...werte, 1);
  return h("ul", { class: "st-saeulen" }, werte.map((w, i) => h("li", { title: lang(i, w), "aria-label": lang(i, w) },
    h("span", { class: "st-feld", "aria-hidden": "true" }, h("span", { class: "st-zahl" }, w || ""), h("span", { class: "st-saeule", style: "height:" + Math.round((w / max) * 110) + "px" })),
    h("span", { class: "st-achse", "aria-hidden": "true" }, namen[i]))));
};

export function zeigeStatistik(root, ctx) {
  const z = ctx.bib.zustand, s = statistik(z), jahre = jahreVon(z);
  root.append(h("h2", null, "Statistik ", info("Alles wird nur auf deinem Gerät berechnet und nicht geteilt. Titel auf deiner Merkliste zählen nur bei „Noch anschauen“ mit.")));
  if (!s.gesehen && !s.schaut && !s.abgebrochen) {
    root.append(h("p", { class: "hinweis" }, "Noch nichts auszuwerten. Sobald du etwas angeschaut und bewertet hast, siehst du hier deine Zahlen."), h("a", { class: "haupt", href: "#/neu" }, "Titel hinzufügen"));
    return;
  }
  root.append(h("div", { class: "st-kacheln" }, kachel("Angeschaut", s.gesehen), kachel("Schaue gerade", s.schaut), kachel("Abgebrochen", s.abgebrochen), kachel("Noch anschauen", s.geplant), kachel("Dein Durchschnitt", s.schnitt === null ? "–" : "★\u00a0" + formatWertung(s.schnitt))));

  const raster = h("div", { class: "st-raster" });
  raster.append(karte("Angeschaut je Art", "Der Balken zeigt, wie viele Titel du angeschaut hast. „Ø“ ist dein Durchschnitt; dort zählen auch bewertete Titel mit, die du gerade schaust oder abgebrochen hast.",
    balken(s.jeArt.map((a) => ({ name: a.name, wert: a.anzahl, text: a.anzahl, zusatz: a.schnitt === null ? "nicht bewertet" : "Ø " + formatWertung(a.schnitt), mehr: a.anzahl + " angeschaut, " + a.bewertet + " bewertet" })), Math.max(...s.jeArt.map((a) => a.anzahl), 1))));
  if (s.bewertet) raster.append(karte("Wie du bewertest", "Anzahl der Titel je Note, auf ganze Noten gerundet.",
    saeulen(s.noten, s.noten.map((_, i) => i), (i, w) => "Note " + i + ": " + mehrzahl(w, "Titel", "Titel"))));
  if (s.haeufig.length) raster.append(karte("Häufigste Genres", "Ein Titel mit mehreren Genres zählt bei jedem davon.",
    balken(s.haeufig.map((g) => ({ name: g.name, wert: g.anzahl, text: g.anzahl, mehr: g.anzahl + " Titel" })), s.haeufig[0].anzahl)));
  if (s.haeufig.length) raster.append(karte("Am besten bewertete Genres", "Ein Genre zählt hier erst ab drei bewerteten Titeln, damit kein einzelner Titel gewinnt.",
    s.beste.length ? balken(s.beste.map((g) => ({ name: g.name, wert: g.wert, text: formatWertung(g.wert), zusatz: g.anzahl + " Titel", mehr: "Durchschnitt " + formatWertung(g.wert) + " aus " + g.anzahl + " Titeln" })), 10)
      : h("p", { class: "hinweis" }, "Noch kein Genre mit drei bewerteten Titeln.")));
  root.append(raster);

  if (!jahre.length) return;
  let jahr = jahre.includes(ctx.statistikJahr) ? ctx.statistikJahr : jahre[0];
  const inhalt = h("div");
  const wahl = h("select", { "aria-label": "Jahr", onchange: (e) => { jahr = ctx.statistikJahr = Number(e.target.value); zeichne(); } }, jahre.map((j) => h("option", { value: j, selected: j === jahr }, j)));
  function zeichne() {
    const r = rueckblick(z, jahr);
    leeren(inhalt).append(
      h("p", null, mehrzahl(r.titel, "Titel", "Titel") + " mit " + mehrzahl(r.bewertungen, "Bewertung", "Bewertungen") + ", Durchschnitt ★\u00a0" + formatWertung(r.schnitt)),
      h("div", { class: "st-raster" },
        h("div", null, h("h4", null, "Bewertungen je Monat"), saeulen(r.monate, MONATE.map((m) => m.slice(0, 1)), (i, w) => MONATE[i] + ": " + mehrzahl(w, "Bewertung", "Bewertungen"))),
        h("div", null, h("h4", null, "Deine besten Titel"), h("ol", { class: "st-beste" }, r.beste.map(({ titel: t, wert }) => h("li", null, h("a", { href: "#/titel/" + encodeURIComponent(t.id) },
          t.bild ? h("img", { src: t.bild, alt: "", loading: "lazy" }) : h("span", { class: "st-ohnebild", "aria-hidden": "true" }, t.titel.slice(0, 1)),
          h("span", { class: "st-titel" }, t.titel, h("span", { class: "st-zusatz" }, artName(z.arten || [], t.art))), h("strong", null, "★\u00a0" + formatWertung(wert)))))))));
  }
  zeichne();
  root.append(h("section", { class: "st-karte" }, h("div", { class: "st-kopf" }, h("h3", null, "Jahresrückblick ", info("Grundlage ist das Datum „Gesehen am“ deiner Bewertungen. Titel ohne Bewertung fehlen hier.")), wahl), inhalt));
}
