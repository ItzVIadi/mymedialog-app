import { h, info, beiEnter } from "./dom.js";
import { gleiter } from "./regler.js";
import { artWahl, artInfo, artHinweis, allgemeinZeile, zuletztAllgemein } from "./bewertungsart.js";
import { auswahlKopf } from "./wahlliste.js";
import { setPunkt, staffelFinden, folgeFinden, staffelEntfernen, staffelWert, durchschnitt, punkteMittel, folgenMittel, hatGesamt, stelleUm, GESAMT } from "../model.js";
import { nutzen, sichere, sichereGenre, genreEintraege, istGenreId, kategorieName } from "../categories.js";
import { genresVon, normalisiereGenres } from "../genres.js";
import { genreWahl } from "./genrewahl.js";
import { diktierKnopf } from "./diktat.js";
import { notiereFolge, vergissFolge } from "../folgennotiz.js";
import { kategorienWahl } from "./kategorienwahl.js";
import { formatWertung } from "../sortierung.js";
import { ladeFolgen, kannFolgenLaden } from "../sources/folgen.js";
import { netzText } from "../sources/gemeinsam.js";
import { folgenArt } from "../gruppen.js";

const offen = new Set(); // geoeffnete Bloecke ueber Neuzeichnen hinweg: "sichtungId", "sichtungId:s1", "sichtungId:s1:f2", "sichtungId:s1:b"
const zu = new Set(); // Genre- und Kategorienlisten starten offen (Nutzerwunsch 2026-12-26); hier stehen die selbst zugeklappten
const arten = new Map(); // Eintrag -> allgemein (true) oder einzelne Punkte (false), solange die App offen ist; mit allgemeiner Note immer true
export const oeffneBlock = (schluessel) => offen.add(schluessel);
const stern = (w) => (w !== null && w !== undefined ? "★ " + formatWertung(w) : "unbewertet");

// In Staffeln oder Folgen gewaehlte, noch nicht benotete Kategorien je Bewertung und Genres je Eintrag (nur solange die App offen ist).
const auswahlen = new Map(), genreAuswahlen = new Map(); // Bewertung -> Kennungen; "Bewertung|Eintrag" -> (Kennung -> Name)
const holeOderNeu = (karte, k, neu) => { if (!karte.has(k)) karte.set(k, neu()); return karte.get(k); };
const auswahlVon = (schluessel) => holeOderNeu(auswahlen, schluessel, () => new Set());
export const vergissAuswahl = (schluessel) => { auswahlen.delete(schluessel); for (const k of genreAuswahlen.keys()) if (k.startsWith(schluessel + "|")) genreAuswahlen.delete(k); for (const k of arten.keys()) if (k.startsWith(schluessel + ":")) arten.delete(k); };

// Kategorien, die in dieser Bewertung schon vorkommen: Sie stehen in jeder Staffel und Folge bereit. Fruehere Genres und Ausgeblendetes nur dort, wo sie benotet sind.
function gemeinsame(bib, s, gewaehlt) {
  const alle = [gewaehlt, Object.keys(s.punkte || {}), ...(s.staffeln || []).flatMap((st) => [st, ...st.folgen].map((x) => Object.keys(x.punkte)))].flat();
  return [...new Set(alle)].filter((id) => { const c = bib.zustand.kategorien.find((x) => x.id === id); return id !== GESAMT && !(c && c.aktiv === false) && !istGenreId(bib.zustand.kategorien, id); });
}

// Eine Staffel oder Folge bewerten wie den ganzen Titel: Genres, Kategorien und Notiz. `hole(anlegen)` liefert das Objekt mit `punkte`.
// `ort` ist der Schluessel in "offen"; darueber findet sich der Regler nach dem Neuzeichnen wieder. `bereit()` = Kategorien dieser Bewertung.
// `sichern`: Notiz speichern ohne neu zu zeichnen (fehlt im Formular, dort sichert der Entwurf mit), `beiNotiz`: Kopfzeile auffrischen.
function eintragEditor(ctx, t, hole, { speichere, sichern, stelle, beiNotiz = () => {}, ort, bereit, auswahl, bewertung, was }) {
  const { bib } = ctx;
  const punkte = () => (hole(false) || {}).punkte || {};
  const istGenre = (id) => istGenreId(bib.zustand.kategorien, id);
  const geaendert = async (id) => {
    const regler = () => [...document.querySelectorAll(".eintrag")].filter((p) => p.dataset.ort === ort).map((p) => [...p.querySelectorAll(".punktzeile")].find((x) => x.dataset.kategorie === id)).filter(Boolean).map((x) => x.querySelector("input"))[0];
    const alt = regler(), fokus = alt && alt === document.activeElement;
    await speichere();
    const neu = regler();
    if (fokus && neu) neu.focus({ preventScroll: true }); // sonst kaeme man mit den Pfeiltasten nur einen Punkt weit
  };
  // Genres: die des Titels, dazu hier gewaehlte oder benotete. Sie gelten nur fuer diesen Eintrag, der Titel bleibt, wie er ist.
  const eigeneGenres = holeOderNeu(genreAuswahlen, bewertung + "|" + ort, () => new Map());
  const genres = () => {
    const l = genreEintraege(bib.zustand.kategorien, genresVon(t)), da = new Set(l.map((g) => g.id));
    for (const [id, name] of [...eigeneGenres, ...Object.keys(punkte()).filter(istGenre).map((id) => [id, kategorieName(bib.zustand.kategorien, id)])]) if (!da.has(id)) { da.add(id); l.push({ id, name }); }
    return l;
  };
  const kategorien = () => { const g = new Set(genres().map((x) => x.id)); return [...new Set(bereit().concat([...auswahl], Object.keys(punkte())))].filter((id) => id !== GESAMT && !g.has(id)); };
  const nimmWeg = async (id) => { const o = hole(false); if (o && id in o.punkte) { delete o.punkte[id]; await geaendert(id); } else zeichne(); };
  const waehle = async (id, an) => { if (an) { auswahl.add(id); zeichne(); } else { auswahl.delete(id); await nimmWeg(id); } };
  const waehleGenre = async (name, an) => { const g = genreEintraege(bib.zustand.kategorien, [name])[0]; if (an) { eigeneGenres.set(g.id, name); zeichne(); } else { eigeneGenres.delete(g.id); await nimmWeg(g.id); } };
  const reihe = (id, genre) => {
    const jetzt = punkte(), hat = id in jetzt, name = genre ? genre.name : kategorieName(bib.zustand.kategorien, id);
    const wert = h("output", { class: "punktwert" }, hat ? String(jetzt[id]) : "–");
    const regler = h("input", { type: "range", min: 0, max: 10, step: 1, value: hat ? jetzt[id] : 5, class: hat ? "" : "ungesetzt", "aria-label": name });
    regler.addEventListener("input", () => { wert.textContent = regler.value; regler.classList.remove("ungesetzt"); });
    regler.addEventListener("change", async () => {
      const o = hole(true); const neu = !(id in o.punkte);
      setPunkt(o, id, Number(regler.value));
      if (genre) bib.zustand.kategorien = sichereGenre(bib.zustand.kategorien, genre);
      bib.zustand.kategorien = sichere(bib.zustand.kategorien, id);
      if (neu) bib.zustand.kategorien = nutzen(bib.zustand.kategorien, id);
      await geaendert(id);
    });
    // Ohne Note und nur vom Titel oder aus der Bewertung uebernommen: hier gibt es nichts zu entfernen
    const weg = h("button", { type: "button", class: "link", "aria-label": "Note entfernen: " + name, style: hat || (genre ? eigeneGenres : auswahl).has(id) ? false : "visibility:hidden", onclick: () => (genre ? waehleGenre(name, false) : waehle(id, false)) }, "×");
    return h("div", { class: "punktzeile", "data-kategorie": id }, h("span", { class: "kat" }, name), gleiter(regler), wert, weg);
  };
  // Aufklappbare Auswahl; die Liste entsteht erst beim Aufklappen (lange Serien haben hunderte Folgen).
  const auswahlBlock = (art, titel, baue) => {
    const mehr = ort + ":" + art, platz = h("div"), auf = !zu.has(mehr); // startet offen, selbst Zugeklapptes bleibt zu
    const b = { liste: null, el: null }, fuelle = () => { if (!b.liste) { b.liste = baue(); platz.append(b.liste); } };
    if (auf) fuelle();
    b.el = h("details", { class: "genre-auswahl " + art, open: auf, ontoggle: (e) => { if (e.target !== b.el) return; if (b.el.open) { zu.delete(mehr); fuelle(); } else zu.add(mehr); } }, auswahlKopf(titel), platz);
    return b;
  };
  // Allgemein (eine Note) oder einzelne Punkte. Ein leerer Eintrag beginnt so, wie zuletzt bewertet wurde, und bleibt dann dabei.
  const eintrag = () => hole(false) || { punkte: {} };
  const istAllgemein = () => {
    const o = eintrag(); if (hatGesamt(o)) { arten.set(ort, true); return true; }
    if (o.ruht !== undefined) { arten.set(ort, false); return false; } // eine gemerkte Note gibt es nur auf dieser Seite
    if (!arten.has(ort)) arten.set(ort, !Object.keys(o.punkte).length && zuletztAllgemein());
    return arten.get(ort);
  };
  const artKnoepfe = artWahl(async (an) => {
    if (an === istAllgemein()) return;
    arten.set(ort, an);
    const o = hole(false);
    if (!o || (an ? o.ruht === undefined : !hatGesamt(o))) { zeichne(); return; } // nur die Ansicht, es gibt nichts zu speichern
    const knopf = () => [...document.querySelectorAll(".eintrag")].filter((p) => p.dataset.ort === ort).map((p) => p.querySelector(".bewertungsart .aktiv"))[0], fokus = artKnoepfe.contains(document.activeElement);
    stelleUm(o, an); await speichere();
    if (fokus && knopf()) knopf().focus({ preventScroll: true });
  });
  const allgemeinPlatz = h("div", { class: "punkte" }), artText = h("p", { class: "hinweis art-hinweis" }), einzeln = h("div");
  const genreReihen = h("div", { class: "punkte" }), reihen = h("div", { class: "punkte" }), genreSchnitt = h("span", { class: "bereich-schnitt" }), schnitt = h("span", { class: "bereich-schnitt" });
  let genreBlock = null, katBlock = null; // entstehen erst, wenn sie gebraucht werden
  const baueEinzeln = () => { if (genreBlock) return;
  genreBlock = auswahlBlock("eintrag-genres", "Genres", () => genreWahl({ art: t.art, titel: bib.zustand.titel, hat: () => genres().map((g) => g.name), fest: () => normalisiereGenres(genresVon(t)), umschalten: waehleGenre }));
  katBlock = auswahlBlock("kategorie-auswahl", "Kategorien", () => kategorienWahl({ ctx, art: t.art, hat: kategorien, fest: () => bereit().filter((id) => !(id in punkte()) && !auswahl.has(id)), umschalten: waehle, beiNamen: () => zeichne() }));
  einzeln.append(h("h5", { class: "bereich" }, "Genres", genreSchnitt), genreBlock.el, genreReihen, h("h5", { class: "bereich" }, "Kategorien", schnitt), katBlock.el, reihen); };
  function zeichne() {
    const o = eintrag(), allgemein = istAllgemein();
    artKnoepfe.zeige(allgemein); einzeln.hidden = allgemein; artText.textContent = artHinweis(o, allgemein, folgenMittel(o) !== null);
    allgemeinPlatz.replaceChildren(...(allgemein ? [allgemeinZeile({ wert: o.punkte[GESAMT],
      beiFertig: async (w) => { const x = hole(true); delete x.ruht; setPunkt(x, GESAMT, w); await geaendert(GESAMT); },
      weg: async () => { const x = hole(false); if (x) delete x.punkte[GESAMT]; await geaendert(GESAMT); } })] : []));
    if (allgemein) return;
    baueEinzeln();
    const g = genres(), k = kategorien(), p = punkte(), nur = (ids) => { const w = punkteMittel(Object.fromEntries(ids.filter((id) => id in p).map((id) => [id, p[id]]))); return w === null ? "" : "★ " + formatWertung(w); };
    genreReihen.replaceChildren(...(g.length ? g.map((x) => reihe(x.id, x)) : [h("p", { class: "hinweis" }, "Noch keine Genres gewählt.")]));
    reihen.replaceChildren(...(k.length ? k.map((id) => reihe(id)) : [h("p", { class: "hinweis" }, "Noch keine Kategorie gewählt. Such dir oben aus, was du benoten möchtest.")]));
    genreSchnitt.textContent = nur(g.map((x) => x.id)); schnitt.textContent = nur(k);
    for (const b of [genreBlock, katBlock]) if (b.liste) b.liste.zeichne();
  }
  zeichne();
  const fehler = h("p", { class: "hinweis fehler", role: "alert" });
  const notiz = h("textarea", { rows: 3, maxlength: 5000, "aria-label": "Notiz zu " + was, placeholder: "Deine Notiz…" }, (hole(false) || {}).notiz || "");
  let ungesichert = false;
  const sichere_ = async () => { if (!sichern || !ungesichert) return; ungesichert = false; fehler.textContent = ""; const text = notiz.value; try { await sichern(); if (notiz.value === text) vergissFolge(ctx.adapter); } catch (e) { ungesichert = true; fehler.textContent = e.message; } };
  notiz.addEventListener("input", () => {
    const o = hole(!!notiz.value); if (!o) return;
    if (notiz.value) o.notiz = notiz.value; else delete o.notiz;
    ungesichert = true; beiNotiz(); if (sichern) notiereFolge(stelle, notiz.value, ctx.adapter);
  });
  notiz.addEventListener("change", sichere_);
  if (sichern) ctx.beimSchliessen.add(sichere_); // Seitenwechsel oder Schliessen, waehrend das Feld noch aktiv ist
  return h("div", { class: "eintrag", "data-ort": ort },
    h("h5", { class: "bereich" }, "Wie bewerten? ", artInfo()), artKnoepfe, artText, allgemeinPlatz, einzeln,
    h("label", { class: "eintrag-notiz" }, "Notiz", notiz), diktierKnopf(ctx, notiz, fehler), fehler);
}

function zahlFeld(label, ph) { return h("input", { type: "number", min: 0, max: 10000, step: 1, inputmode: "numeric", placeholder: ph, "aria-label": label, class: "nr-feld" }); }

// Staffeln und Folgen eines Titels von selbst holen: einmal je Sitzung, sonst aus dem Speicher des Geraets (geht dann auch offline).
const TAG = 864e5, geholt = new Map(); // Titel -> laufende oder fertige Abfrage
function holeKatalog(ctx, t) {
  if (!geholt.has(t.id)) geholt.set(t.id, (async () => {
    const { adapter } = ctx, key = "folgen:" + t.id, setze = (l) => { (ctx.folgenKatalog = ctx.folgenKatalog || {})[t.id] = l; };
    const da = await adapter.get(key).catch(() => null), gut = da && Array.isArray(da.liste);
    if (gut) setze(da.liste);
    if (gut && Date.now() - da.zeit < TAG) return;
    let liste;
    try { liste = (await ladeFolgen(t, { tmdbKey: ctx.tmdbKey })) || []; } catch (e) { if (gut) return; throw e; }
    setze(liste);
    try {
      await adapter.set(key, { zeit: Date.now(), liste });
      for (const k of await adapter.keys()) if (String(k).startsWith("folgen:") && !Object.hasOwn(ctx.bib.zustand.titel, String(k).slice(7))) await adapter.delete(k); // geloeschte Titel
    } catch (_) { /* Speicher voll: dann eben beim naechsten Mal neu laden */ }
  })());
  return geholt.get(t.id);
}

// Block "Staffeln & Folgen" fuer eine Bewertung einer Serie oder eines Animes. Fehlen die Folgen noch, laedt er sie und zeichnet sich danach selbst neu.
export function staffelBlock(ctx, t, s, opts = {}) {
  const lade = kannFolgenLaden(t, ctx.tmdbKey) && !(ctx.folgenKatalog || {})[t.id];
  let el = baueBlock(ctx, t, s, opts, lade ? "laedt" : null);
  if (!el || !lade) return el;
  const tausche = (stand) => {
    if (!el.isConnected) return;
    const feld = document.activeElement;
    if (el.contains(feld) && feld.matches("input, textarea")) { feld.addEventListener("blur", () => setTimeout(tausche, 0, stand), { once: true }); return; } // nicht beim Tippen
    const neu = baueBlock(ctx, t, s, opts, stand);
    if (neu) el.replaceWith(neu); else el.remove();
    el = neu || el;
  };
  const versuche = () => holeKatalog(ctx, t).then(() => tausche(null), (e) => { geholt.delete(t.id); tausche({ fehler: netzText(e), nochmal: () => { tausche("laedt"); versuche(); } }); });
  versuche();
  return el;
}

// opts.neuZeichnen: im Bewertungsformular wird nichts sofort gespeichert, nur der Block neu gezeichnet.
function baueBlock(ctx, t, s, opts, laden) {
  const { bib } = ctx;
  const schluessel = s.id;
  const art = folgenArt(bib.zustand, t, s.staffeln || []);
  if (art && art.keine) return null;
  const katalog = (ctx.folgenKatalog || {})[t.id] || [];
  if (katalog[0] && katalog[0].film && !(s.staffeln || []).length) return null;
  const fehler = h("p", { class: "hinweis fehler", role: "alert" });
  const stand = laden === "laedt" ? h("p", { class: "hinweis", role: "status" }, "Folgen werden geladen …")
    : laden ? h("p", { class: "hinweis" }, "Die Folgen konnten nicht geladen werden (" + laden.fehler + "). ", h("button", { type: "button", class: "link", onclick: laden.nochmal }, "Nochmal versuchen")) : null;
  const ruhend = (opts.ueberstimmt ? opts.ueberstimmt() : hatGesamt(s)) ? h("p", { class: "hinweis ruhend" }, "Du hast allgemein bewertet. Noten für Staffeln und Folgen zählen deshalb gerade nicht mit.") : null;
  const bereit = () => gemeinsame(bib, s, opts.gewaehlt ? opts.gewaehlt() : []), auswahl = auswahlVon(schluessel);
  const zeige = opts.neuZeichnen || (() => ctx.neu());
  const speichereUndZeige = opts.neuZeichnen ? async () => zeige() : async () => { fehler.textContent = ""; try { await ctx.speichern(); zeige(); } catch (e) { fehler.textContent = e.message; } };
  const sichern = opts.neuZeichnen ? null : () => ctx.speichern();
  const editor = (hole, ort, was, stelle, beiNotiz) => eintragEditor(ctx, t, hole, { speichere: speichereUndZeige, sichern, stelle: { titel: t.id, sichtung: s.id, ...stelle }, beiNotiz, ort, bereit, auswahl, bewertung: schluessel, was });
  const nummern = new Set([...(s.staffeln || []).map((x) => x.nr), ...katalog.map((x) => x.nr)]);
  const zeilen = art ? [] : [...nummern].sort((a, b) => a - b).map((nr) => staffelZeile(nr));

  // Die Folgen einer Staffel: Liste plus "Folge von Hand". Die Regler entstehen erst beim Aufklappen (lange Serien haben hunderte Folgen).
  function folgenTeil(nr) {
    const k = katalog.find((x) => x.nr === nr) || (t.quelle === "anilist" ? katalog[0] : undefined); // AniList: je Titel nur eine Staffel
    const st = staffelFinden(s, nr, false);
    const sid = schluessel + ":s" + nr;
    const geplant = art && !k ? Array.from({ length: art.anzahl }, (_, i) => i + 1) : [];
    const nrFolgen = new Set([...(st ? st.folgen.map((f) => f.nr) : []), ...(k ? k.folgen.map((f) => f.nr) : []), ...geplant]);
    const zeile = (fnr) => {
      const kf = k && k.folgen.find((f) => f.nr === fnr);
      const sf = st && st.folgen.find((f) => f.nr === fnr);
      const fid = sid + ":f" + fnr;
      const holeFolge = (anlegen) => { const sta = staffelFinden(s, nr, anlegen, k ? k.name : "Staffel " + nr); return sta && folgeFinden(sta, fnr, anlegen, fname); };
      const kopf = h("span", { class: "wertung" });
      const zeigeKopf = () => { const f = holeFolge(false), w = f ? durchschnitt({ punkte: f.punkte }) : null, n = f && f.notiz ? "Notiz" : null; kopf.textContent = [w !== null || !n ? stern(w) : null, n].filter(Boolean).join(" · "); };
      const fname = (sf && sf.name) || (kf && kf.name) || "";
      const inhalt = h("div");
      const baue = () => { if (!inhalt.firstChild) inhalt.append(editor(holeFolge, fid, "Folge " + fnr, { nr, name: k ? k.name : "Staffel " + nr, folge: { nr: fnr, name: fname } }, zeigeKopf)); };
      zeigeKopf();
      if (offen.has(fid)) baue();
      return h("details", { class: "folge", open: offen.has(fid), ontoggle: (e) => { if (e.target.open) { offen.add(fid); baue(); } else offen.delete(fid); } },
        h("summary", null, h("span", null, "Folge " + fnr + (fname ? " · " + fname : "")), kopf),
        h("p", { class: "hinweis" }, sf && hatGesamt(sf) ? "Allgemein bewertet." : sf && Object.keys(sf.punkte).length ? "Mittelwert aus " + Object.keys(sf.punkte).length + (Object.keys(sf.punkte).length === 1 ? " Note" : " Noten") : "Noch nichts bewertet."),
        inhalt);
    };
    // Sehr lange Serien in Paketen zu 50, die erst beim Aufklappen entstehen.
    const alleNr = [...nrFolgen].sort((a, b) => a - b), JE = 50;
    const paket = (l) => {
      const gid = sid + ":p" + l[0], n = l.filter((nr_) => { const f = st && st.folgen.find((x) => x.nr === nr_); return f && Object.keys(f.punkte).length; }).length, platz = h("div");
      const baue = () => { if (!platz.firstChild) platz.append(...l.map(zeile)); };
      if (offen.has(gid)) baue();
      return h("details", { class: "folgen-paket", open: offen.has(gid), ontoggle: (e) => { if (!e.target.classList.contains("folgen-paket")) return; if (e.target.open) { offen.add(gid); baue(); } else offen.delete(gid); } },
        h("summary", null, "Folge " + l[0] + " bis " + l.at(-1) + (n ? " (" + n + " bewertet)" : "")), platz);
    };
    const folgenZeilen = alleNr.length <= 2 * JE ? alleNr.map(zeile) : Array.from({ length: Math.ceil(alleNr.length / JE) }, (_, i) => paket(alleNr.slice(i * JE, (i + 1) * JE)));
    const nrNeu = zahlFeld("Nummer der Folge", "Folge Nr."); const nameNeu = h("input", { type: "text", maxlength: 200, placeholder: "Titel (freiwillig)", "aria-label": "Titel der Folge" });
    const neueFolge = async () => {
      const n = Number(nrNeu.value); if (!Number.isInteger(n) || n < 0) { fehler.textContent = "Bitte eine ganze Folgennummer eingeben."; return; }
      folgeFinden(staffelFinden(s, nr, true, k ? k.name : "Staffel " + nr), n, true, nameNeu.value.trim()); offen.add(sid); offen.add(schluessel); await speichereUndZeige();
    };
    beiEnter(nrNeu, neueFolge); beiEnter(nameNeu, neueFolge);
    const folgeNeu = h("div", { class: "zeile folge-neu" }, nrNeu, nameNeu, h("button", { type: "button", class: "sekundaer", onclick: neueFolge }, "+ Folge hinzufügen"));
    return { anzahl: nrFolgen.size, kinder: [folgenZeilen.length ? h("div", null, folgenZeilen) : laden ? null : h("p", { class: "hinweis" }, "Noch keine Folgen bekannt. Du kannst sie von Hand hinzufügen."), folgeNeu] };
  }

  function staffelZeile(nr) {
    const k = katalog.find((x) => x.nr === nr);
    const st = staffelFinden(s, nr, false);
    const sid = schluessel + ":s" + nr;
    const wert = st ? staffelWert(st) : null;
    const titel = "Staffel " + nr + ((st && st.name && st.name !== "Staffel " + nr) || (k && k.name !== "Staffel " + nr) ? " · " + ((st && st.name) || k.name) : "");
    const holeStaffel = (anlegen) => staffelFinden(s, nr, anlegen, k ? k.name : "Staffel " + nr), inhalt = h("div");
    const baue = () => { if (!inhalt.firstChild) inhalt.append(editor(holeStaffel, sid, "Staffel " + nr, { nr, name: k ? k.name : "Staffel " + nr, folge: null })); };
    if (offen.has(sid)) baue();
    const folgen = folgenTeil(nr);
    return h("details", { class: "staffel", open: offen.has(sid), ontoggle: (e) => { if (e.target.dataset.sid !== sid) return; if (e.target.open) { offen.add(sid); baue(); } else offen.delete(sid); }, "data-sid": sid },
      h("summary", null, h("span", null, titel), h("span", { class: "wertung" }, stern(wert))),
      h("p", { class: "staffel-summe" }, st && hatGesamt(st) ? ["Allgemein bewertet: ", h("strong", null, stern(wert)), folgenMittel(st) !== null ? ". Die Noten der Folgen zählen nicht mit." : ""] : [
        "Eigene Bewertung: ", h("strong", null, stern(st ? punkteMittel(st.punkte) : null)), " · Mittel der Folgen: ", h("strong", null, stern(st ? folgenMittel(st) : null)) , st && folgenMittel(st) !== null ? " (" + st.folgen.filter((f) => durchschnitt({ punkte: f.punkte }) !== null).length + " bewertet)" : "", " · Staffelwert: ", h("strong", null, stern(wert))]),
      h("h4", null, "Ganze Staffel bewerten ", info("Die Bewertung der Staffel und das Mittel ihrer Folgen zählen für die Staffel gleich viel. Bewertest du die Staffel allgemein, gilt nur diese eine Note. Jede Staffel zählt dann gleich viel für die Serie, egal wie viele Folgen sie hat.")),
      inhalt,
      h("h4", null, "Folgen (" + folgen.anzahl + ")"), folgen.kinder,
      st ? h("p", null, h("button", { type: "button", class: "link gefahr", onclick: async () => { if (confirm("Staffel " + nr + " mit allen Folgenbewertungen aus dieser Bewertung löschen?")) { staffelEntfernen(s, st); await speichereUndZeige(); } } }, "Staffel löschen")) : null);
  }

  if (art) {
    const folgen = folgenTeil(art.nr);
    const st = staffelFinden(s, art.nr, false);
    const zahl = st ? st.folgen.filter((f) => durchschnitt({ punkte: f.punkte }) !== null).length : 0;
    return h("details", { class: "staffeln-block", open: offen.has(schluessel), ontoggle: (e) => { if (e.target.classList.contains("staffeln-block")) e.target.open ? offen.add(schluessel) : offen.delete(schluessel); } },
      h("summary", null, "Folgen" + (zahl ? " (" + zahl + " bewertet, " + stern(folgenMittel(st)) + ")" : ""), " ", info("Klappe eine Folge auf, um ihr Noten für Genres und Kategorien und eine Notiz zu geben. Der Durchschnitt der bewerteten Folgen und deine Noten oben zählen gleich viel. Hast du oben „Allgemein“ gewählt, gilt nur diese eine Note.")),
      ruhend, stand, fehler, folgen.kinder);
  }
  const nrStaffel = zahlFeld("Nummer der Staffel", "Staffel Nr.");
  const neueStaffel = async () => {
    const n = Number(nrStaffel.value); if (!Number.isInteger(n) || n < 0) { fehler.textContent = "Bitte eine ganze Staffelnummer eingeben."; return; }
    staffelFinden(s, n, true, "Staffel " + n); offen.add(schluessel); offen.add(schluessel + ":s" + n); await speichereUndZeige();
  };
  beiEnter(nrStaffel, neueStaffel);
  const staffelNeu = h("div", { class: "zeile" }, nrStaffel, h("button", { type: "button", class: "sekundaer", onclick: neueStaffel }, "+ Staffel hinzufügen"));
  const anzahl = (s.staffeln || []).length;
  return h("details", { class: "staffeln-block", open: offen.has(schluessel), ontoggle: (e) => { if (e.target.classList.contains("staffeln-block")) e.target.open ? offen.add(schluessel) : offen.delete(schluessel); } },
    h("summary", null, "Staffeln & Folgen" + (anzahl ? " (" + anzahl + ")" : ""), " ", info("Klappe eine Staffel oder Folge auf, um ihr Noten für Genres und Kategorien und eine Notiz zu geben. Sie fließen in die Gesamtbewertung dieser Bewertung ein: Deine Noten oben und jede bewertete Staffel zählen gleich viel. Hast du oben „Allgemein“ gewählt, gilt nur diese eine Note.")),
    ruhend, stand, fehler, zeilen.length ? h("div", { class: "staffel-liste" }, zeilen) : laden ? null : h("p", { class: "hinweis" }, "Noch keine Staffeln bekannt. Du kannst sie von Hand hinzufügen."), staffelNeu);
}
