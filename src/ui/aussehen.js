// Design und eigener Hintergrund anwenden und einstellen. Gilt nur fuer dieses Geraet: Wahl in localStorage, Bild in IndexedDB ("hintergrundbild").
import { h, info } from "./dom.js";
import { gleiter } from "./regler.js";
import { bildAusDatei } from "../bild.js";
import { DESIGNS, GRUND, lesbareFarbe, schleierFuer, pruefeAussehen, helligkeit } from "../aussehen.js";

const KEY = "mymedialog.aussehen", BILD = "hintergrundbild";
const FARBEN = [["#1b2a4a", "Nachtblau"], ["#123b34", "Waldgrün"], ["#3b1f4d", "Violett"], ["#4a1f2b", "Weinrot"], ["#4a3416", "Braun"], ["#2b2f36", "Grau"], ["#000000", "Schwarz"]];
const FARBEN_HELL = [["#d6e4ff", "Himmelblau"], ["#d5efe0", "Mint"], ["#e8dcf7", "Flieder"], ["#fbdde3", "Rosa"], ["#fbe9cf", "Sand"], ["#e4e7ec", "Hellgrau"], ["#ffffff", "Weiß"]];
const lese = () => { try { return pruefeAussehen(JSON.parse(localStorage.getItem(KEY))); } catch (_) { return pruefeAussehen(null); } };
let a = lese(), bild = null;
const systemHell = matchMedia("(prefers-color-scheme: light)");
const design = () => (a.design === "geraet" ? (systemHell.matches ? "hell" : "dunkel") : a.design);
const schleier = () => a.schleier ?? schleierFuer(a.unten, a.oben, design());

function wendeAn() {
  const w = document.documentElement, d = design(), eigen = a.hintergrund === "farbe" || (a.hintergrund === "bild" && !!bild);
  w.dataset.design = d;
  w.toggleAttribute("data-eigen", eigen);
  if (a.hintergrund === "farbe") w.style.setProperty("--bg", lesbareFarbe(a.farbe, d)); else w.style.removeProperty("--bg");
  let el = document.getElementById("hintergrund");
  if (a.hintergrund === "bild" && bild) {
    if (!el) { el = h("div", { id: "hintergrund", "aria-hidden": "true" }); document.body.prepend(el); }
    const p = Math.round(schleier() * 100) + "%", f = "color-mix(in srgb, " + GRUND[d] + " " + p + ", transparent)";
    el.style.backgroundImage = "linear-gradient(" + f + "," + f + "),url(\"" + bild + "\")";
  } else if (el) el.remove();
  const meta = document.querySelector("meta[name=theme-color]");
  if (meta) meta.content = d === "hell" ? "#ffffff" : "#0f1624";
}
export async function starteAussehen(adapter) {
  systemHell.addEventListener("change", wendeAn);
  // Anderes Fenster: Wahl uebernehmen
  addEventListener("storage", async (e) => { if (e.key !== KEY) return; a = lese(); if (a.hintergrund === "bild") bild = await adapter.get(BILD).catch(() => null); wendeAn(); });
  wendeAn();
  if (a.hintergrund === "bild") { try { bild = (await adapter.get(BILD)) || null; } catch (_) { bild = null; } wendeAn(); }
}

// Helligkeit der dunkelsten und hellsten Bildteile (5 % / 95 %), danach richtet sich die automatische Abdeckung.
async function messe(url) {
  const img = new Image(); img.src = url; await img.decode();
  const c = document.createElement("canvas"); c.width = c.height = 40;
  const g = c.getContext("2d", { willReadFrequently: true }); g.drawImage(img, 0, 0, 40, 40);
  const d = g.getImageData(0, 0, 40, 40).data, l = [];
  for (let i = 0; i < d.length; i += 4) l.push(helligkeit([d[i], d[i + 1], d[i + 2]]));
  l.sort((x, y) => x - y);
  return { unten: l[Math.floor(l.length * 0.05)], oben: l[Math.floor(l.length * 0.95)] };
}

export function aussehenAbschnitt(ctx) {
  const platz = h("div"), fehler = h("p", { class: "hinweis fehler", role: "alert" });
  const setze = (neu) => { a = pruefeAussehen({ ...a, ...neu });
    // Vorschlagsfarbe des anderen Designs: die an derselben Stelle nehmen (Nachtblau <-> Himmelblau)
    const [hier, dort] = design() === "hell" ? [FARBEN_HELL, FARBEN] : [FARBEN, FARBEN_HELL], platz = dort.findIndex(([f]) => f === a.farbe);
    if (platz >= 0) a.farbe = hier[platz][0];
    wendeAn(); try { localStorage.setItem(KEY, JSON.stringify(a)); fehler.textContent = ""; } catch (_) { fehler.textContent = "Die Wahl konnte nicht gespeichert werden und gilt nur bis zum Schließen."; } zeichne(); };
  const datei = h("input", { type: "file", accept: "image/*", class: "versteckt", "aria-label": "Hintergrundbild wählen", onchange: async () => {
    const f = datei.files[0]; datei.value = "";
    if (!f) return;
    fehler.textContent = "";
    try { const neu = await bildAusDatei(f, 1920), m = await messe(neu); await ctx.adapter.set(BILD, neu); bild = neu; setze({ hintergrund: "bild", schleier: null, ...m }); }
    catch (e) { fehler.textContent = e.message; }
  } });
  const wahl = (liste, jetzt, fn, name) => h("div", { class: "chips", role: "group", "aria-label": name }, liste.map(([k, n]) => h("button", { type: "button", class: "chip" + (jetzt === k ? " aktiv" : ""), "aria-pressed": String(jetzt === k), onclick: () => fn(k) }, n)));
  function zeichne() {
    const d = design(), auto = schleierFuer(a.unten, a.oben, d);
    const teile = [h("p", { class: "feldname" }, "Design"), wahl(DESIGNS, a.design, (k) => setze({ design: k }), "Design"),
      h("p", { class: "feldname" }, "Hintergrund"), wahl([["standard", "Standard"], ["farbe", "Farbe"], ["bild", "Eigenes Bild"]], a.hintergrund, async (k) => {
        if (k === "bild" && !bild) { try { bild = (await ctx.adapter.get(BILD)) || null; } catch (_) { bild = null; } if (!bild) { datei.click(); return; } }
        setze({ hintergrund: k });
      }, "Hintergrund")];
    if (a.hintergrund === "farbe") teile.push(h("div", { class: "farben" }, (d === "hell" ? FARBEN_HELL : FARBEN).map(([f, n]) => { const b = h("button", { type: "button", class: "farbe", "aria-label": n, title: n, "aria-pressed": String(a.farbe === f), onclick: () => setze({ farbe: f }) }); b.style.background = f; return b; }),
      h("label", { class: "eigene-farbe" }, "Eigene ", h("input", { type: "color", value: a.farbe, "aria-label": "Eigene Farbe", onchange: (e) => setze({ farbe: e.target.value }) }))),
      lesbareFarbe(a.farbe, d) !== a.farbe ? h("p", { class: "hinweis" }, "Die Farbe ist etwas " + (d === "hell" ? "aufgehellt" : "abgedunkelt") + ", damit du alles lesen kannst.") : null);
    if (a.hintergrund === "bild" && bild) {
      const hinweis = h("p", { class: "hinweis" }), warne = () => { hinweis.textContent = schleier() < auto - 0.02 ? "So kann Text auf dem Bild schwer lesbar sein." : ""; };
      const regler = h("input", { type: "range", min: 0, max: 95, step: 1, value: Math.round(schleier() * 100), "aria-label": d === "hell" ? "Bild aufhellen" : "Bild abdunkeln", oninput: () => { a.schleier = Number(regler.value) / 100; wendeAn(); warne(); }, onchange: () => setze({ schleier: Number(regler.value) / 100 }) });
      warne();
      teile.push(h("label", { class: "bild-regler" }, d === "hell" ? "Bild aufhellen" : "Bild abdunkeln", gleiter(regler)), hinweis,
        h("div", { class: "zeile" }, h("button", { type: "button", class: "sekundaer", onclick: () => datei.click() }, "Anderes Bild"), a.schleier !== null ? h("button", { type: "button", class: "sekundaer", onclick: () => setze({ schleier: null }) }, "Automatisch") : null,
          h("button", { type: "button", class: "link", onclick: async () => { try { await ctx.adapter.delete(BILD); } catch (_) {} bild = null; setze({ hintergrund: "standard" }); } }, "Bild entfernen")));
    }
    platz.replaceChildren(...teile.filter(Boolean));
  }
  zeichne();
  return h("section", { class: "einst" }, h("h3", null, "Aussehen ", info("Design und Hintergrund gelten nur auf diesem Gerät, wie bei einem Handy-Hintergrund. Sie werden nicht geteilt und stehen nicht in der Sicherungsdatei. Dein Bild bleibt auf dem Gerät.")), platz, datei, fehler);
}
