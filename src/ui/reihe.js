// Ordner fuer zusammengehoerige Titel: Hinweis "gehoert zu einer Reihe", Auswahl der Teile und Uebersicht.
import { h, leeren, info } from "./dom.js";
import { ladeBundle } from "../sources/bundle.js";
import { merkeBundle, loeseOrdner, ordnerWertung, gruppeVon, teilId } from "../gruppen.js";
import { gesamtWertung, istGeplant, newTitel, setzeGeplant } from "../model.js";
import { formatWertung } from "../sortierung.js";

const FORMAT = { TV: "Serie", TV_SHORT: "Kurzserie", MOVIE: "Film", OVA: "OVA", ONA: "Web-Serie", SPECIAL: "Special", MANGA: "Manga", NOVEL: "Roman", ONE_SHOT: "One-Shot" };
const teilText = (x) => [FORMAT[x.format], x.offen ? (x.jahr ? "angekündigt für " + x.jahr : "angekündigt") : x.jahr, x.folgen ? x.folgen + (x.folgen === 1 ? " Folge" : " Folgen") : null].filter(Boolean).join(" · ");
const bildVon = (x) => (x.bild ? h("img", { src: x.bild, alt: "", loading: "lazy" }) : h("div", { class: "ohnebild klein" }, x.titel.slice(0, 1)));

// Je Titel nur einmal pro Sitzung bei der Quelle nachfragen
function hole(ctx, t) {
  const merk = ctx.bundles || (ctx.bundles = new Map());
  const id = teilId(t);
  if (!merk.has(id)) merk.set(id, ladeBundle(t, { tmdbKey: ctx.tmdbKey }).catch((e) => { merk.delete(id); throw e; }));
  return merk.get(id);
}

// Auf Vorschau und Profil: erscheint nur, wenn es weitere Teile gibt.
export function reiheHinweis(ctx, t) {
  const box = h("div", { class: "reihe-hinweis", hidden: true });
  const gid = gruppeVon(ctx.bib.zustand, teilId(t));
  const zeige = (...kinder) => { box.hidden = false; leeren(box); box.append(...kinder); };
  if (gid) { zeige(h("span", null, "Gehört zum Ordner „" + ctx.bib.zustand.gruppen[gid].name + "“."), h("a", { class: "knopf-link", href: "#/ordner/" + encodeURIComponent(gid) }, "Ordner öffnen")); return box; }
  hole(ctx, t).then((b) => {
    if (!b) return;
    zeige(h("span", null, "Es gibt eine ganze Reihe: " + b.teile.length + " Teile."),
      h("button", { type: "button", class: "sekundaer", onclick: () => { ctx.reihe = { bundle: b, von: teilId(t) }; ctx.gehe("#/reihe"); } }, "Teile ansehen und auswählen"));
  }).catch(() => { /* ohne Netz: kein Hinweis */ });
  return box;
}

export function zeigeReihe(root, ctx) {
  if (!ctx.reihe) { ctx.gehe("#/neu"); return; }
  const { bundle, von } = ctx.reihe;
  const z = ctx.bib.zustand;
  const wahlen = new Map();
  const fehler = h("p", { class: "hinweis fehler", role: "alert" });
  const speichern = h("button", { type: "button", class: "haupt ordner-speichern" });
  const zaehle = () => [...wahlen.values()].filter((s) => s.value).length;
  const beschrifte = () => { const n = zaehle(); speichern.textContent = n ? "Ordner speichern (" + n + " neu)" : "Ordner speichern"; };
  const zeilen = bundle.teile.map((x) => {
    const id = teilId(x);
    const da = Object.hasOwn(z.titel, id);
    let rechts;
    if (da) rechts = h("span", { class: "schon" }, istGeplant(z.titel[id]) ? "✓ auf der Merkliste" : "✓ in der Bibliothek");
    else {
      const s = h("select", { "aria-label": x.titel + " hinzufügen als", onchange: beschrifte },
        [["", "Nicht hinzufügen"], ...(x.offen ? [] : [["gesehen", "Angeschaut"]]), ["geplant", "Noch anschauen"]].map(([w, n]) => h("option", { value: w, selected: w === (id === von ? (x.offen ? "geplant" : "gesehen") : "") }, n)));
      wahlen.set(id, s); rechts = s;
    }
    return h("li", { class: "teil" }, bildVon(x), h("div", { class: "teil-text" }, h("strong", null, x.titel), h("span", null, teilText(x)), rechts));
  });
  const alle = (wert, name) => h("button", { type: "button", class: "chip", onclick: () => { for (const s of wahlen.values()) if ([...s.options].some((o) => o.value === wert)) s.value = wert; beschrifte(); } }, name);
  speichern.addEventListener("click", async () => {
    fehler.textContent = "";
    if (!zaehle() && !bundle.teile.some((x) => Object.hasOwn(z.titel, teilId(x)))) { fehler.textContent = "Wähle mindestens einen Teil aus."; return; }
    merkeBundle(ctx.bib, bundle, Object.fromEntries([...wahlen].map(([id, s]) => [id, s.value])));
    try { await ctx.speichern(); } catch (_) { return; }
    ctx.reihe = null; ctx.vorschau = null;
    ctx.gehe("#/ordner/" + encodeURIComponent(bundle.id));
  });
  beschrifte();
  root.append(h("a", { href: "#/neu", class: "zurueck" }, "← Zurück zur Suche"), h("h2", null, bundle.name),
    h("p", { class: "hinweis" }, "Wähle, was in den Ordner soll. Den Rest merkt sich MyMedialog, du kannst ihn später dazunehmen."),
    wahlen.size ? h("div", { class: "chips" }, alle("gesehen", "Alle: angeschaut"), alle("geplant", "Alle: noch anschauen"), alle("", "Nichts")) : "",
    h("ul", { class: "teile" }, zeilen), fehler, speichern);
}

export function zeigeOrdner(root, ctx, gid) {
  const z = ctx.bib.zustand;
  const g = (z.gruppen || {})[gid];
  if (!g) { ctx.gehe("#/"); return; }
  const meldung = h("p", { class: "hinweis", "aria-live": "polite" });
  const drin = g.teile.map((x) => z.titel[teilId(x)]).filter(Boolean);
  const w = ordnerWertung(drin);
  const bewertet = drin.filter((t) => gesamtWertung(t) !== null).length;
  const speichereUndZeige = async () => { try { await ctx.speichern(); } catch (_) {} ctx.neu(); };
  const zeilen = g.teile.map((x) => {
    const id = teilId(x);
    const t = Object.hasOwn(z.titel, id) ? z.titel[id] : null;
    const dazu = (geplant, name) => h("button", { type: "button", class: "chip klein", onclick: () => { const n = newTitel(x); setzeGeplant(n, geplant); n.gruppe = gid; ctx.bib.titelHinzufuegen(n); speichereUndZeige(); } }, name);
    const wert = t && gesamtWertung(t);
    return h("li", { class: "teil" + (t ? "" : " fehlt") }, bildVon(t || x), h("div", { class: "teil-text" },
      t ? h("a", { href: "#/titel/" + encodeURIComponent(t.id) }, h("strong", null, t.titel)) : h("strong", null, x.titel),
      h("span", null, teilText(x)),
      t ? h("span", { class: wert !== null ? "wertung" : "unbewertet" }, wert !== null ? "★ " + formatWertung(wert) : istGeplant(t) ? "Noch anschauen" : "noch nicht bewertet")
        : h("span", { class: "chips" }, x.offen ? "" : dazu(false, "+ Angeschaut"), dazu(true, "+ Noch anschauen"))));
  });
  const suche = h("button", { type: "button", class: "sekundaer", onclick: async () => {
    meldung.textContent = "Suche läuft …"; suche.disabled = true;
    try {
      const x = g.teile.find((y) => y.art !== "buch") || g.teile[0];
      const b = await ladeBundle(x, { tmdbKey: ctx.tmdbKey });
      const bekannt = new Set(g.teile.map(teilId));
      const neu = b ? b.teile.filter((y) => !bekannt.has(teilId(y))) : [];
      if (!neu.length) { meldung.textContent = "Nichts Neues. Der Ordner kennt alle Teile."; suche.disabled = false; return; }
      g.teile = g.teile.concat(neu);
      await speichereUndZeige();
    } catch (e) { meldung.textContent = "Nachsehen nicht möglich: " + e.message; suche.disabled = false; }
  } }, "Nach neuen Teilen suchen");
  root.append(h("a", { href: "#/", class: "zurueck" }, "← Bibliothek"), h("h2", null, g.name),
    h("p", { class: "gesamt" }, w !== null ? "★ " + formatWertung(w) + " (Durchschnitt aus " + bewertet + (bewertet === 1 ? " bewerteten Teil)" : " bewerteten Teilen)") : "noch nicht bewertet"),
    h("p", { class: "hinweis" }, drin.length + " von " + g.teile.length + " Teilen in deiner Bibliothek. ", info("Jeden Teil bewertest du einzeln. Die Wertung des Ordners ist der Durchschnitt der bewerteten Teile.")),
    h("ul", { class: "teile" }, zeilen), meldung,
    h("div", { class: "zeile" }, suche),
    h("p", null, h("button", { type: "button", class: "link gefahr", onclick: async () => { if (!confirm("Ordner „" + g.name + "“ auflösen? Deine Titel und Bewertungen bleiben erhalten.")) return; loeseOrdner(z, gid); try { await ctx.speichern(); } catch (_) {} ctx.gehe("#/"); } }, "Ordner auflösen")));
}
