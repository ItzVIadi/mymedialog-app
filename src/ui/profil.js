import { h, info } from "./dom.js";
import { artName } from "../arten.js";
import { istGeplant, setzeGeplant, newSichtung, setPunkt, durchschnitt, gesamtWertung, kategorienSpanne, spanneText } from "../model.js";
import { sortiert, nutzen, grundstock, gehoertZu } from "../categories.js";
import { formatWertung } from "../sortierung.js";
import { bildWahl } from "./bildwahl.js";
import { entwurfAnbinden } from "./entwurf-ui.js";
import { diktatMoeglich, startDiktat, textEinfuegen } from "./sprache.js";
import { findeEntwurf } from "../entwurf.js";
import { staffelBlock } from "./staffeln.js";
import { vergleiche } from "../abgleich.js";
import { normalisiereGenres, alleGenres, eigenesGenreHinzufuegen, eigenesGenreEntfernen } from "../genres.js";

const kategorieName = (bib, id) => { const c = bib.zustand.kategorien.find((k) => k.id === id); return c ? c.name : id; };

function namenVorschlaege(bib) {
  const alle = new Set(bib.zustand.name ? [bib.zustand.name] : []);
  for (const x of Object.values(bib.zustand.titel)) for (const s of x.sichtungen) if (s.name) alle.add(s.name);
  return [...alle];
}

function sprachVorschlaege(bib, t) {
  const alle = new Set(t.sprachen.concat(["Deutsch", "Englisch"]));
  for (const x of Object.values(bib.zustand.titel)) for (const s of x.sichtungen) { if (s.ton) alle.add(s.ton); if (s.untertitel) alle.add(s.untertitel); }
  return [...alle];
}

function sichtungsFormular(ctx, t, alt, fertig) {
  const { bib } = ctx;
  const punkte = Object.assign({}, alt ? alt.punkte : {});
  const fehler = h("p", { class: "hinweis fehler", role: "alert" });
  const listeId = "sprachen-" + Math.random().toString(36).slice(2, 8);
  const name = h("input", { type: "text", list: "namen-" + t.id.length, maxlength: 40, value: alt ? (alt.name || "") : "", "aria-label": "Name der Sichtung", placeholder: "z. B. Ich oder Anna" });
  const ton = h("input", { type: "text", list: listeId, maxlength: 40, value: alt ? alt.ton : (t.sprachen[0] || bib.zustand.einstellungen.standardTon || ""), "aria-label": "Ton-Sprache", placeholder: "z. B. Deutsch" });
  const untertitel = h("input", { type: "text", list: listeId, maxlength: 40, value: alt ? alt.untertitel : "", "aria-label": "Untertitel", placeholder: "keine" });
  const datum = h("input", { type: "date", value: alt ? alt.datum : new Date().toISOString().slice(0, 10), "aria-label": "Gesehen am" });
  const notiz = h("textarea", { rows: 4, maxlength: 5000, "aria-label": "Notiz", placeholder: "Deine Notiz…" }, alt ? alt.notiz : "");
  const aktive = sortiert(bib.zustand.kategorien).filter((c) => gehoertZu(c, t.art)).map((c) => c.id);
  const kern = grundstock(t.art).filter((id) => aktive.includes(id));
  const ids = kern.concat(aktive.filter((id) => !kern.includes(id)));
  for (const id of Object.keys(punkte)) if (!ids.includes(id)) ids.push(id);
  let aktualisiere = () => {};

  const ui = {};
  const reihen = ids.map((id) => {
    const aktiv = (bib.zustand.kategorien.find((c) => c.id === id) || {}).aktiv !== false;
    const wert = h("output", { class: "punktwert" }, id in punkte ? String(punkte[id]) : "–");
    const regler = h("input", { type: "range", min: 0, max: 10, step: 1, value: id in punkte ? punkte[id] : 5, class: id in punkte ? "" : "ungesetzt", "aria-label": kategorieName(bib, id) });
    const setze = () => { punkte[id] = Number(regler.value); regler.classList.remove("ungesetzt"); wert.textContent = regler.value; aktualisiere(); };
    regler.addEventListener("input", setze);
    regler.addEventListener("change", setze);
    const loesche = h("button", { type: "button", class: "link", "aria-label": "Bewertung zurücksetzen: " + kategorieName(bib, id), onclick: () => { delete punkte[id]; regler.value = 5; regler.classList.add("ungesetzt"); wert.textContent = "–"; aktualisiere(); } }, "×");
    ui[id] = { regler, wert };
    return h("div", { class: "punktzeile" }, h("span", { class: "kat" }, kategorieName(bib, id) + (aktiv ? "" : " (ausgeblendet)")), regler, wert, loesche);
  });

  async function speichern(e) {
    e.preventDefault();
    fehler.textContent = "";
    try {
      const s = alt || newSichtung({});
      s.name = name.value.trim(); s.ton = ton.value.trim(); s.untertitel = untertitel.value.trim(); s.datum = datum.value || s.datum; s.notiz = notiz.value;
      const vorher = Object.assign({}, alt ? alt.punkte : {});
      s.punkte = {};
      for (const [id, w] of Object.entries(punkte)) {
        setPunkt(s, id, w);
        if (!(id in vorher)) bib.zustand.kategorien = nutzen(bib.zustand.kategorien, id);
      }
      if (!alt) bib.sichtungHinzufuegen(t.id, s);
      await ctx.speichern();
      await entwurf.fertig();
      fertig();
    } catch (err) { fehler.textContent = err.message; }
  }
  const rest = reihen.slice(kern.length);
  const weitere = h("details", { class: "weitere-kategorien", open: rest.some((_, i) => ids[kern.length + i] in punkte) }, h("summary", null, "Weitere Kategorien (" + rest.length + ")"), h("div", { class: "punkte" }, rest));
  const zaehler = h("p", { class: "zaehler", "aria-live": "polite" });
  aktualisiere = () => {
    const n = Object.keys(punkte).length;
    const k = kern.filter((id) => id in punkte).length;
    zaehler.textContent = n ? "Mittelwert aus " + n + (n === 1 ? " Kategorie" : " Kategorien") + (kern.length ? " (Grundkategorien: " + k + " von " + kern.length + ")" : "") : "Noch nichts bewertet.";
  };
  aktualisiere();
  let diktat = null;
  const mikro = h("button", { type: "button", class: "sekundaer mikro", "aria-pressed": "false", onclick: () => {
    if (diktat) { diktat.stopp(); return; }
    fehler.textContent = "";
    mikro.setAttribute("aria-pressed", "true"); mikro.textContent = "■ Aufnahme beenden";
    diktat = startDiktat({ onText: (x) => textEinfuegen(notiz, x), onFehler: (m) => { fehler.textContent = m; },
      onEnde: () => { diktat = null; mikro.setAttribute("aria-pressed", "false"); mikro.textContent = "🎤 Notiz diktieren"; } });
  } }, "🎤 Notiz diktieren");
  ctx.beimSchliessen.add(() => { if (diktat) diktat.stopp(); });
  if (!diktatMoeglich()) { mikro.disabled = true; mikro.title = "Dieser Browser kann keine Spracheingabe (Chrome/Edge nutzen)."; }
  const banner = h("p", { class: "hinweis", "aria-live": "polite" });
  let entwurf = { fertig: async () => {} };
  const formular = h("form", { class: "formular sichtung-form", onsubmit: speichern },
    h("h3", null, alt ? "Sichtung bearbeiten" : "Neue Sichtung"), banner,
    h("datalist", { id: listeId }, sprachVorschlaege(bib, t).map((s) => h("option", { value: s }))),
    h("datalist", { id: "namen-" + t.id.length }, namenVorschlaege(bib).map((n) => h("option", { value: n }))),
    h("label", null, "Name der Sichtung ", info("Wer hat bewertet oder in welcher Runde? Zum Beispiel „Ich“ und „Anna“, wenn ihr denselben Titel getrennt bewertet. Der Name steht dann über der Sichtung."), name),
    h("label", null, "Ton-Sprache", ton), h("label", null, "Untertitel", untertitel), h("label", null, "Gesehen am", datum),
    h("h4", null, "Grundkategorien"), h("div", { class: "punkte" }, reihen.slice(0, kern.length)),
    weitere, h("p", { class: "hinweis" }, "Regler bewegen = bewerten. „×“ lässt die Kategorie unbewertet und zählt sie nicht mit."), zaehler,
    h("label", null, "Notiz", notiz), mikro, fehler,
    h("div", { class: "zeile" }, h("button", { class: "haupt", type: "submit" }, "Speichern"), h("button", { type: "button", class: "sekundaer", onclick: async () => { await entwurf.fertig(); fertig(); } }, "Abbrechen")));
  const zeigePunkt = (id, v) => { const u = ui[id]; if (!u) return; if (v === undefined) { u.regler.value = 5; u.regler.classList.add("ungesetzt"); u.wert.textContent = "–"; } else { u.regler.value = v; u.regler.classList.remove("ungesetzt"); u.wert.textContent = String(v); } aktualisiere(); };
  entwurf = entwurfAnbinden({ ctx, key: "sichtung:" + t.id + ":" + (alt ? alt.id : "neu"), form: formular, banner,
    hole: () => ({ name: name.value, ton: ton.value, untertitel: untertitel.value, datum: datum.value, notiz: notiz.value, punkte: Object.assign({}, punkte) }),
    setze: (w) => { name.value = w.name || ""; ton.value = w.ton || ""; untertitel.value = w.untertitel || ""; if (w.datum) datum.value = w.datum; notiz.value = w.notiz || ""; for (const id of Object.keys(punkte)) delete punkte[id]; for (const id of ids) zeigePunkt(id, undefined); for (const [id, v] of Object.entries(w.punkte || {})) { punkte[id] = v; zeigePunkt(id, v); } },
    leer: () => { name.value = alt ? (alt.name || "") : ""; ton.value = alt ? alt.ton : (t.sprachen[0] || bib.zustand.einstellungen.standardTon || ""); untertitel.value = alt ? alt.untertitel : ""; notiz.value = alt ? alt.notiz : ""; for (const id of Object.keys(punkte)) delete punkte[id]; for (const id of ids) zeigePunkt(id, undefined); if (alt) for (const [id, v] of Object.entries(alt.punkte)) { punkte[id] = v; zeigePunkt(id, v); } } });
  return formular;
}

export function zeigeProfil(root, ctx, id, vorhanden, aktion) {
  const { bib } = ctx;
  const t = Object.hasOwn(bib.zustand.titel, id) ? bib.zustand.titel[id] : undefined;
  if (!t) { root.append(h("p", { class: "leer" }, "Titel nicht gefunden."), h("a", { class: "knopf-link", href: "#/" }, "Zur Bibliothek")); return; }
  const platz = h("div", { class: "sichtung-platz" });
  // Bearbeitungszustand bleibt beim Neuzeichnen erhalten (gilt nur fuer diesen Titel)
  const st = ctx.bearbeiten && ctx.bearbeiten.titel === id ? ctx.bearbeiten : (ctx.bearbeiten = { titel: id, was: null });
  // Aus dem Schnellmenue der Bibliothek: Aktion einmal ausfuehren und aus der Adresse entfernen (sonst kaeme sie bei jedem Neuzeichnen wieder)
  if (aktion === "sichtung") st.was = "neu";
  if (aktion === "bild") st.bildOffen = true;
  if (aktion) history.replaceState(null, "", "#/titel/" + encodeURIComponent(id));

  async function bildAendern(neu) { t.bild = neu; await ctx.speichern(); }
  const gesamt = gesamtWertung(t);
  const kopf = h("div", { class: "profil-kopf" },
    t.bild ? h("img", { src: t.bild, alt: "" }) : h("div", { class: "ohnebild" }, t.titel.slice(0, 1)),
    h("div", null, h("h2", null, t.titel), h("p", null, [artName(bib.zustand.arten, t.art), t.jahr, t.sprachen.join(", ")].filter(Boolean).join(" · ")),
      t.titelAlt.length ? h("p", { class: "alt" }, t.titelAlt.join(" · ")) : null,
      h("p", { class: "gesamt" }, gesamt !== null ? "★ " + formatWertung(gesamt) + " (Mittelwert aller Sichtungen, " + spanneText(kategorienSpanne(t)) + ")" : "noch nicht bewertet")));

  const geplantBox = istGeplant(t)
    ? h("div", { class: "geplant-box" }, h("strong", null, "Noch anschauen"), " ", info("Dieser Titel steht auf deiner Merkliste und zählt noch nicht in deine Bewertungen."),
        h("div", { class: "zeile" }, h("button", { class: "haupt", onclick: async () => { setzeGeplant(t, false); await ctx.speichern(); st.was = "neu"; ctx.neu(); } }, "Angeschaut – jetzt bewerten")))
    : h("p", null, h("button", { class: "link", onclick: async () => { setzeGeplant(t, true); await ctx.speichern(); ctx.neu(); } }, "Zurück zu „Noch anschauen“"), " ", info("Schiebt den Titel zurück auf deine Merkliste. Bereits gespeicherte Sichtungen bleiben erhalten und zählen wieder, sobald du ihn als angeschaut markierst."));

  // Vergleich mit gespeicherten fremden Profilen, die diesen Titel auch haben
  const fmt = (x) => (x === null ? "–" : formatWertung(x));
  const vergleichBloecke = (() => { try { return vergleiche(bib, t); } catch (_) { return []; } })().map((v) => {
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
  });

  function zeichneSichtungen() {
    const liste = h("div", { class: "sichtungen" });
    for (const s of t.sichtungen) {
      if (st.was === s.id) { liste.append(sichtungsFormular(ctx, t, s, () => { st.was = null; ctx.neu(); })); continue; }
      const d = durchschnitt(s);
      liste.append(h("article", { class: "sichtung" },
        h("header", null, h("strong", null, [s.name || null, s.ton || "Sprache offen", s.untertitel ? "Untertitel: " + s.untertitel : null].filter(Boolean).join(" · ")), h("span", { class: "wertung", title: "Mittelwert aus " + Object.keys(s.punkte).length + " Kategorien" + ((s.staffeln || []).length ? " und " + s.staffeln.length + (s.staffeln.length === 1 ? " Staffel" : " Staffeln") : "") }, d !== null ? "★ " + formatWertung(d) + (Object.keys(s.punkte).length ? " (" + Object.keys(s.punkte).length + ")" : "") : "unbewertet"), h("span", { class: "alt" }, s.datum)),
        Object.keys(s.punkte).length ? h("ul", { class: "punkte-liste" }, Object.entries(s.punkte).map(([k, w]) => h("li", null, kategorieName(bib, k) + ": " + w + "/10"))) : null,
        s.notiz ? h("p", { class: "notiz" }, s.notiz) : null,
        t.art === "serie" || t.art === "anime" ? staffelBlock(ctx, t, s) : null,
        h("div", { class: "zeile" },
          h("button", { class: "sekundaer", onclick: () => { st.was = s.id; ctx.neu(); } }, "Bearbeiten"),
          h("button", { class: "link", onclick: async () => { if (confirm("Diese Sichtung löschen?")) { t.sichtungen = t.sichtungen.filter((x) => x !== s); await ctx.speichern(); ctx.neu(); } } }, "Löschen"))));
    }
    return liste;
  }

  platz.append(st.was === "neu" ? sichtungsFormular(ctx, t, null, () => { st.was = null; ctx.neu(); }) : h("button", { class: "haupt", onclick: () => { st.was = "neu"; ctx.neu(); } }, "+ Neue Sichtung"));
  const genreFehler = h("p", { class: "hinweis fehler", role: "alert" });
  const genreFeld = h("input", { type: "text", maxlength: 30, list: "genre-vorschlaege", placeholder: "Eigenes Genre, z. B. Weihnachten", "aria-label": "Eigenes Genre hinzufügen" });
  const genreAendern = async (fn) => { genreFehler.textContent = ""; try { t.eigeneGenres = fn(t).eigeneGenres; await ctx.speichern(); ctx.neu(); } catch (e) { genreFehler.textContent = e.message; } };
  const quellGenres = normalisiereGenres(t.genres);
  const schon = new Set(normalisiereGenres(t.genres).concat(t.eigeneGenres || []).map((g) => g.toLowerCase()));
  const vorschlaege = alleGenres(Object.values(bib.zustand.titel)).filter((g) => !schon.has(g.name.toLowerCase())).slice(0, 4);
  const genreBlock = h("section", { class: "genres-block" }, h("h3", null, "Genres"),
    h("div", { class: "chips" },
      quellGenres.map((g) => h("span", { class: "chip statisch" }, g)),
      (t.eigeneGenres || []).map((g) => h("span", { class: "chip statisch eigen" }, g, h("button", { class: "x", "aria-label": g + " entfernen", onclick: () => genreAendern((x) => eigenesGenreEntfernen(x, g)) }, "×"))),
      !quellGenres.length && !(t.eigeneGenres || []).length ? h("span", { class: "hinweis" }, "Noch keine Genres.") : null),
    h("datalist", { id: "genre-vorschlaege" }, alleGenres(Object.values(bib.zustand.titel)).map((g) => h("option", { value: g.name }))),
    h("div", { class: "chips genre-vorschlag" }, h("span", { class: "hinweis" }, "Genre hinzufügen:"),
      vorschlaege.map((g) => h("button", { type: "button", class: "chip", title: "Zu diesem Titel hinzufügen", onclick: () => genreAendern((x) => eigenesGenreHinzufuegen(x, g.name)) }, "+ " + g.name)),
      h("button", { type: "button", class: "plus", "aria-label": "Eigenes Genre eingeben", "aria-expanded": String(!!st.genreOffen), title: "Eigenes Genre eingeben", onclick: () => { st.genreOffen = !st.genreOffen; ctx.neu(); } }, "+")),
    st.genreOffen ? h("div", { class: "plus-form" }, genreFeld, h("button", { class: "sekundaer", onclick: () => genreAendern((x) => eigenesGenreHinzufuegen(x, genreFeld.value)) }, "Hinzufügen")) : null, genreFehler);
  if (st.genreOffen) setTimeout(() => genreFeld.focus(), 0);
  genreFeld.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); genreAendern((x) => eigenesGenreHinzufuegen(x, genreFeld.value)); } });
  const bildDetails = h("details", { open: !!st.bildOffen, ontoggle: (e) => { st.bildOffen = e.target.open; } }, h("summary", null, "Bild ändern"), bildWahl({ start: t.bild, beiAenderung: (b) => { if (b !== t.bild) bildAendern(b).then(() => ctx.neu()); } }));
  // Zustand der Bearbeitung ueber Neuzeichnen hinweg merken
  if (!st.was) findeEntwurf(ctx.adapter, "sichtung:" + t.id + ":").then((e) => { if (!e || st.was) return; const sid = e.key.split(":").pop(); if (sid === "neu" || t.sichtungen.some((s) => s.id === sid)) { st.was = sid; ctx.neu(); } }).catch(() => {});
  root.append(...[
    h("a", { href: "#/", class: "zurueck" }, "← Bibliothek"),
    vorhanden ? h("p", { class: "hinweis" }, "Dieser Titel ist schon in deiner Bibliothek.") : null,
    kopf, geplantBox, ...vergleichBloecke, genreBlock, h("h3", null, "Sichtungen"),
    t.sichtungen.length || st.was ? null : h("p", { class: "leer" }, "Noch keine Sichtung. Bewerte, was du gesehen hast."),
    zeichneSichtungen(), platz, bildDetails,
    h("p", null, h("button", { class: "link gefahr", onclick: async () => { if (confirm("„" + t.titel + "“ mit allen Sichtungen löschen?")) { bib.titelEntfernen(t.id); await ctx.speichern(); ctx.gehe("#/"); } } }, "Titel löschen")),
  ].filter(Boolean));
}
