import { statusVon } from "../status.js";
import { laufendeVon, schliesseAb } from "../laufend.js";
import { statusBox, statusWahl } from "./fortschritt.js";
import { h, info, beiEnter } from "./dom.js";
import { gleiter } from "./regler.js";
import { artWahl, artInfo, artHinweis, allgemeinZeile, zuletztAllgemein } from "./bewertungsart.js";
import { auswahlKopf } from "./wahlliste.js";
import { artName } from "../arten.js";
import { GESAMT, hatGesamt, stelleUm, woraus, newSichtung, setPunkt, durchschnitt, gesamtWertung, aendereTitel, datumText, heuteLokal, punkteMittel } from "../model.js";
import { nutzen, sichere, sichereGenre, genreEintraege, istGenreId, kategorieName as nameVon } from "../categories.js";
import { formatWertung } from "../sortierung.js";
import { bildWahl } from "./bildwahl.js";
import { entwurfAnbinden, VERWERFEN } from "./entwurf-ui.js";
import { speichereEntwurf } from "../entwurf.js";
import { diktierKnopf } from "./diktat.js";
import { findeEntwurf } from "../entwurf.js";
import { staffelBlock, hatFolgen, oeffneFolge, oeffneBlock, vergissAuswahl } from "./staffeln.js";
import { folgenArt, gleicheTeilAn } from "../gruppen.js";
import { reiheHinweis, ordnerWahl } from "./reihe.js";
import { loescheTitel, loescheSichtung } from "../rueckgaengig.js";
import { zeigeRueckgaengig } from "./rueckgaengig.js";
import { titelBild } from "./titelbild.js";
import { merkeEigeneWahl } from "./bildsuche.js";
import { symbol } from "./symbole.js";
import { vorgemerkteVon, setzeVorgemerkt } from "../uebernehmen.js";
import { genreWahl } from "./genrewahl.js";
import { kategorienWahl } from "./kategorienwahl.js";
import { normalisiereGenres, genresVon, eigenesGenreHinzufuegen, eigenesGenreEntfernen } from "../genres.js";

const kategorieName = (bib, id) => nameVon(bib.zustand.kategorien, id);
const noten = (n) => n + (n === 1 ? " Note" : " Noten");
// Noten einer Bewertung nach Bereich getrennt (ohne allgemeine Note): {genres, kategorien}, je {id: Note}
function bereiche(bib, punkte) {
  const aus = { genres: {}, kategorien: {} };
  for (const [id, w] of Object.entries(punkte)) if (id !== GESAMT) aus[istGenreId(bib.zustand.kategorien, id) ? "genres" : "kategorien"][id] = w;
  return aus;
}
const schnittText = (punkte) => { const w = punkteMittel(punkte); return w === null ? "" : "★ " + formatWertung(w); };

// Neutrale Namen, passend zur wievielten Bewertung es ist, dazu die bisher benutzten.
const ZAHLWORT = ["Erste", "Zweite", "Dritte", "Vierte", "Fünfte"];
function namenVorschlaege(bib, t, alt) {
  const n = alt ? t.sichtungen.indexOf(alt) : t.sichtungen.length, alle = new Set([(ZAHLWORT[n] || n + 1 + ".") + " Bewertung"].concat(n > 0 ? ["Nochmal geschaut"] : []));
  for (const x of Object.values(bib.zustand.titel)) for (const s of x.sichtungen) if (s.name) alle.add(s.name);
  return [...alle];
}

function sprachVorschlaege(bib, t) {
  const alle = new Set(t.sprachen.concat(["Deutsch", "Englisch"]));
  for (const x of Object.values(bib.zustand.titel)) for (const s of x.sichtungen) { if (s.ton) alle.add(s.ton); if (s.untertitel) alle.add(s.untertitel); }
  return [...alle];
}

function sichtungsFormular(ctx, t, alt, fertig, genreAendern) {
  const { bib } = ctx;
  const punkte = Object.assign({}, alt ? alt.punkte : {});
  const abschluss = !!alt && statusVon(t) !== "schaut" && laufendeVon(t) === alt; // waehrend des Schauens angefangen, jetzt kommt das Ganze
  // Allgemein (eine Note) oder einzelne Punkte: gemerkt wird beides, es zaehlt nur eine Seite. art.ruht = gemerkte allgemeine Note.
  const startArt = () => ({ ruht: alt ? alt.ruht : undefined, allgemein: alt && !(abschluss && !Object.keys(alt.punkte).length) ? hatGesamt(alt) : zuletztAllgemein() });
  let art = startArt();
  const fehler = h("p", { class: "hinweis fehler", role: "alert" });
  const name = h("input", { type: "text", maxlength: 40, value: alt ? (alt.name || "") : "", "aria-label": "Name der Bewertung", placeholder: "z. B. Erste Bewertung" });
  // Vorschlaege als eigene Knoepfe statt <datalist>: das Browser-Auswahlfenster hielt das Feld "fest" und holte den Fokus zurueck.
  const vorschlaege = (feld, liste) => {
    const ein = [...new Set(liste)].filter(Boolean).slice(0, 8);
    return ein.length ? h("div", { class: "chips vorschlaege" }, ein.map((v) => h("button", { type: "button", class: "chip klein", onclick: () => { feld.value = v; feld.dispatchEvent(new Event("input", { bubbles: true })); } }, v))) : null;
  };
  const ton = h("input", { type: "text", maxlength: 40, value: alt && (alt.ton || !abschluss) ? alt.ton : (t.sprachen[0] || bib.zustand.einstellungen.standardTon || ""), "aria-label": "Ton-Sprache", placeholder: "z. B. Deutsch" });
  const untertitel = h("input", { type: "text", maxlength: 40, value: alt ? alt.untertitel : "", "aria-label": "Untertitel", placeholder: "keine" });
  const datum = h("input", { type: "date", value: alt && !abschluss ? alt.datum : heuteLokal(), "aria-label": "Gesehen am" });
  const notiz = h("textarea", { rows: 4, maxlength: 5000, "aria-label": "Notiz", placeholder: "Deine Notiz…" }, alt ? alt.notiz : "");
  // Kategorien: Regler nur fuer gewaehlte, bei einer vorhandenen Bewertung sind das die benoteten. Genres: ein Regler je Genre des Titels, benoten ist freiwillig.
  let genres = genreEintraege(bib.zustand.kategorien, genresVon(t));
  const istGenre = (id) => genres.some((g) => g.id === id) || istGenreId(bib.zustand.kategorien, id);
  const nurKategorien = (ids) => [...new Set(ids)].filter((id) => id !== GESAMT && !istGenre(id));
  // Aus einem fremden Profil uebernommene Kategorien stehen als leerer Regler bereit.
  const bereit = () => vorgemerkteVon(bib.zustand, t);
  let gewaehlt = nurKategorien(Object.keys(punkte).concat(bereit()));
  let aktualisiere = () => {};
  // Staffeln und Folgen werden im Formular mitbearbeitet (Kopie: "Abbrechen" verwirft sie, "Speichern" uebernimmt sie).
  const serie = t.art === "serie" || t.art === "anime";
  const altStaffeln = () => structuredClone((alt && alt.staffeln) || []);
  const arbeit = { id: "form:" + t.id + ":" + (alt ? alt.id : "neu"), staffeln: altStaffeln() };
  const staffelPlatz = h("div", { class: "form-staffeln" });
  let geaendert = () => {};
  const zeichneStaffeln = () => { if (serie) staffelPlatz.replaceChildren(...[staffelBlock(ctx, t, arbeit, { gewaehlt: () => gewaehlt, ueberstimmt: () => GESAMT in punkte, neuZeichnen: () => { zeichneStaffeln(); aktualisiere(); geaendert(); } })].filter(Boolean)); };
  if (arbeit.staffeln.length) oeffneBlock(arbeit.id); // sonst zugeklappt, das haelt das Formular kurz
  zeichneStaffeln();

  const reihenPlatz = h("div", { class: "punkte" }), genrePlatz = h("div", { class: "punkte" }), gesamtPlatz = h("div", { class: "punkte" }), artText = h("p", { class: "hinweis art-hinweis", role: "status" });
  const genreSchnitt = h("span", { class: "bereich-schnitt" }), kategorieSchnitt = h("span", { class: "bereich-schnitt" });
  const punktReihe = (id) => {
    const eintrag = bib.zustand.kategorien.find((c) => c.id === id), genre = istGenre(id), katName = ((genre && genres.find((g) => g.id === id)) || {}).name || kategorieName(bib, id);
    const zusatz = eintrag && eintrag.aktiv === false ? " (entfernt)" : "";
    const wert = h("output", { class: "punktwert" }, id in punkte ? String(punkte[id]) : "–");
    const regler = h("input", { type: "range", min: 0, max: 10, step: 1, value: id in punkte ? punkte[id] : 5, class: id in punkte ? "" : "ungesetzt", "aria-label": katName });
    const setze = () => { punkte[id] = Number(regler.value); regler.classList.remove("ungesetzt"); wert.textContent = regler.value; if (genre) weg.style.visibility = ""; aktualisiere(); };
    regler.addEventListener("input", setze);
    regler.addEventListener("change", setze);
    // Kategorie: × nimmt sie aus der Bewertung. Genre: × entfernt nur die Note, das Genre gehoert ja zum Titel.
    const weg = h("button", { type: "button", class: "link", "aria-label": (genre ? "Note entfernen: " : "Kategorie entfernen: ") + katName, style: genre && !(id in punkte) ? "visibility:hidden" : false,
      onclick: () => { if (genre) { delete punkte[id]; zeichneGenres(); aktualisiere(); geaendert(); } else { waehle(id, false); wahl.zeichne(); } } }, "×");
    return h("div", { class: "punktzeile", "data-kategorie": id }, h("span", { class: "kat" }, katName + zusatz), gleiter(regler), wert, weg);
  };
  const zeichneGenres = () => {
    const ids = [...new Set(genres.map((g) => g.id).concat(Object.keys(punkte).filter((id) => id !== GESAMT && istGenre(id))))];
    genrePlatz.replaceChildren(...(ids.length ? ids.map(punktReihe) : [h("p", { class: "hinweis" }, "Dieser Titel hat noch keine Genres. Wähle oben aus, was passt.")]));
  };
  // Waehlt eine Kategorie aus oder ab; die Note verschwindet beim Abwaehlen mit.
  const waehle = (id, an) => {
    if (an && !gewaehlt.includes(id)) { gewaehlt.push(id); reihenPlatz.append(punktReihe(id)); }
    if (!an) { gewaehlt = gewaehlt.filter((x) => x !== id); delete punkte[id]; const r = [...reihenPlatz.children].find((x) => x.dataset.kategorie === id); if (r) r.remove(); }
    zeichneStaffeln(); aktualisiere(); geaendert();
  };
  // Zeigt nur die gewaehlte Seite.
  const einzeln = []; // Ueberschriften, Auswahllisten und Regler fuer Genres und Kategorien
  const zeichneGesamt = () => {
    artKnoepfe.zeige(art.allgemein);
    for (const e of einzeln) e.hidden = art.allgemein;
    gesamtPlatz.replaceChildren(...(art.allgemein ? [allgemeinZeile({ wert: punkte[GESAMT],
      beiEingabe: (w) => { const neu = !(GESAMT in punkte); punkte[GESAMT] = w; if (neu) zeichneStaffeln(); aktualisiere(); },
      weg: () => { delete punkte[GESAMT]; zeichneGesamt(); zeichneStaffeln(); aktualisiere(); geaendert(); } })] : []));
  };
  const artKnoepfe = artWahl((an) => {
    if (an === art.allgemein) return;
    const o = { punkte, ruht: art.ruht }; stelleUm(o, an);
    art = { ruht: o.ruht, allgemein: an };
    zeichneGesamt(); zeichneStaffeln(); aktualisiere(); geaendert();
  });
  const zeichnePunkte = () => { reihenPlatz.replaceChildren(...gewaehlt.map(punktReihe)); zeichneGenres(); zeichneGesamt(); aktualisiere(); };
  const wahl = kategorienWahl({ ctx, art: t.art, hat: () => gewaehlt, umschalten: waehle, beiNamen: () => zeichnePunkte() });
  const wahlAuf = h("details", { class: "genre-auswahl kategorie-auswahl", open: true }, auswahlKopf("Kategorien"), wahl);

  // Aendert die Genres des Titels, genau wie die Genre-Zeile oben beim Namen.
  const genreListe = genreWahl({ art: t.art, titel: bib.zustand.titel, hat: () => genresVon(t), fest: () => normalisiereGenres(t.genres), umschalten: (g, an) => genreAendern((x) => (an ? eigenesGenreHinzufuegen(x, g) : eigenesGenreEntfernen(x, g))) });
  const genreAuf = h("details", { class: "genre-auswahl form-genres", open: true }, auswahlKopf("Genres"), genreListe);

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
      for (const st of s.staffeln || []) for (const x of [st, ...st.folgen]) for (const id of Object.keys(x.punkte)) bib.zustand.kategorien = sichere(bib.zustand.kategorien, id);
      s.punkte = {};
      if (art.ruht === undefined) delete s.ruht; else s.ruht = art.ruht;
      for (const [id, w] of Object.entries(punkte)) {
        setPunkt(s, id, w);
        const genre = genres.find((g) => g.id === id);
        if (genre) bib.zustand.kategorien = sichereGenre(bib.zustand.kategorien, genre);
        bib.zustand.kategorien = sichere(bib.zustand.kategorien, id);
        if (!(id in vorher)) bib.zustand.kategorien = nutzen(bib.zustand.kategorien, id);
      }
      if (da.vorgemerkt) setzeVorgemerkt(da, bereit().filter((id) => gewaehlt.includes(id) && !(id in punkte)));
      if (statusVon(da) !== "schaut") schliesseAb(s); else if (!alt && !laufendeVon(da)) s.laufend = true;
      if (!alt) bib.sichtungHinzufuegen(t.id, s);
      await ctx.speichern();
      await entwurf.fertig(); vergissAuswahl(arbeit.id);
      fertig(alt ? alt.id : s.id);
    } catch (err) { fehler.textContent = err.message; }
  }
  const zaehler = h("p", { class: "zaehler", "aria-live": "polite" });
  // Sagt immer, welche Wertung gerade herauskommt und woraus sie entsteht.
  aktualisiere = () => {
    const b = { genres: {}, kategorien: {} };
    for (const [id, w] of Object.entries(punkte)) if (id !== GESAMT) b[istGenre(id) ? "genres" : "kategorien"][id] = w;
    genreSchnitt.textContent = schnittText(b.genres); kategorieSchnitt.textContent = schnittText(b.kategorien);
    const n = Object.keys(b.genres).length + Object.keys(b.kategorien).length, offen = gewaehlt.filter((id) => !(id in punkte)).length;
    const w = durchschnitt({ punkte, staffeln: arbeit.staffeln }), staffeln = durchschnitt({ punkte: {}, staffeln: arbeit.staffeln }) !== null;
    artText.textContent = artHinweis({ punkte, ruht: art.ruht }, art.allgemein, staffeln);
    zaehler.textContent = [GESAMT in punkte ? "★ " + punkte[GESAMT] + " – deine allgemeine Note."
      : art.allgemein && w === null ? "Bewege den Regler, um eine Note zu geben."
      : w !== null ? "★ " + formatWertung(w) + " – Mittelwert aus " + [n ? noten(n) : null, staffeln ? "deinen Staffeln und Folgen" : null].filter(Boolean).join(" und ") + "."
      : gewaehlt.length || genres.length ? "Bewege einen Regler, um eine Note zu geben." : "Noch nichts benotet. Such dir oben bei den Kategorien aus, was du benoten möchtest, zum Beispiel „Story“.",
    offen && w !== null && !art.allgemein ? (offen === 1 ? "Eine gewählte Kategorie hat" : offen + " gewählte Kategorien haben") + " noch keine Note und " + (offen === 1 ? "zählt" : "zählen") + " nicht mit." : null].filter(Boolean).join(" ");
  };
  einzeln.push(h("h4", { class: "bereich" }, "Genres – was ist es? ", info("Genres sagen, was ein Titel ist, zum Beispiel „Drama“ oder „Isekai“. Wenn du magst, benotest du auch, wie gut er darin ist. Was keine Note hat, zählt nicht mit."), genreSchnitt), genreAuf, genrePlatz,
    h("h4", { class: "bereich" }, "Kategorien – wie gut ist es? ", info("Wie gut ist zum Beispiel die „Story“ oder die „Musik“? Benote nur, was du möchtest. Alle Noten aus Genres und Kategorien zählen zusammen und gleich viel."), kategorieSchnitt), wahlAuf, reihenPlatz);
  zeichnePunkte();
  const mikro = diktierKnopf(ctx, notiz, fehler);
  const banner = h("p", { class: "hinweis", "aria-live": "polite" });
  let entwurf = { fertig: async () => {} };
  const formular = h("form", { class: "formular sichtung-form", onsubmit: speichern },
    h("h3", null, abschluss ? "Jetzt das Ganze bewerten" : alt ? "Bewertung bearbeiten" : "Neue Bewertung"), banner,
    abschluss ? h("p", { class: "hinweis" }, "Deine Noten von unterwegs sind schon drin. Hier machst du die Bewertung fertig.") : null,
    h("label", null, "Gesehen am", datum),
    h("label", null, h("span", { class: "labelkopf" }, "Name der Bewertung ", info("Damit unterscheidest du mehrere Bewertungen desselben Titels, zum Beispiel „Erste Bewertung“ und „Nochmal geschaut“. Der Name steht über der Bewertung. Du kannst das Feld auch leer lassen.")), name), vorschlaege(name, namenVorschlaege(bib, t, alt)),
    h("label", null, "Ton-Sprache", ton), vorschlaege(ton, sprachVorschlaege(bib, t)), h("label", null, "Untertitel", untertitel), vorschlaege(untertitel, sprachVorschlaege(bib, t)),
    h("h4", { class: "bereich" }, "Wie bewerten? ", artInfo()), artKnoepfe, artText, gesamtPlatz, einzeln, zaehler,
    h("label", null, "Notiz", notiz), mikro,
    serie ? staffelPlatz : null,
    fehler,
    h("div", { class: "zeile form-knoepfe" }, h("button", { class: "haupt", type: "submit" }, "Speichern"), h("button", { type: "button", class: "sekundaer", onclick: async () => {
      const wert = { ...hole(), allgemein: art.allgemein, gewaehlt: gewaehlt.slice(), bereit: bereit() }, neu = inhalt() !== anfang;
      if (neu && !confirm(VERWERFEN)) return;
      await entwurf.fertig(); vergissAuswahl(arbeit.id);
      if (neu) ctx.verlauf.tat("Eingaben bei „" + t.titel + "“ verworfen", async () => { // zurueck: Entwurf wieder ablegen und das Formular oeffnen
        await speichereEntwurf(ctx.adapter, entwurfKey, wert).catch(() => {});
        ctx.bearbeiten = { titel: t.id, was: alt ? alt.id : "neu", zumFormular: ".sichtung-form" };
        const ziel = "#/titel/" + encodeURIComponent(t.id);
        if (location.hash === ziel) ctx.neu(); else ctx.gehe(ziel);
      });
      fertig();
    } }, "Abbrechen")));
  geaendert = () => formular.dispatchEvent(new Event("change"));
  // Enter in den Nummernfeldern soll nicht das ganze Formular abschicken.
  formular.addEventListener("keydown", (e) => { if (e.key === "Enter" && e.target.closest(".form-staffeln") && e.target.tagName === "INPUT") e.preventDefault(); });
  const hole = () => ({ name: name.value, ton: ton.value, untertitel: untertitel.value, datum: datum.value, notiz: notiz.value, punkte: Object.assign({}, punkte), ruht: art.ruht, staffeln: structuredClone(arbeit.staffeln || []) });
  // Nur nachfragen, wenn wirklich etwas anders ist (Reihenfolge der Noten und Kategorien ohne Note zaehlen nicht).
  const inhalt = () => { const w = hole(); return JSON.stringify({ ...w, punkte: Object.entries(w.punkte).sort(([a], [b]) => (a < b ? -1 : 1)) }); }, anfang = inhalt();
  // Entwuerfe bis 0.12.3 kennen "gewaehlt" nicht: dort sind es die benoteten Kategorien.
  const uebernimm = (neu, auswahl, zurueck) => {
    for (const id of Object.keys(punkte)) delete punkte[id];
    Object.assign(punkte, neu);
    gewaehlt = nurKategorien((Array.isArray(auswahl) ? auswahl : []).concat(Object.keys(punkte)));
    zeichnePunkte(); zeichneStaffeln(); wahl.zeichne();
  };
  // Wurden oben Genres geaendert, waehrend das Formular offen ist: Regler dazu oder weg.
  formular.genresNeu = () => { genres = genreEintraege(bib.zustand.kategorien, genresVon(t)); zeichneGenres(); genreListe.zeichne(); zeichneStaffeln(); aktualisiere(); };
  // Nur in Folgen benotete eigene Genres: ihr Name reist im Entwurf mit, in der Bibliothek steht er erst nach dem Speichern.
  const genreNamen = () => { const ids = new Set((arbeit.staffeln || []).flatMap((st) => [st, ...st.folgen]).flatMap((x) => Object.keys(x.punkte))); return bib.zustand.kategorien.filter((c) => c.genre && ids.has(c.id)).map(({ id, name }) => ({ id, name })); };
  const entwurfKey = "sichtung:" + t.id + ":" + (alt ? alt.id : "neu");
  entwurf = entwurfAnbinden({ ctx, key: entwurfKey, form: formular, banner,
    beschreibe: (a, b) => {
      if (a.allgemein !== b.allgemein) return b.allgemein ? "Auf „Allgemein“ umgeschaltet" : "Auf „Einzelne Punkte“ umgeschaltet";
      const weg = a.gewaehlt.find((id) => !b.gewaehlt.includes(id)), dazu = b.gewaehlt.find((id) => !a.gewaehlt.includes(id));
      const name_ = (id) => "„" + ((genres.find((g) => g.id === id) || {}).name || kategorieName(bib, id)) + "“";
      if (weg) return name_(weg) + " abgewählt";
      if (dazu) return name_(dazu) + " ausgewählt";
      const note = [...new Set([...Object.keys(a.punkte), ...Object.keys(b.punkte)])].find((id) => a.punkte[id] !== b.punkte[id]);
      if (note) return note === GESAMT ? "Allgemeine Note" : "Note für " + name_(note);
      const feld = [["notiz", "Notiz"], ["datum", "Datum"], ["ton", "Ton-Sprache"], ["untertitel", "Untertitel"], ["name", "Name der Bewertung"]].find(([k]) => a[k] !== b[k]);
      return feld ? feld[1] : "Folgen";
    },
    hole: () => ({ ...hole(), allgemein: art.allgemein, gewaehlt: gewaehlt.slice(), bereit: bereit(), genreNamen: genreNamen() }),
    setze: (w, zurueck) => { art = { ruht: Number.isInteger(w.ruht) ? w.ruht : undefined, allgemein: typeof w.allgemein === "boolean" ? w.allgemein : hatGesamt(w) }; for (const g of Array.isArray(w.genreNamen) ? w.genreNamen : []) bib.zustand.kategorien = sichereGenre(bib.zustand.kategorien, g); if (w.staffeln) { arbeit.staffeln = structuredClone(w.staffeln); if (arbeit.staffeln.length) oeffneBlock(arbeit.id); zeichneStaffeln(); } name.value = w.name || ""; ton.value = w.ton || ""; untertitel.value = w.untertitel || ""; if (w.datum) datum.value = w.datum; notiz.value = w.notiz || ""; uebernimm(w.punkte, (w.gewaehlt || []).concat(bereit().filter((id) => !(w.bereit || []).includes(id))), zurueck); }, // dazu, was erst nach diesem Entwurf uebernommen wurde
    leer: () => { art = startArt(); arbeit.staffeln = altStaffeln(); zeichneStaffeln(); name.value = alt ? (alt.name || "") : ""; ton.value = alt ? alt.ton : (t.sprachen[0] || bib.zustand.einstellungen.standardTon || ""); untertitel.value = alt ? alt.untertitel : ""; notiz.value = alt ? alt.notiz : ""; uebernimm(alt && alt.punkte, bereit()); } });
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
  if (aktion === "fertig") { const l = laufendeVon(t); st.was = l ? l.id : "neu"; st.zumFormular = ".sichtung-form"; }
  if (aktion === "sichtung") { st.was = "neu"; st.zumFormular = ".sichtung-form"; }
  // Angeschaut, aber noch ohne Bewertung: die erste ist gleich offen (st.vonSelbst), bis man sie abbricht (st.zu). Weitere nur ueber den Knopf.
  if (!t.sichtungen.length && statusVon(t) === "gesehen") { if (!st.was && !st.zu) st.was = "neu"; st.vonSelbst = st.was === "neu"; }
  else if (st.vonSelbst) { st.vonSelbst = false; if (st.was === "neu") st.was = null; } // inzwischen bewertet oder Status geaendert (auch durch Rueckgaengig)
  if (aktion === "bild") { st.bildOffen = true; setTimeout(() => { const b = root.querySelector(".bild-aendern"); if (b) b.scrollIntoView({ block: "start" }); }, 0); }
  if (aktion) history.replaceState(null, "", "#/titel/" + encodeURIComponent(id));

  async function bildAendern(neu) { await merkeEigeneWahl(ctx, t.id, neu); t.bild = neu; await ctx.speichern(); }
  const gesamt = gesamtWertung(t);
  const herz = h("button", { type: "button", class: "chip herz-knopf" + (t.favorit ? " aktiv" : ""), "aria-pressed": String(!!t.favorit), onclick: async () => { if (t.favorit) delete t.favorit; else t.favorit = true; try { await ctx.speichern(); } catch (_) { /* Alarm erscheint oben */ } herz.classList.toggle("aktiv", !!t.favorit); herz.setAttribute("aria-pressed", String(!!t.favorit)); } }, symbol("herz"), "Favorit");
  // Genres stehen als Zeile beim Namen; ein Tipp oeffnet darunter die Auswahl (auch ohne Bewertung, z. B. auf der Merkliste).
  const genreZeile = h("button", { type: "button", class: "link genre-zeile", onclick: () => { st.genreOffen = !st.genreOffen; zeigeGenreAuswahl(); } });
  const kopf = h("div", { class: "profil-kopf" },
    titelBild(t),
    h("div", null, h("h2", null, t.titel), h("p", null, [artName(bib.zustand.arten, t.art), t.jahr, t.sprachen.join(", ")].filter(Boolean).join(" · ")),
      genreZeile, t.titelAlt.length ? h("p", { class: "alt" }, t.titelAlt.join(" · ")) : null,
      h("p", { class: "gesamt" }, gesamt !== null ? "★ " + formatWertung(gesamt) + " (" + woraus(t) + ")" : "noch nicht bewertet"), herz));

  const notenListe = (name, punkte) => (Object.keys(punkte).length ? h("div", { class: "noten-bereich" }, h("strong", null, name, h("span", { class: "bereich-schnitt" }, schnittText(punkte))),
    h("ul", { class: "punkte-liste" }, Object.entries(punkte).map(([k, w]) => h("li", null, kategorieName(bib, k) + ": " + w + "/10")))) : null);
  // Solange man schaut, bewertet man nur Folgen und Staffeln; das Ganze kommt mit "Fertig". Es gibt dafuer genau eine Bewertung,
  // sie entsteht mit der ersten Note (vorher liegt sie nur in ctx.laufendNeu).
  const schaut = statusVon(t) === "schaut", laufend = schaut ? laufendeVon(t) : null;
  const entwurfVon = () => { const n = ctx.laufendNeu; if (n && n.titel === t.id && !t.sichtungen.includes(n.s)) return n.s; const s = newSichtung({ ton: t.sprachen[0] || bib.zustand.einstellungen.standardTon || "" }); s.laufend = true; ctx.laufendNeu = { titel: t.id, s }; return s; };
  const unterwegs = schaut && hatFolgen(ctx, t, laufend) ? laufend || entwurfVon() : null;
  function unterwegsKarte(s) {
    const n = (t.fortschritt && t.fortschritt.folge) || 1, d = durchschnitt(s), neu = !t.sichtungen.includes(s), pfad = location.hash;
    return h("article", { class: "sichtung unterwegs", "data-sichtung": s.id },
      h("header", null, h("strong", null, "Zwischendurch bewerten ", info("Solange du schaust, bewertest du einzelne Folgen oder eine Staffel. Das Ganze bewertest du am Ende mit „Fertig – jetzt bewerten“, deine Noten von hier sind dann schon drin.")), d !== null ? h("span", { class: "wertung" }, "bisher ★ " + formatWertung(d)) : null),
      h("button", { type: "button", class: "haupt", onclick: async (e) => { e.target.disabled = true; const fid = await oeffneFolge(ctx, t, s, n); if (location.hash !== pfad) return; st.zumFormular = "[data-folge=" + JSON.stringify(fid) + "]"; ctx.neu(); } }, "Folge " + n + " bewerten"),
      staffelBlock(ctx, t, s, { beiFilm: () => ctx.neu(), vorAnlegen: () => {
        if (t.sichtungen.includes(s)) return;
        t.sichtungen.push(s); ctx.laufendNeu = null;
        setTimeout(() => ctx.speichern().catch(() => { /* Alarm erscheint oben */ }), 0); // sonst faende eine gerade getippte Notiz nach einem Absturz ihre Bewertung nicht
      } }),
      neu ? null : h("div", { class: "zeile" }, h("button", { class: "link", onclick: () => loescheBewertung(s) }, "Löschen")));
  }
  const loescheBewertung = async (s) => { if (confirm("Diese Bewertung löschen?")) { loescheSichtung(bib.zustand, t.id, s.id); st.zu = true; await ctx.speichern(); ctx.neu(); zeigeRueckgaengig(ctx, "Bewertung gelöscht."); } };
  function zeichneSichtungen() {
    const liste = h("div", { class: "sichtungen" });
    for (const s of t.sichtungen) {
      if (st.was === s.id) { liste.append(sichtungsFormular(ctx, t, s, (gespeichert) => { st.was = null; st.scrolleZu = gespeichert || null; ctx.neu(); }, (fn) => genreAendern(fn))); continue; }
      if (s === unterwegs) continue;
      const d = durchschnitt(s);
      liste.append(h("article", { class: "sichtung", "data-sichtung": s.id },
        h("header", null, h("strong", null, [s.name || null, s.ton || "Sprache offen", s.untertitel ? "Untertitel: " + s.untertitel : null].filter(Boolean).join(" · ")), h("span", { class: "wertung", title: hatGesamt(s) ? "allgemein bewertet" : "Mittelwert aus " + noten(Object.keys(s.punkte).length) + ((s.staffeln || []).length ? (folgenArt(bib.zustand, t, s.staffeln) ? " und deinen Folgen" : " und " + s.staffeln.length + (s.staffeln.length === 1 ? " Staffel" : " Staffeln")) : "") }, d !== null ? "★ " + formatWertung(d) + (Object.keys(s.punkte).length && !hatGesamt(s) ? " (" + Object.keys(s.punkte).length + ")" : "") : "unbewertet"), h("span", { class: "alt" }, datumText(s.datum))),
        hatGesamt(s) ? h("p", { class: "allgemein-note" }, "Allgemein bewertet: " + s.punkte[GESAMT] + "/10")
          : [notenListe("Genres", bereiche(bib, s.punkte).genres), notenListe("Kategorien", bereiche(bib, s.punkte).kategorien)],
        s.notiz ? h("p", { class: "notiz" }, s.notiz) : null,
        t.art === "serie" || t.art === "anime" ? staffelBlock(ctx, t, s) : null,
        h("div", { class: "zeile" },
          h("button", { class: "sekundaer", onclick: () => { st.was = s.id; st.zumFormular = ".sichtung-form"; ctx.neu(); } }, "Bearbeiten"),
          h("button", { class: "link", onclick: () => loescheBewertung(s) }, "Löschen"))));
    }
    if (unterwegs && st.was !== unterwegs.id) liste.prepend(unterwegsKarte(unterwegs));
    return liste;
  }

  const wartet = vorgemerkteVon(bib.zustand, t).map((id) => kategorieName(bib, id));
  if (!st.was && wartet.length) platz.append(h("p", { class: "hinweis vorgemerkt" }, "Noch ohne Note: " + wartet.join(", ") + ". Beim Bewerten stehen die Regler bereit."));
  platz.append(st.was === "neu" ? sichtungsFormular(ctx, t, null, (gespeichert) => { st.was = null; st.zu = !gespeichert; st.scrolleZu = gespeichert || null; ctx.neu(); }, (fn) => genreAendern(fn)) : unterwegs || laufend ? "" : h("button", { class: "haupt", onclick: () => { st.was = "neu"; st.zumFormular = ".sichtung-form"; ctx.neu(); } }, schaut ? "Schon mal bewerten" : "+ Neue Bewertung"));
  const quellGenres = normalisiereGenres(t.genres);
  const genreAendern = async (fn) => { t.eigeneGenres = fn(t).eigeneGenres; zeichneGenres(); obereListe.zeichne(); const f = root.querySelector(".sichtung-form"); if (f) f.genresNeu(); await ctx.speichern(); };
  const obereListe = genreWahl({ art: t.art, hat: () => genresVon(t), fest: () => quellGenres, titel: bib.zustand.titel,
    umschalten: (g, an) => genreAendern((x) => (an ? eigenesGenreHinzufuegen(x, g) : eigenesGenreEntfernen(x, g))) });
  const genreBlock = h("section", { class: "genres-block", "aria-label": "Genres wählen" }, obereListe);
  function zeichneGenres() { genreZeile.replaceChildren(genresVon(t).join(" · ") || "Genres wählen", h("span", { class: "pfeil", "aria-hidden": "true" }, st.genreOffen ? " ▴" : " ▾")); }
  function zeigeGenreAuswahl() { genreBlock.hidden = !st.genreOffen; genreZeile.setAttribute("aria-expanded", String(!!st.genreOffen)); genreZeile.title = "Genres ändern"; zeichneGenres(); }
  zeigeGenreAuswahl();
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
  if (st.zumFormular) { const ziel = st.zumFormular; st.zumFormular = null; setTimeout(() => { const f = root.querySelector(ziel); if (f) f.scrollIntoView({ block: "start" }); }, 0); }
  if (st.scrolleZu) { const z = st.scrolleZu; st.scrolleZu = null; setTimeout(() => { const el = root.querySelector('[data-sichtung="' + CSS.escape(z) + '"]'); if (el) el.scrollIntoView({ block: "center", behavior: "smooth" }); }, 0); }
  root.append(...[
    t.gruppe && (bib.zustand.gruppen || {})[t.gruppe] ? h("a", { href: "#/ordner/" + encodeURIComponent(t.gruppe), class: "zurueck" }, "← " + bib.zustand.gruppen[t.gruppe].name) : h("a", { href: "#/", class: "zurueck" }, "← Bibliothek"),
    vorhanden ? h("p", { class: "hinweis" }, "Dieser Titel ist schon in deiner Bibliothek.") : null,
    kopf, genreBlock, statusBox(ctx, t),
    h("section", { class: "kategorien-block" }, t.sichtungen.length ? h("h3", null, t.sichtungen.length === 1 ? "Deine Bewertung" : "Deine Bewertungen") : null,
      t.sichtungen.length || st.was || unterwegs ? null : h("p", { class: "leer" }, "Noch keine Bewertung."),
      zeichneSichtungen(), platz),
    reiheHinweis(ctx, t),
    h("h3", null, "Titel verwalten"), statusWahl(ctx, t), ordnerWahl(ctx, t), bildDetails, titelDetails,
    h("p", null, h("button", { class: "link gefahr", onclick: async () => { if (confirm("„" + t.titel + "“ mit allen Bewertungen löschen?")) { loescheTitel(bib.zustand, t.id); await ctx.speichern(); ctx.gehe("#/"); zeigeRueckgaengig(ctx, "„" + t.titel + "“ gelöscht."); } } }, "Titel löschen")),
  ].filter(Boolean));
}
