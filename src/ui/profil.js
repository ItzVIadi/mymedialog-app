import { statusBox, statusWahl } from "./fortschritt.js";
import { h, info, klickZaehlt, beiEnter } from "./dom.js";
import { artName } from "../arten.js";
import { GESAMT, hatGesamt, woraus, newSichtung, setPunkt, durchschnitt, gesamtWertung, aendereTitel, datumText, heuteLokal } from "../model.js";
import { sortiert, nutzen, grundstock, gehoertZu } from "../categories.js";
import { formatWertung } from "../sortierung.js";
import { bildWahl } from "./bildwahl.js";
import { entwurfAnbinden, VERWERFEN } from "./entwurf-ui.js";
import { diktatMoeglich, startDiktat, textEinfuegen } from "./sprache.js";
import { findeEntwurf } from "../entwurf.js";
import { staffelBlock, oeffneBlock } from "./staffeln.js";
import { folgenArt, gleicheTeilAn } from "../gruppen.js";
import { reiheHinweis, ordnerWahl } from "./reihe.js";
import { loescheTitel, loescheSichtung } from "../rueckgaengig.js";
import { zeigeRueckgaengig } from "./rueckgaengig.js";
import { titelBild } from "./titelbild.js";
import { symbol } from "./symbole.js";
import { genreWahl } from "./genrewahl.js";
import { normalisiereGenres, genresVon, alleGenres, eigenesGenreHinzufuegen, eigenesGenreEntfernen } from "../genres.js";

const kategorieName = (bib, id) => { if (id === GESAMT) return "Gesamtnote"; const c = bib.zustand.kategorien.find((k) => k.id === id); return c ? c.name : id; };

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
  const name = h("input", { type: "text", maxlength: 40, value: alt ? (alt.name || "") : "", "aria-label": "Bewertung", placeholder: "z. B. Ich oder Anna" });
  // Vorschlaege als eigene Knoepfe statt <datalist>: das Browser-Auswahlfenster hielt das Feld "fest" und holte den Fokus zurueck.
  const vorschlaege = (feld, liste) => {
    const ein = [...new Set(liste)].filter(Boolean).slice(0, 8);
    return ein.length ? h("div", { class: "chips vorschlaege" }, ein.map((v) => h("button", { type: "button", class: "chip klein", onclick: () => { feld.value = v; feld.dispatchEvent(new Event("input", { bubbles: true })); } }, v))) : null;
  };
  const ton = h("input", { type: "text", maxlength: 40, value: alt ? alt.ton : (t.sprachen[0] || bib.zustand.einstellungen.standardTon || ""), "aria-label": "Ton-Sprache", placeholder: "z. B. Deutsch" });
  const untertitel = h("input", { type: "text", maxlength: 40, value: alt ? alt.untertitel : "", "aria-label": "Untertitel", placeholder: "keine" });
  const datum = h("input", { type: "date", value: alt ? alt.datum : heuteLokal(), "aria-label": "Gesehen am" });
  const notiz = h("textarea", { rows: 4, maxlength: 5000, "aria-label": "Notiz", placeholder: "Deine Notiz…" }, alt ? alt.notiz : "");
  const aktive = sortiert(bib.zustand.kategorien).filter((c) => gehoertZu(c, t.art)).map((c) => c.id);
  const kern = grundstock(t.art).filter((id) => aktive.includes(id));
  const ids = kern.concat(aktive.filter((id) => !kern.includes(id)));
  for (const id of Object.keys(punkte)) if (id !== GESAMT && !ids.includes(id)) ids.push(id);
  let aktualisiere = () => {};
  // Staffeln und Folgen werden im Formular mitbearbeitet (Kopie: "Abbrechen" verwirft sie, "Speichern" uebernimmt sie).
  const serie = t.art === "serie" || t.art === "anime";
  const altStaffeln = () => structuredClone((alt && alt.staffeln) || []);
  const arbeit = { id: "form:" + t.id + ":" + (alt ? alt.id : "neu"), staffeln: altStaffeln() };
  const staffelPlatz = h("div", { class: "form-staffeln" });
  let geaendert = () => {};
  const zeichneStaffeln = () => { if (serie) staffelPlatz.replaceChildren(...[staffelBlock(ctx, t, arbeit, { neuZeichnen: () => { zeichneStaffeln(); geaendert(); } })].filter(Boolean)); };
  if (arbeit.staffeln.length) oeffneBlock(arbeit.id); // sonst zugeklappt, das haelt das Formular kurz
  zeichneStaffeln();

  const ui = {};
  const punktReihe = (id) => {
    const aktiv = (bib.zustand.kategorien.find((c) => c.id === id) || {}).aktiv !== false;
    const katName = (i) => kategorieName(bib, i);
    const wert = h("output", { class: "punktwert" }, id in punkte ? String(punkte[id]) : "–");
    const regler = h("input", { type: "range", min: 0, max: 10, step: 1, value: id in punkte ? punkte[id] : 5, class: id in punkte ? "" : "ungesetzt", "aria-label": katName(id) });
    const setze = () => { punkte[id] = Number(regler.value); regler.classList.remove("ungesetzt"); wert.textContent = regler.value; aktualisiere(); };
    regler.addEventListener("input", setze);
    regler.addEventListener("change", setze);
    klickZaehlt(regler);
    const loesche = h("button", { type: "button", class: "link", "aria-label": "Bewertung zurücksetzen: " + katName(id), onclick: () => { delete punkte[id]; regler.value = 5; regler.classList.add("ungesetzt"); wert.textContent = "–"; aktualisiere(); geaendert(); } }, "×");
    ui[id] = { regler, wert };
    return h("div", { class: "punktzeile" }, h("span", { class: "kat" }, katName(id) + (aktiv ? "" : " (ausgeblendet)")), regler, wert, loesche);
  };
  const reihen = ids.map(punktReihe), gesamtReihe = punktReihe(GESAMT);

  async function speichern(e) {
    e.preventDefault();
    fehler.textContent = "";
    try {
      // Hat ein anderes Fenster den Titel oder diese Bewertung inzwischen geloescht: zurueckholen, sonst waere das Geschriebene still verloren.
      const liste = bib.zustand.titel;
      if (!Object.hasOwn(liste, t.id)) liste[t.id] = t;
      const da = liste[t.id];
      const s = alt ? da.sichtungen.find((x) => x.id === alt.id) || alt : newSichtung({});
      if (alt && !da.sichtungen.includes(s)) da.sichtungen.push(s);
      s.name = name.value.trim(); s.ton = ton.value.trim(); s.untertitel = untertitel.value.trim(); s.datum = datum.value || s.datum; s.notiz = notiz.value;
      if (serie) s.staffeln = arbeit.staffeln || [];
      const vorher = Object.assign({}, alt ? alt.punkte : {});
      s.punkte = {};
      for (const [id, w] of Object.entries(punkte)) {
        setPunkt(s, id, w);
        if (!(id in vorher)) bib.zustand.kategorien = nutzen(bib.zustand.kategorien, id);
      }
      if (!alt) bib.sichtungHinzufuegen(t.id, s);
      await ctx.speichern();
      await entwurf.fertig();
      fertig(alt ? alt.id : s.id);
    } catch (err) { fehler.textContent = err.message; }
  }
  const rest = reihen.slice(kern.length);
  const weitere = rest.length ? h("details", { class: "weitere-kategorien", open: ids.slice(kern.length).some((id) => id in punkte) }, h("summary", null, "Weitere Kategorien (" + rest.length + ")"), h("div", { class: "punkte" }, rest)) : null;
  const zaehler = h("p", { class: "zaehler", "aria-live": "polite" });
  aktualisiere = () => {
    const n = Object.keys(punkte).filter((id) => id !== GESAMT).length;
    zaehler.textContent = GESAMT in punkte ? "Es gilt deine Gesamtnote: " + punkte[GESAMT] + "." : n ? "Ohne Gesamtnote gilt der Mittelwert (" + n + (n === 1 ? " Kategorie)." : " Kategorien).") : "Noch nichts bewertet.";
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
  const banner = h("p", { class: "hinweis", "aria-live": "polite" }), detailText = h("span", { class: "detail-text" });
  let entwurf = { fertig: async () => {} };
  const formular = h("form", { class: "formular sichtung-form", onsubmit: speichern },
    h("h3", null, alt ? "Bewertung bearbeiten" : "Neue Bewertung"), banner,
    h("div", { class: "punkte gesamtnote" }, gesamtReihe), zaehler,
    h("h4", null, "Einzeln bewerten (freiwillig) ", info("Regler bewegen = bewerten. „×“ lässt die Kategorie unbewertet und zählt sie nicht mit. Ohne Gesamtnote rechnet MyMedialog den Mittelwert aus deinen Kategorien.")), h("div", { class: "punkte" }, reihen.slice(0, kern.length)), weitere,
    h("label", null, "Notiz", notiz), mikro,
    serie ? staffelPlatz : null,
    h("details", { class: "form-details" }, h("summary", null, "Datum, Sprache und Name", detailText),
    h("label", null, "Gesehen am", datum), h("label", null, h("span", { class: "labelkopf" }, "Name der Bewertung ", info("Ein Name für diese Bewertung, zum Beispiel „Ich“ oder „Anna“. Nur nötig, wenn ihr denselben Titel getrennt bewertet: Der Name steht dann über der Bewertung. Leer lassen ist völlig in Ordnung.")), name), vorschlaege(name, namenVorschlaege(bib)),
    h("label", null, "Ton-Sprache", ton), vorschlaege(ton, sprachVorschlaege(bib, t)), h("label", null, "Untertitel", untertitel), vorschlaege(untertitel, sprachVorschlaege(bib, t)),), fehler,
    h("div", { class: "zeile form-knoepfe" }, h("button", { class: "haupt", type: "submit" }, "Speichern"), h("button", { type: "button", class: "sekundaer", onclick: async () => { if (inhalt() !== anfang && !confirm(VERWERFEN)) return; await entwurf.fertig(); fertig(); } }, "Abbrechen")));
  // Zugeklappt zeigt die Zeile, was darin steht (Datum, Ton, Untertitel, Name)
  const zeigeDetails = () => { detailText.textContent = [datumText(datum.value), ton.value.trim(), untertitel.value.trim() && "UT " + untertitel.value.trim(), name.value.trim()].filter(Boolean).join(" · "); };
  zeigeDetails(); formular.addEventListener("input", zeigeDetails); formular.addEventListener("change", zeigeDetails);
  const zeigePunkt = (id, v) => { const u = ui[id]; if (!u) return; if (v === undefined) { u.regler.value = 5; u.regler.classList.add("ungesetzt"); u.wert.textContent = "–"; } else { u.regler.value = v; u.regler.classList.remove("ungesetzt"); u.wert.textContent = String(v); } aktualisiere(); };
  geaendert = () => formular.dispatchEvent(new Event("change"));
  // Enter in den Nummernfeldern soll nicht das ganze Formular abschicken.
  formular.addEventListener("keydown", (e) => { if (e.key === "Enter" && e.target.closest(".form-staffeln") && e.target.tagName === "INPUT") e.preventDefault(); });
  const hole = () => ({ name: name.value, ton: ton.value, untertitel: untertitel.value, datum: datum.value, notiz: notiz.value, punkte: Object.assign({}, punkte), staffeln: structuredClone(arbeit.staffeln || []) });
  // Nur nachfragen, wenn wirklich etwas anders ist (die Reihenfolge der Noten zaehlt nicht).
  const inhalt = () => { const w = hole(); return JSON.stringify({ ...w, punkte: Object.entries(w.punkte).sort(([a], [b]) => (a < b ? -1 : 1)) }); }, anfang = inhalt();
  entwurf = entwurfAnbinden({ ctx, key: "sichtung:" + t.id + ":" + (alt ? alt.id : "neu"), form: formular, banner,
    hole,
    setze: (w) => { if (w.staffeln) { arbeit.staffeln = structuredClone(w.staffeln); if (arbeit.staffeln.length) oeffneBlock(arbeit.id); zeichneStaffeln(); } name.value = w.name || ""; ton.value = w.ton || ""; untertitel.value = w.untertitel || ""; if (w.datum) datum.value = w.datum; notiz.value = w.notiz || ""; for (const id of Object.keys(punkte)) delete punkte[id]; for (const id of Object.keys(ui)) zeigePunkt(id, undefined); for (const [id, v] of Object.entries(w.punkte || {})) { if (!ui[id]) continue; punkte[id] = v; zeigePunkt(id, v); } if (weitere && ids.slice(kern.length).some((id) => id in punkte)) weitere.open = true; zeigeDetails(); },
    leer: () => { arbeit.staffeln = altStaffeln(); zeichneStaffeln(); name.value = alt ? (alt.name || "") : ""; ton.value = alt ? alt.ton : (t.sprachen[0] || bib.zustand.einstellungen.standardTon || ""); untertitel.value = alt ? alt.untertitel : ""; notiz.value = alt ? alt.notiz : ""; for (const id of Object.keys(punkte)) delete punkte[id]; for (const id of Object.keys(ui)) zeigePunkt(id, undefined); if (alt) for (const [id, v] of Object.entries(alt.punkte)) { punkte[id] = v; zeigePunkt(id, v); } zeigeDetails(); } });
  return formular;
}

export function zeigeProfil(root, ctx, id, vorhanden, aktion) {
  const { bib } = ctx;
  const t = Object.hasOwn(bib.zustand.titel, id) ? bib.zustand.titel[id] : undefined;
  if (!t && history.length > 1) { history.back(); return; }
  if (!t) { root.append(h("p", { class: "leer" }, "Titel nicht gefunden."), h("a", { class: "knopf-link", href: "#/" }, "Zur Bibliothek")); return; }
  const platz = h("div", { class: "sichtung-platz" });
  // Bearbeitungszustand bleibt beim Neuzeichnen erhalten (gilt nur fuer diesen Titel)
  const st = ctx.bearbeiten && ctx.bearbeiten.titel === id ? ctx.bearbeiten : (ctx.bearbeiten = { titel: id, was: null });
  // Aus dem Schnellmenue der Bibliothek: Aktion einmal ausfuehren und aus der Adresse entfernen (sonst kaeme sie bei jedem Neuzeichnen wieder)
  if (aktion === "sichtung") { st.was = "neu"; st.zumFormular = true; }
  if (aktion === "bild") { st.bildOffen = true; setTimeout(() => { const b = root.querySelector(".bild-aendern"); if (b) b.scrollIntoView({ block: "start" }); }, 0); }
  if (aktion) history.replaceState(null, "", "#/titel/" + encodeURIComponent(id));

  async function bildAendern(neu) { t.bild = neu; await ctx.speichern(); }
  const gesamt = gesamtWertung(t);
  const herz = h("button", { type: "button", class: "chip herz-knopf" + (t.favorit ? " aktiv" : ""), "aria-pressed": String(!!t.favorit), onclick: async () => { if (t.favorit) delete t.favorit; else t.favorit = true; try { await ctx.speichern(); } catch (_) { /* Alarm erscheint oben */ } herz.classList.toggle("aktiv", !!t.favorit); herz.setAttribute("aria-pressed", String(!!t.favorit)); } }, symbol("herz"), "Favorit");
  const kopf = h("div", { class: "profil-kopf" },
    titelBild(t),
    h("div", null, h("h2", null, t.titel), h("p", null, [artName(bib.zustand.arten, t.art), t.jahr, t.sprachen.join(", ")].filter(Boolean).join(" · ")),
      t.titelAlt.length ? h("p", { class: "alt" }, t.titelAlt.join(" · ")) : null,
      h("p", { class: "gesamt" }, gesamt !== null ? "★ " + formatWertung(gesamt) + " (" + woraus(t) + ")" : "noch nicht bewertet"), herz));

  function zeichneSichtungen() {
    const liste = h("div", { class: "sichtungen" });
    for (const s of t.sichtungen) {
      if (st.was === s.id) { liste.append(sichtungsFormular(ctx, t, s, (gespeichert) => { st.was = null; st.scrolleZu = gespeichert || null; ctx.neu(); })); continue; }
      const d = durchschnitt(s);
      liste.append(h("article", { class: "sichtung", "data-sichtung": s.id },
        h("header", null, h("strong", null, [s.name || null, s.ton || "Sprache offen", s.untertitel ? "Untertitel: " + s.untertitel : null].filter(Boolean).join(" · ")), h("span", { class: "wertung", title: hatGesamt(s) ? "Gesamtnote" : "Mittelwert aus " + Object.keys(s.punkte).length + " Kategorien" + ((s.staffeln || []).length ? (folgenArt(bib.zustand, t, s.staffeln) ? " und deinen Folgen" : " und " + s.staffeln.length + (s.staffeln.length === 1 ? " Staffel" : " Staffeln")) : "") }, d !== null ? "★ " + formatWertung(d) + (Object.keys(s.punkte).length && !hatGesamt(s) ? " (" + Object.keys(s.punkte).length + ")" : "") : "unbewertet"), h("span", { class: "alt" }, datumText(s.datum))),
        Object.keys(s.punkte).length ? h("ul", { class: "punkte-liste" }, Object.entries(s.punkte).map(([k, w]) => h("li", null, kategorieName(bib, k) + ": " + w + "/10"))) : null,
        s.notiz ? h("p", { class: "notiz" }, s.notiz) : null,
        t.art === "serie" || t.art === "anime" ? staffelBlock(ctx, t, s) : null,
        h("div", { class: "zeile" },
          h("button", { class: "sekundaer", onclick: () => { st.was = s.id; st.zumFormular = true; ctx.neu(); } }, "Bearbeiten"),
          h("button", { class: "link", onclick: async () => { if (confirm("Diese Bewertung löschen?")) { const zurueck = loescheSichtung(bib.zustand, t.id, s.id); await ctx.speichern(); ctx.neu(); zeigeRueckgaengig(ctx, "Bewertung gelöscht.", zurueck); } } }, "Löschen"))));
    }
    return liste;
  }

  platz.append(st.was === "neu" ? sichtungsFormular(ctx, t, null, (gespeichert) => { st.was = null; st.scrolleZu = gespeichert || null; ctx.neu(); }) : h("button", { class: "haupt", onclick: () => { st.was = "neu"; st.zumFormular = true; ctx.neu(); } }, "+ Neue Bewertung"));
  const quellGenres = normalisiereGenres(t.genres);
  const genreListe = h("div", { class: "chips" });
  const genreAendern = async (fn) => { t.eigeneGenres = fn(t).eigeneGenres; zeichneGenres(); await ctx.speichern(); };
  function zeichneGenres() {
    const eigene = t.eigeneGenres || [];
    genreListe.replaceChildren(...quellGenres.map((g) => h("span", { class: "chip statisch" }, g)),
      ...eigene.map((g) => h("span", { class: "chip statisch eigen" }, g, h("button", { class: "x", "aria-label": g + " entfernen", onclick: () => genreAendern((x) => eigenesGenreEntfernen(x, g)).catch(() => {}).then(() => ctx.neu()) }, "×"))),
      ...(!quellGenres.length && !eigene.length ? [h("span", { class: "hinweis" }, "Noch keine Genres.")] : []));
  }
  zeichneGenres();
  const genreBlock = h("section", { class: "genres-block" }, h("h3", null, "Genres ", info("Genres sagen, was ein Titel ist, zum Beispiel „Drama“ oder „Isekai“. Danach filterst du in der Bibliothek. Noten gibst du dagegen in Kategorien wie „Story“; beides hat nichts miteinander zu tun.")), genreListe,
    h("details", { class: "genre-auswahl", open: !!st.genreOffen, ontoggle: (e) => { st.genreOffen = e.target.open; } }, h("summary", null, "Genres aus der Liste wählen"),
      genreWahl({ art: t.art, hat: () => genresVon(t), fest: () => quellGenres, benutzt: alleGenres(Object.values(bib.zustand.titel)).map((g) => g.name),
        umschalten: (g, an) => genreAendern((x) => (an ? eigenesGenreHinzufuegen(x, g) : eigenesGenreEntfernen(x, g))) })));
  const titelFeld = h("input", { type: "text", maxlength: 200, value: t.titel, "aria-label": "Name des Titels" });
  const jahrFeld = h("input", { type: "text", inputmode: "numeric", maxlength: 4, value: t.jahr || "", "aria-label": "Jahr" });
  const titelFehler = h("p", { class: "hinweis fehler", role: "alert" });
  const aendereNamen = async () => { try { aendereTitel(t, { titel: titelFeld.value, jahr: jahrFeld.value }); gleicheTeilAn(bib.zustand, t.id); await ctx.speichern(); ctx.neu(); } catch (e) { titelFehler.textContent = e.message; } };
  beiEnter(titelFeld, aendereNamen); beiEnter(jahrFeld, aendereNamen);
  const titelDetails = h("details", { class: "titel-aendern" }, h("summary", null, "Name und Jahr ändern"),
    h("div", { class: "formular" }, h("label", null, "Name", titelFeld), h("label", null, "Jahr", jahrFeld), titelFehler,
      h("button", { type: "button", class: "sekundaer", onclick: aendereNamen }, "Änderung speichern")));
  const bildDetails = h("details", { class: "bild-aendern", open: !!st.bildOffen, ontoggle: (e) => { st.bildOffen = e.target.open; } }, h("summary", null, "Bild ändern"), bildWahl({ start: t.bild, beiAenderung: (b) => { if (b !== t.bild) bildAendern(b).then(() => ctx.neu()); } }));
  // Zustand der Bearbeitung ueber Neuzeichnen hinweg merken
  if (!st.was) findeEntwurf(ctx.adapter, "sichtung:" + t.id + ":").then((e) => { if (!e || st.was) return; const sid = e.key.split(":").pop(); if (sid === "neu" || t.sichtungen.some((s) => s.id === sid)) { st.was = sid; ctx.neu(); } }).catch(() => {});
  if (st.zumFormular) { st.zumFormular = false; setTimeout(() => { const f = root.querySelector(".sichtung-form"); if (f) f.scrollIntoView({ block: "start" }); }, 0); }
  if (st.scrolleZu) { const z = st.scrolleZu; st.scrolleZu = null; setTimeout(() => { const el = root.querySelector('[data-sichtung="' + CSS.escape(z) + '"]'); if (el) el.scrollIntoView({ block: "center", behavior: "smooth" }); }, 0); }
  root.append(...[
    t.gruppe && (bib.zustand.gruppen || {})[t.gruppe] ? h("a", { href: "#/ordner/" + encodeURIComponent(t.gruppe), class: "zurueck" }, "← " + bib.zustand.gruppen[t.gruppe].name) : h("a", { href: "#/", class: "zurueck" }, "← Bibliothek"),
    vorhanden ? h("p", { class: "hinweis" }, "Dieser Titel ist schon in deiner Bibliothek.") : null,
    kopf, statusBox(ctx, t), h("h3", null, "Bewertungen"),
    t.sichtungen.length || st.was ? null : h("p", { class: "leer" }, "Noch keine Bewertung. Bewerte, was du gesehen hast."),
    zeichneSichtungen(), platz, reiheHinweis(ctx, t), genreBlock,
    h("h3", null, "Titel verwalten"), statusWahl(ctx, t), ordnerWahl(ctx, t), bildDetails, titelDetails,
    h("p", null, h("button", { class: "link gefahr", onclick: async () => { if (confirm("„" + t.titel + "“ mit allen Bewertungen löschen?")) { const zurueck = loescheTitel(bib.zustand, t.id); await ctx.speichern(); ctx.gehe("#/"); zeigeRueckgaengig(ctx, "„" + t.titel + "“ gelöscht.", zurueck); } } }, "Titel löschen")),
  ].filter(Boolean));
}
