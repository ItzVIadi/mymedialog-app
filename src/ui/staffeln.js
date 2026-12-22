import { h, info, klickZaehlt, beiEnter } from "./dom.js";
import { setPunkt, staffelFinden, folgeFinden, staffelEntfernen, staffelWert, durchschnitt, punkteMittel, folgenMittel, GESAMT } from "../model.js";
import { nutzen, sichere, istGenreId, kategorieName } from "../categories.js";
import { kategorienWahl } from "./kategorienwahl.js";
import { formatWertung } from "../sortierung.js";
import { ladeFolgen, kannFolgenLaden } from "../sources/folgen.js";
import { netzText } from "../sources/gemeinsam.js";
import { folgenArt } from "../gruppen.js";

const offen = new Set(); // geoeffnete Bloecke ueber Neuzeichnen hinweg: "sichtungId", "sichtungId:s1", "sichtungId:s1:f2", "sichtungId:s1:b"
export const oeffneBlock = (schluessel) => offen.add(schluessel);
const stern = (w) => (w !== null && w !== undefined ? "★ " + formatWertung(w) : "unbewertet");

// In Staffeln oder Folgen gewaehlte, noch nicht benotete Kategorien je Bewertung (nur solange die App offen ist).
const auswahlen = new Map();
const auswahlVon = (schluessel) => { if (!auswahlen.has(schluessel)) auswahlen.set(schluessel, new Set()); return auswahlen.get(schluessel); };
export const vergissAuswahl = (schluessel) => auswahlen.delete(schluessel);

// Kategorien, die in dieser Bewertung schon vorkommen: Sie stehen in jeder Staffel und Folge bereit. Fruehere Genres und Ausgeblendetes nur dort, wo sie benotet sind.
function gemeinsame(bib, s, gewaehlt) {
  const alle = [gewaehlt, Object.keys(s.punkte || {}), ...(s.staffeln || []).flatMap((st) => [st, ...st.folgen].map((x) => Object.keys(x.punkte)))].flat();
  return [...new Set(alle)].filter((id) => { const c = bib.zustand.kategorien.find((x) => x.id === id); return id !== GESAMT && !(c && c.aktiv === false) && !istGenreId(bib.zustand.kategorien, id); });
}

// Regler fuer die gewaehlten Kategorien eines Eintrags (Staffel oder Folge). `hole(anlegen)` liefert das Objekt mit `punkte`.
// `ort` ist der Schluessel in "offen"; darueber findet sich der Regler nach dem Neuzeichnen wieder. `bereit()` = Kategorien dieser Bewertung.
function punkteEditor(ctx, t, hole, speichere, ort, bereit, auswahl) {
  const { bib } = ctx;
  const name = (id) => kategorieName(bib.zustand.kategorien, id);
  const geaendert = async (id) => {
    const regler = () => [...document.querySelectorAll(".punkte")].filter((p) => p.dataset.ort === ort).flatMap((p) => [...p.querySelectorAll("input[type=range]")]).find((x) => x.getAttribute("aria-label") === name(id));
    const alt = regler(), fokus = alt && alt === document.activeElement;
    await speichere();
    const neu = regler();
    if (fokus && neu) neu.focus({ preventScroll: true }); // sonst kaeme man mit den Pfeiltasten nur einen Punkt weit
  };
  const punkte = () => (hole(false) || {}).punkte || {};
  const ids = () => [...new Set(bereit().concat([...auswahl], Object.keys(punkte())))];
  const waehle = async (id, an) => {
    if (an) { auswahl.add(id); zeichne(); return; }
    auswahl.delete(id);
    const o = hole(false);
    if (o && id in o.punkte) { delete o.punkte[id]; await geaendert(id); } else zeichne();
  };
  const reihe = (id) => {
    const jetzt = punkte(), hat = id in jetzt;
    const wert = h("output", { class: "punktwert" }, hat ? String(jetzt[id]) : "–");
    const regler = h("input", { type: "range", min: 0, max: 10, step: 1, value: hat ? jetzt[id] : 5, class: hat ? "" : "ungesetzt", "aria-label": name(id) });
    regler.addEventListener("input", () => { wert.textContent = regler.value; regler.classList.remove("ungesetzt"); });
    regler.addEventListener("change", async () => {
      const o = hole(true); const neu = !(id in o.punkte);
      setPunkt(o, id, Number(regler.value));
      bib.zustand.kategorien = sichere(bib.zustand.kategorien, id);
      if (neu) bib.zustand.kategorien = nutzen(bib.zustand.kategorien, id);
      await geaendert(id);
    });
    klickZaehlt(regler);
    // Ohne Note und nur aus der Bewertung uebernommen: hier gibt es nichts zu entfernen
    const weg = h("button", { type: "button", class: "link", "aria-label": "Note entfernen: " + name(id), style: hat || auswahl.has(id) ? false : "visibility:hidden", onclick: () => waehle(id, false) }, "×");
    return h("div", { class: "punktzeile" }, h("span", { class: "kat" }, name(id)), regler, wert, weg);
  };
  const mehr = ort + ":mehr", reihen = h("div", { class: "punkte" }), wahlPlatz = h("div");
  let liste = null;
  // Die Liste entsteht erst beim Aufklappen (lange Serien haben hunderte Folgen).
  const baueListe = () => { if (!liste) { liste = kategorienWahl({ ctx, art: t.art, hat: ids, fest: () => bereit().filter((id) => !(id in punkte()) && !auswahl.has(id)), umschalten: waehle, beiNamen: () => zeichne() }); wahlPlatz.append(liste); } };
  function zeichne() {
    const l = ids();
    reihen.replaceChildren(...(l.length ? l.map(reihe) : [h("p", { class: "hinweis" }, "Noch keine Kategorie gewählt.")]));
    if (liste) liste.zeichne();
  }
  zeichne();
  if (offen.has(mehr)) baueListe();
  return h("div", { class: "punkte", "data-ort": ort }, reihen,
    h("details", { class: "genre-auswahl", open: offen.has(mehr), ontoggle: (e) => { if (!e.target.classList.contains("genre-auswahl")) return; if (e.target.open) { offen.add(mehr); baueListe(); } else offen.delete(mehr); } }, h("summary", null, "Kategorien wählen"), wahlPlatz));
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
    if (el.contains(feld) && feld.matches("input")) { feld.addEventListener("blur", () => setTimeout(tausche, 0, stand), { once: true }); return; } // nicht beim Tippen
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
  const bereit = () => gemeinsame(bib, s, opts.gewaehlt ? opts.gewaehlt() : []), auswahl = auswahlVon(schluessel);
  const zeige = opts.neuZeichnen || (() => ctx.neu());
  const speichereUndZeige = opts.neuZeichnen ? async () => zeige() : async () => { fehler.textContent = ""; try { await ctx.speichern(); zeige(); } catch (e) { fehler.textContent = e.message; } };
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
      const fw = sf ? durchschnitt({ punkte: sf.punkte }) : null;
      const fname = (sf && sf.name) || (kf && kf.name) || "";
      const inhalt = h("div");
      const baue = () => { if (!inhalt.firstChild) inhalt.append(punkteEditor(ctx, t, (anlegen) => { if (!anlegen) return sf || null; return folgeFinden(staffelFinden(s, nr, true, k ? k.name : "Staffel " + nr), fnr, true, fname); }, speichereUndZeige, fid, bereit, auswahl)); };
      if (offen.has(fid)) baue();
      return h("details", { class: "folge", open: offen.has(fid), ontoggle: (e) => { if (e.target.open) { offen.add(fid); baue(); } else offen.delete(fid); } },
        h("summary", null, h("span", null, "Folge " + fnr + (fname ? " · " + fname : "")), h("span", { class: "wertung" }, stern(fw))),
        h("p", { class: "hinweis" }, sf && Object.keys(sf.punkte).length ? "Mittelwert aus " + Object.keys(sf.punkte).length + (Object.keys(sf.punkte).length === 1 ? " Note" : " Noten") : "Noch nichts bewertet."),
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
    const holeStaffel = (anlegen) => anlegen ? staffelFinden(s, nr, true, k ? k.name : "Staffel " + nr) : staffelFinden(s, nr, false);
    const folgen = folgenTeil(nr);
    return h("details", { class: "staffel", open: offen.has(sid), ontoggle: (e) => { if (e.target.dataset.sid === sid) e.target.open ? offen.add(sid) : offen.delete(sid); }, "data-sid": sid },
      h("summary", null, h("span", null, titel), h("span", { class: "wertung" }, stern(wert))),
      h("p", { class: "staffel-summe" },
        "Eigene Bewertung: ", h("strong", null, stern(st ? punkteMittel(st.punkte) : null)), " · Mittel der Folgen: ", h("strong", null, stern(st ? folgenMittel(st) : null)) , st && folgenMittel(st) !== null ? " (" + st.folgen.filter((f) => durchschnitt({ punkte: f.punkte }) !== null).length + " bewertet)" : "", " · Staffelwert: ", h("strong", null, stern(wert))),
      h("h4", null, "Ganze Staffel bewerten ", info("Die Bewertung der Staffel und das Mittel ihrer Folgen zählen für die Staffel gleich viel. Jede Staffel zählt dann gleich viel für die Serie, egal wie viele Folgen sie hat.")),
      punkteEditor(ctx, t, (anlegen) => (anlegen ? staffelFinden(s, nr, true, k ? k.name : "Staffel " + nr) : st), speichereUndZeige, sid, bereit, auswahl),
      h("h4", null, "Folgen (" + folgen.anzahl + ")"), folgen.kinder,
      st ? h("p", null, h("button", { type: "button", class: "link gefahr", onclick: async () => { if (confirm("Staffel " + nr + " mit allen Folgenbewertungen aus dieser Bewertung löschen?")) { staffelEntfernen(s, st); await speichereUndZeige(); } } }, "Staffel löschen")) : null);
  }

  if (art) {
    const folgen = folgenTeil(art.nr);
    const st = staffelFinden(s, art.nr, false);
    const zahl = st ? st.folgen.filter((f) => durchschnitt({ punkte: f.punkte }) !== null).length : 0;
    return h("details", { class: "staffeln-block", open: offen.has(schluessel), ontoggle: (e) => { if (e.target.classList.contains("staffeln-block")) e.target.open ? offen.add(schluessel) : offen.delete(schluessel); } },
      h("summary", null, "Folgen" + (zahl ? " (" + zahl + " bewertet, " + stern(folgenMittel(st)) + ")" : ""), " ", info("Hier kannst du einzelne Folgen bewerten. Der Durchschnitt der bewerteten Folgen und deine Noten oben zählen gleich viel. Hat die Bewertung noch eine frühere Gesamtnote, gilt nur sie.")),
      stand, fehler, folgen.kinder);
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
    h("summary", null, "Staffeln & Folgen" + (anzahl ? " (" + anzahl + ")" : ""), " ", info("Hier kannst du einzelne Staffeln und Folgen bewerten. Sie fließen in die Gesamtbewertung dieser Bewertung ein: Deine Noten oben und jede bewertete Staffel zählen gleich viel. Hat die Bewertung noch eine frühere Gesamtnote, gilt nur sie.")),
    stand, fehler, zeilen.length ? h("div", { class: "staffel-liste" }, zeilen) : laden ? null : h("p", { class: "hinweis" }, "Noch keine Staffeln bekannt. Du kannst sie von Hand hinzufügen."), staffelNeu);
}
