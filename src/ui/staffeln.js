import { h, info } from "./dom.js";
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
import { setzeStaffelZahl, setzeFolgenZahl, folgeOrt, HOECHSTENS_STAFFELN, HOECHSTENS_FOLGEN } from "../laufend.js";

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
// opts.neuZeichnen: im Formular wird nichts sofort gespeichert. opts.vorAnlegen: gleich entsteht die erste Note oder Notiz. opts.beiFilm: es ist doch ein Film.
export function staffelBlock(ctx, t, s, opts = {}) {
  let laden = kannFolgenLaden(t, ctx.tmdbKey) && !(ctx.folgenKatalog || {})[t.id] ? "laedt" : null, el = null;
  const baue = () => baueBlock(ctx, t, s, opts, laden, () => {
    const a = el.contains(document.activeElement) && document.activeElement, sel = a && (a.dataset.kasten ? '[data-kasten="' + a.dataset.kasten + '"]' : a.getAttribute("aria-label") && "[aria-label=" + JSON.stringify(a.getAttribute("aria-label")) + "]");
    const neu = baue(); el.replaceWith(neu); el = neu;
    const wieder = sel && neu.querySelector(sel); if (wieder && !wieder.disabled) wieder.focus({ preventScroll: true });
  });
  el = baue();
  if (!el || !laden) return el;
  const tausche = (stand) => {
    laden = stand;
    if (!el.isConnected) return;
    const feld = document.activeElement;
    if (el.contains(feld) && feld.matches("input, textarea")) { feld.addEventListener("blur", () => setTimeout(tausche, 0, stand), { once: true }); return; } // nicht beim Tippen
    const neu = baue();
    if (neu) { el.replaceWith(neu); el = neu; } else { el.remove(); if (opts.beiFilm) opts.beiFilm(); }
  };
  const versuche = () => holeKatalog(ctx, t).then(() => tausche(null), (e) => { geholt.delete(t.id); tausche({ fehler: netzText(e), nochmal: () => { tausche("laedt"); versuche(); } }); });
  versuche();
  return el;
}

// Was der Block gerade zeigt: Bewertung -> { was: "staffeln" | "folgen", nr }. folge: diese Folge soll beim naechsten Zeichnen zu sehen sein.
const sichten = new Map();
const istFilm = (ctx, t) => { const k = (ctx.folgenKatalog || {})[t.id]; return !!(k && k[0] && k[0].film); };
// Lassen sich bei diesem Titel einzelne Folgen bewerten?
export const hatFolgen = (ctx, t, s) => (t.art === "serie" || t.art === "anime") && !(folgenArt(ctx.bib.zustand, t, (s && s.staffeln) || []) || {}).keine && !(istFilm(ctx, t) && !((s && s.staffeln) || []).length);

// Alle bekannten Staffeln mit ihren Folgennummern: aus der Quelle, aus dem Ordner, von Hand gesetzt und schon bewertet.
function uebersicht(ctx, t, s) {
  const art = folgenArt(ctx.bib.zustand, t, s.staffeln || []), katalog = (ctx.folgenKatalog || {})[t.id] || [], plan = t.folgenPlan || {};
  const nummern = art ? [art.nr] : [...new Set([...(s.staffeln || []).map((x) => x.nr), ...katalog.map((x) => x.nr), ...Object.keys(plan).map(Number)])].sort((a, b) => a - b);
  return { art, staffeln: nummern.map((nr) => {
    const k = katalog.find((x) => x.nr === nr) || (t.quelle === "anilist" ? katalog[0] : undefined); // AniList: je Titel nur eine Staffel
    const st = staffelFinden(s, nr, false), name = (st && st.name && st.name !== "Staffel " + nr && st.name) || (k && k.name !== "Staffel " + nr && k.name) || "";
    const fest = [...(st ? st.folgen.map((f) => f.nr) : []), ...(k ? k.folgen.map((f) => f.nr) : [])], zahl = Math.max(plan[nr] || 0, art && !k ? art.anzahl : 0);
    return { nr, k, st, name, fest, bekannt: !!(k && k.folgen.length) || !!(art && art.anzahl), folgen: [...new Set([...fest, ...Array.from({ length: zahl }, (_, i) => i + 1)])].sort((a, b) => a - b) };
  }) };
}

// Oeffnet die Folge, bei der man gerade steht (n-te des ganzen Titels). Wartet kurz auf die Folgenliste, sonst laege sie bei mehreren Staffeln falsch.
export async function oeffneFolge(ctx, t, s, n) {
  if (kannFolgenLaden(t, ctx.tmdbKey) && !(ctx.folgenKatalog || {})[t.id]) await Promise.race([holeKatalog(ctx, t).catch(() => { geholt.delete(t.id); }), new Promise((r) => setTimeout(r, 3000))]);
  const { art, staffeln } = uebersicht(ctx, t, s);
  const o = art ? { nr: art.nr, folge: Math.max(1, n) } : folgeOrt(staffeln.map((x) => ({ nr: x.nr, anzahl: x.folgen.length })), n);
  // Noch unbekannt, wie viele es gibt: der Stand ("Folge 3 von 6") sagt es, wenigstens gibt es die aktuelle.
  const x = staffeln.find((y) => y.nr === o.nr), von = staffeln.length < 2 && t.fortschritt && t.fortschritt.von;
  o.folge = Math.min(o.folge, HOECHSTENS_FOLGEN);
  if (!x || !x.folgen.includes(o.folge)) setzeFolgenZahl(t, o.nr, Math.min(HOECHSTENS_FOLGEN, Math.max(o.folge, von || 0)));
  offen.add(s.id); offen.add(s.id + ":s" + o.nr + ":f" + o.folge); sichten.set(s.id, { was: "folgen", nr: o.nr, folge: o.folge });
  return s.id + ":s" + o.nr + ":f" + o.folge;
}

const mehrzahl = (n, eins, viele) => n + " " + (n === 1 ? eins : viele);
// Anzahl mit − und +, das Feld in der Mitte nimmt auch getippte Zahlen.
function anzahlWahl(text, wert, min, max, setze) {
  const feld = h("input", { type: "text", inputmode: "numeric", maxlength: 5, value: wert, "aria-label": text });
  const nimm = (n) => { const z = Number.isInteger(n) ? Math.max(min, Math.min(max, n)) : wert; feld.value = z; if (z === wert) return; wert = z; setze(z); }; // erst merken: Beim Neuzeichnen meldet das verschwindende Feld seine Aenderung ein zweites Mal
  const lies = () => nimm(/^\d+$/.test(feld.value.trim()) ? Number(feld.value) : NaN);
  feld.addEventListener("change", lies);
  feld.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); lies(); } });
  return h("div", { class: "anzahl-wahl" }, h("span", null, text), h("div", { class: "anzahl-knoepfe" },
    h("button", { type: "button", class: "sekundaer", "aria-label": text + ": eins weniger", disabled: wert <= min, onclick: () => nimm(wert - 1) }, "−"), feld,
    h("button", { type: "button", class: "sekundaer", "aria-label": text + ": eins mehr", disabled: wert >= max, onclick: () => nimm(wert + 1) }, "+")));
}

function baueBlock(ctx, t, s, opts, laden, neuBauen) {
  const { bib } = ctx, schluessel = s.id;
  if (!hatFolgen(ctx, t, s)) return null;
  const { art, staffeln } = uebersicht(ctx, t, s);
  const fehler = h("p", { class: "hinweis fehler", role: "alert" });
  const stand = laden === "laedt" ? h("p", { class: "hinweis", role: "status" }, "Folgen werden geladen …")
    : laden ? h("p", { class: "hinweis" }, "Die Folgen konnten nicht geladen werden (" + laden.fehler + "). ", h("button", { type: "button", class: "link", onclick: laden.nochmal }, "Nochmal versuchen")) : null;
  const ruhend = (opts.ueberstimmt ? opts.ueberstimmt() : hatGesamt(s)) ? h("p", { class: "hinweis ruhend" }, "Du hast allgemein bewertet. Noten für Staffeln und Folgen zählen deshalb gerade nicht mit.") : null;
  const bereit = () => gemeinsame(bib, s, opts.gewaehlt ? opts.gewaehlt() : []), auswahl = auswahlVon(schluessel);
  const zeige = opts.neuZeichnen || (() => ctx.neu());
  const speichereUndZeige = opts.neuZeichnen ? async () => zeige() : async () => { fehler.textContent = ""; try { await ctx.speichern(); zeige(); } catch (e) { fehler.textContent = e.message; } };
  const sichern = opts.neuZeichnen ? null : () => ctx.speichern();
  const staffelAn = (x, anlegen) => { if (anlegen && opts.vorAnlegen) opts.vorAnlegen(); return staffelFinden(s, x.nr, anlegen, x.k ? x.k.name : "Staffel " + x.nr); };
  const editor = (hole, ort, was, stelle, beiNotiz) => eintragEditor(ctx, t, hole, { speichere: speichereUndZeige, sichern, stelle: { titel: t.id, sichtung: s.id, ...stelle }, beiNotiz, ort, bereit, auswahl, bewertung: schluessel, was });
  // Die Anzahl gehoert zum Titel, nicht zur Bewertung: sie wird auch im Formular sofort gespeichert.
  const zaehle = async (aendere) => { aendere(); neuBauen(); try { await ctx.speichern(); } catch (_) { /* Alarm erscheint oben */ } };
  const benotet = (x) => (x.st ? x.st.folgen.filter((f) => durchschnitt({ punkte: f.punkte }) !== null).length : 0);

  const sicht = sichten.get(schluessel) || { was: staffeln.length > 1 ? "staffeln" : "folgen", nr: null };
  const jetzt = staffeln.find((x) => x.nr === sicht.nr) || (sicht.nr === null ? staffeln.find((x) => x.st) || staffeln.find((x) => x.nr > 0) : null) || staffeln[0] || null;
  const was = art ? "folgen" : jetzt ? sicht.was : "staffeln";
  const wechsle = (neu, nr) => { sichten.set(schluessel, { was: neu, nr }); neuBauen(); };

  // Eine Folge; die Regler entstehen erst beim Aufklappen (lange Serien haben hunderte Folgen).
  function folgenZeile(x, fnr) {
    const kf = x.k && x.k.folgen.find((f) => f.nr === fnr), sf = x.st && x.st.folgen.find((f) => f.nr === fnr);
    const fid = schluessel + ":s" + x.nr + ":f" + fnr, fname = (sf && sf.name) || (kf && kf.name) || "";
    const holeFolge = (anlegen) => { const sta = staffelAn(x, anlegen); return sta && folgeFinden(sta, fnr, anlegen, fname); };
    const kopf = h("span", { class: "wertung" });
    const zeigeKopf = () => { const f = holeFolge(false), w = f ? durchschnitt({ punkte: f.punkte }) : null, n = f && f.notiz ? "Notiz" : null; kopf.textContent = [w !== null || !n ? stern(w) : null, n].filter(Boolean).join(" · "); };
    const inhalt = h("div");
    const baue = () => { if (!inhalt.firstChild) inhalt.append(editor(holeFolge, fid, "Folge " + fnr, { nr: x.nr, name: x.k ? x.k.name : "Staffel " + x.nr, folge: { nr: fnr, name: fname } }, zeigeKopf)); };
    zeigeKopf();
    if (offen.has(fid)) baue();
    return h("details", { class: "folge", "data-folge": fid, open: offen.has(fid), ontoggle: (e) => { if (e.target.dataset.folge !== fid) return; if (e.target.open) { offen.add(fid); baue(); } else offen.delete(fid); } },
      h("summary", null, h("span", null, "Folge " + fnr + (fname ? " · " + fname : "")), kopf),
      h("p", { class: "hinweis" }, sf && hatGesamt(sf) ? "Allgemein bewertet." : sf && Object.keys(sf.punkte).length ? "Mittelwert aus " + Object.keys(sf.punkte).length + (Object.keys(sf.punkte).length === 1 ? " Note" : " Noten") : "Noch nichts bewertet."),
      inhalt);
  }
  // Sehr lange Serien in Paketen zu 50, die erst beim Aufklappen entstehen.
  const JE = 50;
  function paket(x, l) {
    const gid = schluessel + ":s" + x.nr + ":p" + l[0], n = l.filter((nr) => { const f = x.st && x.st.folgen.find((y) => y.nr === nr); return f && Object.keys(f.punkte).length; }).length, platz = h("div");
    const baue = () => { if (!platz.firstChild) platz.append(...l.map((nr) => folgenZeile(x, nr))); };
    if (l.includes(sicht.folge)) { offen.add(gid); delete sicht.folge; }
    if (offen.has(gid)) baue();
    return h("details", { class: "folgen-paket", open: offen.has(gid), ontoggle: (e) => { if (!e.target.classList.contains("folgen-paket")) return; if (e.target.open) { offen.add(gid); baue(); } else offen.delete(gid); } },
      h("summary", null, "Folge " + l[0] + " bis " + l.at(-1) + (n ? " (" + n + " bewertet)" : "")), platz);
  }
  function folgenListe(x) {
    const l = x.folgen, zeilen = l.length <= 2 * JE ? l.map((nr) => folgenZeile(x, nr)) : Array.from({ length: Math.ceil(l.length / JE) }, (_, i) => paket(x, l.slice(i * JE, (i + 1) * JE)));
    const wahl = anzahlWahl(art ? "Folgen" : "Folgen in Staffel " + x.nr, l.length ? l[l.length - 1] : 0, Math.max(0, ...x.fest), HOECHSTENS_FOLGEN, (n) => zaehle(() => setzeFolgenZahl(t, x.nr, n)));
    return [zeilen.length ? h("div", { class: "folgen-liste" }, zeilen) : laden === "laedt" ? null : h("p", { class: "hinweis" }, "Stell ein, wie viele Folgen es gibt, dann stehen sie hier zum Bewerten."),
      laden === "laedt" ? null : x.bekannt ? mehrDavon("folgen", "Fehlt eine Folge?", wahl) : wahl];
  }
  // Kommt die Anzahl schon von selbst, steht das Aendern nur auf Wunsch da.
  const mehrDavon = (art_, text, inhalt) => { const k = schluessel + ":mehr-" + art_; return h("details", { class: "anzahl-mehr", open: offen.has(k), ontoggle: (e) => { if (e.target.open) offen.add(k); else offen.delete(k); } }, h("summary", null, text), inhalt); };

  // Die ganze Staffel bewerten: eigene Zeile ueber ihren Folgen.
  function staffelTeil(x) {
    const sid = schluessel + ":s" + x.nr, st = x.st, wert = st ? staffelWert(st) : null, inhalt = h("div");
    const baue = () => { if (!inhalt.firstChild) inhalt.append(editor((anlegen) => staffelAn(x, anlegen), sid, "Staffel " + x.nr, { nr: x.nr, name: x.k ? x.k.name : "Staffel " + x.nr, folge: null })); };
    if (offen.has(sid)) baue();
    return h("details", { class: "staffel", open: offen.has(sid), ontoggle: (e) => { if (e.target.dataset.sid !== sid) return; if (e.target.open) { offen.add(sid); baue(); } else offen.delete(sid); }, "data-sid": sid },
      h("summary", null, h("span", null, "Ganze Staffel bewerten"), h("span", { class: "wertung" }, stern(wert))),
      h("p", { class: "staffel-summe" }, st && hatGesamt(st) ? ["Allgemein bewertet: ", h("strong", null, stern(wert)), folgenMittel(st) !== null ? ". Die Noten der Folgen zählen nicht mit." : ""] : [
        "Eigene Bewertung: ", h("strong", null, stern(st ? punkteMittel(st.punkte) : null)), " · Mittel der Folgen: ", h("strong", null, stern(st ? folgenMittel(st) : null)), st && folgenMittel(st) !== null ? " (" + benotet(x) + " bewertet)" : "", " · Staffelwert: ", h("strong", null, stern(wert))], " ",
        info("Die Bewertung der Staffel und das Mittel ihrer Folgen zählen für die Staffel gleich viel. Bewertest du die Staffel allgemein, gilt nur diese eine Note. Jede Staffel zählt dann gleich viel für die Serie, egal wie viele Folgen sie hat.")),
      inhalt);
  }
  const loeschen = (x) => (x.st ? h("p", { class: "staffel-weg" }, h("button", { type: "button", class: "link gefahr", onclick: async () => { if (confirm("Alle Noten und Notizen von Staffel " + x.nr + " aus dieser Bewertung löschen?")) { staffelEntfernen(s, x.st); await speichereUndZeige(); } } }, "Noten dieser Staffel löschen")) : null);

  // Zwei Kaestchen: links die Staffeln, rechts die Folgen der gewaehlten Staffel. Was gewaehlt ist, steht darunter.
  const echte = staffeln.filter((x) => x.nr > 0), zahlFolgen = jetzt ? jetzt.folgen.length : 0;
  const kasten = (k, kopf, wert, gesperrt) => h("button", { type: "button", class: "kasten" + (was === k ? " aktiv" : ""), "data-kasten": k, "aria-pressed": String(was === k), disabled: gesperrt, onclick: () => { if (was !== k) wechsle(k, jetzt && jetzt.nr); } }, h("span", null, kopf), h("strong", null, wert));
  const kaesten = h("div", { class: "staffel-kaesten" },
    art ? h("div", { class: "kasten fest" }, h("span", null, "Staffel"), h("strong", null, art.nr > 1 ? "Staffel " + art.nr : "1 Staffel")) : kasten("staffeln", "Staffeln", staffeln.length ? mehrzahl(staffeln.length, "Staffel", "Staffeln") : "Anzahl wählen", false),
    kasten("folgen", art || !jetzt ? "Folgen" : "Folgen von Staffel " + jetzt.nr, zahlFolgen ? mehrzahl(zahlFolgen, "Folge", "Folgen") : jetzt ? "Anzahl wählen" : "–", !jetzt));
  const staffelReihe = (x) => { const w = x.st ? staffelWert(x.st) : null; return h("button", { type: "button", class: "staffel-zeile" + (x === jetzt ? " aktiv" : ""), "data-staffel": x.nr, onclick: () => wechsle("folgen", x.nr) },
    h("span", { class: "staffel-name" }, h("strong", null, "Staffel " + x.nr), h("span", null, [x.folgen.length ? mehrzahl(x.folgen.length, "Folge", "Folgen") : "Folgen noch offen", x.name].filter(Boolean).join(" · "))), h("span", { class: "wertung" }, stern(w)), h("span", { class: "pfeil", "aria-hidden": "true" }, "›")); };
  const staffelWahl = () => {
    const k = (ctx.folgenKatalog || {})[t.id] || [], min = Math.max(0, ...k.map((x) => x.nr), ...(s.staffeln || []).map((x) => x.nr));
    const wahl = anzahlWahl("Wie viele Staffeln?", echte.length ? echte[echte.length - 1].nr : 0, min, HOECHSTENS_STAFFELN, (n) => zaehle(() => { sichten.set(schluessel, { was: "staffeln", nr: jetzt && jetzt.nr <= n ? jetzt.nr : null }); setzeStaffelZahl(t, n); }));
    return [staffeln.length ? h("div", { class: "staffel-liste" }, staffeln.map(staffelReihe)) : null,
      laden === "laedt" ? null : k.length ? mehrDavon("staffeln", "Fehlt eine Staffel?", wahl) : wahl];
  };
  const inhalt = was === "staffeln" ? staffelWahl() : [art ? null : h("h4", { class: "staffel-kopf" }, "Staffel " + jetzt.nr + (jetzt.name ? " · " + jetzt.name : "")), art ? null : staffelTeil(jetzt), folgenListe(jetzt), art ? null : loeschen(jetzt)];

  const folgenBenotet = jetzt && art ? benotet(jetzt) : 0, staffelnBenotet = staffeln.filter((x) => x.st && staffelWert(x.st) !== null).length;
  const zusatz = art ? (folgenBenotet ? " (" + folgenBenotet + " bewertet, " + stern(folgenMittel(jetzt.st)) + ")" : "") : staffelnBenotet ? " (" + mehrzahl(staffelnBenotet, "Staffel", "Staffeln") + " bewertet)" : "";
  return h("details", { class: "staffeln-block", "data-block": schluessel, open: offen.has(schluessel), ontoggle: (e) => { if (e.target.classList.contains("staffeln-block")) e.target.open ? offen.add(schluessel) : offen.delete(schluessel); } },
    h("summary", null, "Staffeln & Folgen" + zusatz),
    // Nicht in der Kopfzeile: dort laege der Info-Knopf am Handy genau unter dem Daumen.
    ruhend, kaesten, h("p", { class: "hinweis staffel-hilfe" }, art ? "Tippe auf eine Folge zum Bewerten. " : !jetzt ? "Noch keine Staffeln. " : was === "staffeln" ? "Tippe auf eine Staffel. " : "Tippe zum Bewerten. ", info(art ? "Klappe eine Folge auf, um ihr Noten für Genres und Kategorien und eine Notiz zu geben. Der Durchschnitt der bewerteten Folgen und deine Noten oben zählen gleich viel. Hast du oben „Allgemein“ gewählt, gilt nur diese eine Note."
      : "Links wählst du die Staffel, rechts stehen ihre Folgen. Jede Staffel und jede Folge kannst du einzeln bewerten. Deine Noten oben und jede bewertete Staffel zählen gleich viel. Hast du oben „Allgemein“ gewählt, gilt nur diese eine Note.")),
    stand, fehler, inhalt.flat());
}
