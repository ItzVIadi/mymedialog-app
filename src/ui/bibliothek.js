import { h, leeren, info } from "./dom.js";
import { artName, artHinzufuegen, chipAufteilung } from "../arten.js";
import { gesamtWertung, kategorienSpanne, woraus, istGeplant } from "../model.js";
import { alleGenres, filtereNachGenres } from "../genres.js";
import { ansichtSteuerung } from "./ansicht.js";
import { statusVon, setzeStatus, standText } from "../status.js";
import { standZeile, fertigBewerten } from "./fortschritt.js";
import { passtZuFilter, jahrWahl, suchTreffer, WERTUNGEN, auswahlNote, kategorieAuswahl } from "../filter.js";
import { kategorieName } from "../categories.js";
import { titelBild } from "./titelbild.js";
import { symbol } from "./symbole.js";
import { sicherungsLeiste, verlustLeiste } from "./sicherungsleiste.js";
import { sortiereTitel, formatWertung, SORTIERUNGEN } from "../sortierung.js";
import { gruppiere, sortiereEintraege, anzahlText, zaehleGanz, mitglieder } from "../gruppen.js";
import { abgleich, unterschied, beideGesehen } from "../abgleich.js";
import { holeTitel } from "../uebernehmen.js";
import { loescheTitel } from "../rueckgaengig.js";
import { zeigeRueckgaengig } from "./rueckgaengig.js";
import { mehrfachAuswahl } from "./mehrfach.js";
import { loeseMitFrage } from "./reihe.js";

// Ein offenes Schnellmenue zur Zeit; Klick daneben oder Escape schliesst es.
let menueOffen = null;
const schliesse = () => { if (menueOffen) { menueOffen.menue.hidden = true; menueOffen.knopf.setAttribute("aria-expanded", "false"); menueOffen = null; } };
// Das Menue liegt fest ueber der Seite, damit die Kachel es nicht abschneidet: ueber dem Text, sonst darunter, immer ganz im Bild.
function platziere(menue, knopf) {
  const k = knopf.getBoundingClientRect(), kopf = document.querySelector(".kopf"), oben = Math.max(0, kopf ? kopf.getBoundingClientRect().bottom : 0) + 4, breite = document.documentElement.clientWidth;
  menue.style.width = Math.min(Math.max(k.width - 12, 220), breite - 16) + "px"; menue.style.maxHeight = innerHeight - oben - 8 + "px";
  const b = menue.offsetWidth, hoch = menue.offsetHeight;
  const y = k.top - hoch >= oben ? k.top - hoch : k.bottom + hoch <= innerHeight - 8 ? k.bottom : Math.max(oben, Math.min(k.top - hoch, innerHeight - 8 - hoch));
  menue.style.left = Math.max(8, Math.min(k.left + 6, breite - 8 - b)) + "px"; menue.style.top = y + "px";
  return y < k.bottom - 1 && y + hoch > k.top + 1; // true: liegt ueber dem Knopf selbst
}
addEventListener("scroll", () => schliesse(), { passive: true }); // sonst bliebe es stehen, waehrend die Kachel wegscrollt
addEventListener("resize", () => schliesse());
document.addEventListener("click", (e) => { if (menueOffen && !menueOffen.karte.contains(e.target)) schliesse(); });
document.addEventListener("keydown", (e) => { if (e.key === "Escape" && menueOffen) { const k = menueOffen.knopf; schliesse(); k.focus(); } });
// Aufklapplisten der Bibliothek (mehr, Genres, Ansicht): nur eine offen; Tippen daneben oder Escape schliesst sie.
let listenZu = null;
// composedPath() steht beim Klick fest, auch wenn der Knopf beim Neuzeichnen schon aus dem Dokument genommen wurde
document.addEventListener("click", (e) => { if (listenZu && !e.composedPath().some((x) => x.classList && x.classList.contains("mehr-wrap"))) listenZu(); });
document.addEventListener("keydown", (e) => { if (e.key === "Escape" && listenZu) listenZu(); });
let hoverErlaubt = true; // aus den Einstellungen
const mitMaus = () => hoverErlaubt && globalThis.matchMedia && matchMedia("(hover: hover)").matches;


// "2 Kat." bzw. "2–4 Kat.": Aus so vielen Kategorien ist der Mittelwert berechnet.
const katKurz = (sp) => (sp ? " · " + (sp.min === sp.max ? sp.min : sp.min + "–" + sp.max) + (sp.max === 1 ? " Note" : " Noten") : "");

const reiterVon = (t) => { const s = statusVon(t); return s === "abgebrochen" ? "gesehen" : s; };

const REITER = [["gesehen", "Angeschaut"], ["schaut", "Schaue gerade"], ["geplant", "Noch anschauen"]];

export function zeigeBibliothek(root, ctx) {
  const { bib } = ctx;
  hoverErlaubt = bib.zustand.einstellungen.hoverMenue !== false;
  const alt = ctx.bibliothekAnsicht || {}; // beim Zurueckkommen aus einem Titel oder Ordner (siehe app.js), sonst leer
  let von = alt.von || "ich"; // "ich" oder die Kennung eines gespeicherten fremden Profils
  let beziehung = alt.beziehung || "alle"; // nur in fremder Ansicht: alle | beide | fehlt
  let sortFremd = alt.sortFremd || "wertung-ab";
  let ansicht = alt.ansicht || "gesehen"; // "gesehen" (auch Abgebrochenes), "schaut" oder "geplant" (Noch anschauen)
  let art = alt.art || "alle";
  let text = alt.text || "";
  let offen = false;
  let genres = alt.genres || [];
  let ordnerFremd = alt.ordnerFremd || null; // fremde Ansicht: geoeffneter Ordner
  let genreModus = alt.genreModus || "alle";
  let kats = alt.kats || [], katModus = alt.katModus || "alle"; // Kategorien wie „Story“, nach deren Noten gefiltert wird
  let listeOffen = null; // "genres" | "kategorien"
  let jahr = alt.jahr || "", wertungAb = alt.wertungAb || "", favorit = !!alt.favorit;
  let inNotiz = new Set(); // Titel, die die Suche nur ueber eine Notiz gefunden hat
  let plusOffen = false;
  let sortierung = (() => { const e = bib.zustand.einstellungen.sortierung; if (e && e !== "zuletzt") return e; try { return localStorage.getItem("mymedialog.sortierung") || "wertung-ab"; } catch (_) { return "wertung-ab"; } })();
  if (!SORTIERUNGEN.some(([k]) => k === sortierung)) sortierung = "wertung-ab";
  const raster = h("div", { class: "raster" });
  // Kacheln entstehen in Portionen: genug fuer fuenf Bildschirme, der Rest beim Scrollen. So bleibt die Suche auch bei vielen Titeln schnell.
  let rest = []; // [Kachel bauen, Kennungen]
  const ende = h("div", { class: "raster-ende", "aria-hidden": "true" });
  const portion = () => { raster.append(...rest.splice(0, 40).map(([baue]) => baue())); mehrfach.nochNicht(rest.flatMap(([, ids]) => ids)); };
  const inPortionen = (liste, baue, ids) => { rest = liste.map((x) => [() => baue(x), ids(x)]); if (rest.length) portion(); };
  // Der Platz fuer die fehlenden Kacheln ist schon da (geschaetzt), sonst bricht der Schwung beim Wischen am vorlaeufigen Ende ab.
  const fuelle = (y) => {
    while (rest.length && ende.getBoundingClientRect().top + scrollY < y + 5 * innerHeight) portion();
    ende.style.height = rest.length ? Math.round(raster.offsetHeight * rest.length / raster.childElementCount) + "px" : "";
  };
  const waechter = new IntersectionObserver((e) => { if (e.some((x) => x.isIntersecting)) fuelle(scrollY); }, { rootMargin: "0px 0px 300% 0px" }); // weniger als die fuenf Bildschirme oben
  waechter.observe(ende);
  const mehrfach = mehrfachAuswahl(ctx, raster, { neu: () => zeichne(), vorher: schliesse });
  const kachelAnsicht = ansichtSteuerung(raster, () => { offen = false; listeOffen = null; zeichne(); });
  listenZu = () => { if (offen || listeOffen || kachelAnsicht.offen) { offen = false; listeOffen = null; kachelAnsicht.schliesse(); zeichne(); } };
  const suchfeld = h("input", { type: "search", value: text, placeholder: "Titel oder Notiz suchen…", "aria-label": "Suche in der Bibliothek", oninput: (e) => { text = e.target.value; zeichne(); } });
  const chips = h("div", { class: "chips" });
  const genreLeiste = h("div", { class: "chips genre-leiste" });
  // Handy: Arten, Sortierung, Genres und Ansicht liegen hinter dem Knopf "Filter"; was gewaehlt ist, bleibt als Chip sichtbar. Am PC steht alles offen da.
  let filterOffen = false;
  const filterFeld = h("div", { class: "filter-feld", id: "filter-feld" });
  const filterKnopf = h("button", { type: "button", class: "chip filter-knopf", "aria-controls": "filter-feld", onclick: () => { filterOffen = !filterOffen; if (!filterOffen) { offen = false; listeOffen = null; plusOffen = false; kachelAnsicht.schliesse(); } zeichne(); } });
  const gewaehlt = h("div", { class: "chips filter-gewaehlt" });
  function zeichneFilter() {
    const n = (art === "alle" ? 0 : 1) + genres.length + kats.length + (jahr ? 1 : 0) + (wertungAb ? 1 : 0) + (favorit ? 1 : 0), a = bib.zustand.arten.find((x) => x.id === art);
    filterKnopf.textContent = "Filter" + (n ? " (" + n + ")" : "") + (filterOffen ? " ▴" : " ▾");
    filterKnopf.classList.toggle("aktiv", n > 0);
    filterKnopf.setAttribute("aria-expanded", String(filterOffen));
    filterFeld.classList.toggle("offen", filterOffen);
    const weg = (name, fn) => h("button", { type: "button", class: "chip aktiv klein", "aria-label": "Filter entfernen: " + name, onclick: () => { fn(); zeichne(); } }, name + " ×");
    leeren(gewaehlt).append(...(art === "alle" ? [] : [weg(a ? a.plural : art, () => { art = "alle"; })]), ...genres.map((g) => weg(g, () => { genres = genres.filter((x) => x !== g); })), ...kats.map((k) => weg(katName(k), () => { kats = kats.filter((x) => x !== k); })),
      ...(favorit ? [weg("Favoriten", () => { favorit = false; })] : []), ...(jahr ? [weg(jahrName(jahr), () => { jahr = ""; })] : []), ...(wertungAb ? [weg("★ " + WERTUNGEN.find(([k]) => k === wertungAb)[1], () => { wertungAb = ""; })] : []));
    gewaehlt.hidden = filterOffen || !n;
  }
  const jahrName = (j) => (j === "ohne" ? "Ohne Jahr" : j);
  const weitereFilter = h("div", { class: "chips weitere-filter" });
  function zeichneWeitere(titel, fremd) {
    if (fremd) favorit = false;
    const w = jahrWahl(titel), da = [...w.jahrzehnte, ...w.jahre, ...(w.ohne ? ["ohne"] : [])];
    if (jahr && !da.includes(jahr)) jahr = "";
    const o = (k, n) => h("option", { value: k, selected: k === jahr }, n);
    leeren(weitereFilter).append(...[
      fremd ? null : h("button", { type: "button", class: "chip herz-knopf" + (favorit ? " aktiv" : ""), "aria-pressed": String(favorit), onclick: () => { favorit = !favorit; zeichne(); } }, symbol("herz"), "Favoriten"),
      h("select", { "aria-label": "Erscheinungsjahr", class: jahr ? "gesetzt" : "", onchange: (e) => { jahr = e.target.value; zeichne(); } }, o("", "Alle Jahre"), w.jahrzehnte.length ? h("optgroup", { label: "Jahrzehnt" }, w.jahrzehnte.map((j) => o(j, j))) : null, w.jahre.length ? h("optgroup", { label: "Jahr" }, w.jahre.map((j) => o(j, j))) : null, w.ohne ? o("ohne", "Ohne Jahr") : null),
      h("select", { "aria-label": "Wertung", class: wertungAb ? "gesetzt" : "", onchange: (e) => { wertungAb = e.target.value; zeichne(); } }, WERTUNGEN.map(([k, n]) => h("option", { value: k, selected: k === wertungAb }, k && k !== "ohne" ? "★ " + n : n))),
    ].filter(Boolean));
  }
  const auswahl = h("select", { "aria-label": "Sortierung", onchange: (e) => {
    if (von !== "ich") { sortFremd = e.target.value; zeichne(); return; }
    sortierung = e.target.value; try { localStorage.setItem("mymedialog.sortierung", sortierung); } catch (_) {} zeichne(); } });
  function baueAuswahl() {
    const liste = von === "ich" ? SORTIERUNGEN : SORTIERUNGEN.filter(([k]) => k !== "neu").concat([["unterschied", "Größter Unterschied zu mir"]]);
    const aktuell = von === "ich" ? sortierung : sortFremd;
    leeren(auswahl);
    auswahl.append(...liste.map(([k, n]) => h("option", { value: k, selected: k === aktuell }, n)));
  }
  let zeilen = new Map(); // fremde Ansicht: Titel-Kennung -> Abgleich-Zeile
  const fremdesProfil = () => { if (von === "ich") return null; try { return bib.fremdesProfil(von); } catch (_) { return null; } };

  const katListe = () => { const fp = fremdesProfil(); return (fp ? fp.kategorien || [] : []).concat(bib.zustand.kategorien); };
  const katName = (id) => kategorieName(katListe(), id);
  // Mit Kategorien-Filter zeigen die Kacheln deren Note, sonst passte die Reihenfolge nicht zu dem, was man sieht.
  const katWertung = (titel) => {
    const w = titel.map((t) => auswahlNote(t, kats)).filter((x) => x !== null);
    return !kats.length || !w.length ? null : h("span", { class: "wertung", title: kats.map(katName).join(", ") }, "★ " + formatWertung(w.reduce((a, b) => a + b, 0) / w.length), h("small", { class: "aus" }, " · " + (kats.length === 1 ? katName(kats[0]) : kats.length + " Kategorien")));
  };

  function fremdKachel(r) {
    const { t, status, mein } = r;
    const w = gesamtWertung(t);
    const dif = unterschied(r);
    const merk = mein && istGeplant(mein);
    const meinW = mein ? gesamtWertung(mein) : null;
    const wertung = katWertung([t]) || (w !== null ? h("span", { class: "wertung" }, "★ " + formatWertung(w), h("small", { class: "aus", title: woraus(t) }, katKurz(kategorienSpanne(t)))) : h("span", { class: "unbewertet" }, "nicht bewertet"));
    const unten = mein
      ? h("span", { class: "abgleich " + status }, (status === "vielleicht" ? "Vielleicht: " : "") + (merk ? "auf deiner Merkliste" : meinW === null && statusVon(mein) === "schaut" ? "schaust du gerade" : meinW === null && statusVon(mein) === "abgebrochen" ? "hast du abgebrochen" : "Du: " + (meinW !== null ? "★ " + formatWertung(meinW) : "unbewertet") + (dif !== null && dif >= 3 ? " · Unterschied " + formatWertung(dif) : "")))
      : h("button", { class: "sekundaer", onclick: async () => { try { holeTitel(bib, t, fremdesProfil()); await ctx.speichern(); } catch (_) { /* Alarm erscheint oben */ } zeichne(); } }, "Noch anschauen");
    const ziel = mein ? "#/titel/" + encodeURIComponent(mein.id) : null;
    // Bilder reisen im Profil nicht mit: fuer Titel, die man selbst hat, das eigene Bild zeigen.
    const bild = titelBild(t, { bild: mein && mein.bild });
    return h("div", { class: "kachel" + (dif !== null && dif >= 3 ? " gross-unterschied" : "") },
      ziel ? h("a", { class: "kachel-bild", href: ziel, "aria-label": t.titel + " bei mir öffnen" }, bild) : h("div", { class: "kachel-bild" }, bild),
      h("div", { class: "kachel-unten" }, h("div", { class: "kachel-text" }, h("strong", null, t.titel), h("span", null, [artName(bib.zustand.arten, t.art), t.jahr].filter(Boolean).join(" · ")), wertung), unten));
  }

  function kachel(t) {
    const w = gesamtWertung(t);
    const profil = "#/titel/" + encodeURIComponent(t.id), status = statusVon(t);
    const wechsel = (neu) => async () => { setzeStatus(bib.zustand, t, neu); try { await ctx.speichern(); } catch (_) {} zeichne(); };
    const wertung = katWertung([t]) || (w !== null ? h("span", { class: "wertung", title: woraus(t) }, "★ " + formatWertung(w), h("small", { class: "aus", title: woraus(t) }, katKurz(kategorienSpanne(t)))) : h("span", { class: "unbewertet" }, "noch nicht bewertet"));
    const punkte = [
      punkt("Profil öffnen", () => ctx.gehe(profil)),
      status === "geplant" || status === "schaut" ? punkt(status === "geplant" ? "Angeschaut – jetzt bewerten" : "Fertig – jetzt bewerten", () => fertigBewerten(ctx, t))
        : punkt("Neue Bewertung", () => ctx.gehe(profil + "?aktion=sichtung")),
      status === "geplant" ? punkt("Schaue gerade", wechsel("schaut")) : status === "schaut" ? punkt("Abgebrochen", wechsel("abgebrochen")) : status === "abgebrochen" ? punkt("Weiterschauen", wechsel("schaut")) : punkt("Zurück zu „Noch anschauen“", wechsel("geplant")),
      punkt(t.favorit ? "Favorit entfernen" : "Als Favorit merken", async () => { if (t.favorit) delete t.favorit; else t.favorit = true; try { await ctx.speichern(); } catch (_) {} zeichne(); }),
      punkt("In einen Ordner …", () => mehrfach.beginne([t.id], "ordner")),
      punkt("Genres …", () => mehrfach.beginne([t.id], "genres")),
      punkt("Mehrere auswählen", () => mehrfach.beginne([t.id])),
      punkt("Bild ändern", () => ctx.gehe(profil + "?aktion=bild")),
      punkt("Titel löschen", async () => {
        const n = t.sichtungen.length;
        if (!confirm("„" + t.titel + "“" + (n ? " mit " + n + (n === 1 ? " Bewertung" : " Bewertungen") : "") + " löschen?")) return;
        loescheTitel(bib.zustand, t.id);
        try { await ctx.speichern(); } catch (_) { /* Alarm erscheint oben */ }
        zeichne();
        zeigeRueckgaengig(ctx, "„" + t.titel + "“ gelöscht.");
      }, "gefahr")];
    const text = [h("strong", null, t.titel), h("span", null, [artName(bib.zustand.arten, t.art), t.jahr].filter(Boolean).join(" · ")), wertung, status === "abgebrochen" ? h("span", { class: "vermerk" }, "Abgebrochen" + (t.fortschritt && t.fortschritt.folge ? " bei " + standText(bib.zustand, t) : "")) : null, inNotiz.has(t.id) ? h("span", { class: "vermerk" }, "Gefunden in deiner Notiz") : null];
    return mehrfach.merke(mitSchnellmenue({ name: t.titel, punkte, text, bild:
      h("a", { class: "kachel-bild", href: profil, "aria-label": t.titel + " öffnen" }, titelBild(t), t.favorit ? h("span", { class: "herz-zeichen", role: "img", "aria-label": "Favorit" }, symbol("herz", "voll")) : null), dahinter: status === "schaut" ? standZeile(ctx, t, zeichne) : null }), [t.id]);
  }

  // Kachel aus Bild (oeffnet die Seite) und Text (oeffnet das Schnellmenue); gleich fuer Titel und Ordner.
  const punkt = (text, fn, extra = "") => h("button", { type: "button", role: "menuitem", class: "menue-punkt " + extra, onclick: (e) => { e.stopPropagation(); schliesse(); fn(); } }, text);
  function mitSchnellmenue({ name, punkte, text, bild, dahinter = null, klasse = "" }) {
    const menue = h("div", { class: "schnellmenue", role: "menu", "aria-label": "Schnellmenü für " + name, hidden: true }, punkte);
    const knopf = h("button", { type: "button", class: "kachel-text", "aria-haspopup": "menu", "aria-expanded": "false", title: "Schnellmenü" }, text, h("span", { class: "menue-hinweis", "aria-hidden": "true" }, "⋮ Schnellmenü"));
    const unten = h("div", { class: "kachel-unten" }, menue, knopf);
    const karte = h("div", { class: "kachel" + klasse }, bild, unten, dahinter);
    const oeffne = () => { if (menueOffen && menueOffen.karte !== karte) schliesse(); menue.hidden = false; const verdeckt = platziere(menue, knopf); knopf.setAttribute("aria-expanded", "true"); menueOffen = { karte, menue, knopf }; return verdeckt; };
    knopf.addEventListener("click", (e) => { e.stopPropagation(); const offenHier = menueOffen && menueOffen.karte === karte; if (offenHier && menueOffen.vonMaus) menueOffen.vonMaus = false; else if (offenHier) schliesse(); else oeffne(); });
    // Mit der Maus: schon beim Darueberfahren oeffnen, beim Verlassen der Karte schliessen
    unten.addEventListener("mouseenter", () => { if (mitMaus() && !mehrfach.aktiv && !(menueOffen && menueOffen.karte === karte)) { if (oeffne()) schliesse(); else menueOffen.vonMaus = true; } }); // Laege es unter der Maus, traefe der naechste Klick einen Menuepunkt: dann oeffnet erst der Klick
    karte.addEventListener("mouseleave", () => { if (mitMaus() && menueOffen && menueOffen.karte === karte) schliesse(); });
    return karte;
  }

  // Ein Ordner als Kachel: erstes Bild, Anzahl der Teile in dieser Ansicht und die Wertung ueber alle bewerteten Teile
  function ordnerKachel(e) {
    const ziel = "#/ordner/" + encodeURIComponent(e.id);
    const w = e.gesamt;
    const bild = e.bild || e.erster.bild, g = bib.zustand.gruppen[e.id], ids = e.titel.map((t) => t.id);
    const alle = mitglieder(bib.zustand, e.id), alleIds = alle.map((t) => t.id), alleFavorit = alle.every((t) => t.favorit); // "für alle" meint den ganzen Ordner, nicht nur diesen Reiter
    const bearbeite = (was) => () => { ctx.ordnerOffen = { gid: e.id, alles: true, name: false, dazu: false, weg: false, bild: false, wahl: new Set(), [was]: true, zeige: was }; ctx.gehe(ziel); };
    const punkte = [
      punkt("Ordner öffnen", () => ctx.gehe(ziel)),
      g.teile.some((x) => !x.vonHand) ? punkt("Teile ansehen und auswählen", () => { ctx.reihe = { bundle: { id: e.id, name: g.name, teile: g.teile }, von: null }; ctx.gehe("#/reihe"); }) : null,
      punkt("Titel dazulegen", bearbeite("dazu")),
      punkt("Status für alle …", () => mehrfach.beginne(alleIds, "status")),
      punkt("Genres für alle …", () => mehrfach.beginne(alleIds, "genres")),
      punkt(alleFavorit ? "Alle: Favorit entfernen" : "Alle als Favorit merken", async () => { for (const t of alle) if (alleFavorit) delete t.favorit; else t.favorit = true; try { await ctx.speichern(); } catch (_) { /* Alarm erscheint oben */ } zeichne(); }),
      punkt("Mehrere auswählen", () => mehrfach.beginne(ids)),
      punkt("Ordner umbenennen", bearbeite("name")),
      punkt("Ordnerbild ändern", bearbeite("bild")),
      punkt("Ordner auflösen", () => loeseMitFrage(ctx, e.id, zeichne), "gefahr")];
    return mehrfach.merke(mitSchnellmenue({ name: "Ordner " + e.name, klasse: " ordner", punkte, bild: h("a", { class: "kachel-bild", href: ziel, "aria-label": "Ordner " + e.name + " öffnen" }, titelBild({ id: e.erster.id, titel: e.name, art: e.erster.art, bild }), h("span", { class: "ordner-zeichen", title: "Ordner mit mehreren Teilen", "aria-hidden": "true" }, symbol("ordner"))),
      text: [h("strong", null, e.name), h("span", null, anzahlText(g, e.anzahl, e.gesehen)),
        katWertung(e.titel) || (w !== null ? h("span", { class: "wertung" }, "★ " + formatWertung(w)) : h("span", { class: "unbewertet" }, "noch nicht bewertet"))] }), ids);
  }

  function zeichne() {
    const y = scrollY;
    mehrfach.leere(); rest = []; zeichneAlles(); fuelle(y); mehrfach.fertig();
    if (scrollY !== y) scrollTo(0, y); // kurz war die Seite kuerzer
  }
  function zeichneAlles() {
    zeichneUmschalter();
    leeren(chips);
    baueAuswahl();
    const fp = fremdesProfil();
    if (von !== "ich" && !fp) { von = "ich"; }
    zeilen = new Map();
    let alleTitel;
    if (fp) {
      let rows = abgleich(bib.zustand, fp);
      for (const r of rows) zeilen.set(r.t.id, r);
      if (beziehung === "beide") rows = rows.filter(beideGesehen); else if (beziehung === "fehlt") rows = rows.filter((r) => r.status === "fehlt");
      alleTitel = rows.map((r) => r.t);
    } else alleTitel = Object.values(bib.zustand.titel).filter((t) => reiterVon(t) === ansicht);
    const { oben, mehr } = chipAufteilung(bib.zustand.arten, alleTitel, 3);
    const chip = (wert, name) => h("button", { class: "chip" + (art === wert ? " aktiv" : ""), onclick: () => { art = wert; offen = false; zeichne(); } }, name);
    chips.append(chip("alle", "Alle"), ...oben.map((a) => chip(a.id, a.plural)));
    if (mehr.length) {
      const aktivInMehr = mehr.find((a) => a.id === art);
      const knopf = h("button", { class: "chip" + (aktivInMehr ? " aktiv" : ""), "aria-expanded": String(offen), "aria-haspopup": "listbox", onclick: () => { offen = !offen; if (offen) { listeOffen = null; kachelAnsicht.schliesse(); } zeichne(); } }, (aktivInMehr ? aktivInMehr.plural : "mehr") + " ▾");
      const wrap = h("div", { class: "mehr-wrap" }, knopf);
      if (offen) wrap.append(h("div", { class: "mehr-liste", role: "listbox" }, mehr.map((a) => h("button", { role: "option", class: "mehr-eintrag" + (art === a.id ? " aktiv" : ""), onclick: () => { art = a.id; offen = false; zeichne(); } }, a.plural, h("span", { class: "zahl" }, String(alleTitel.filter((x) => x.art === a.id).length))))));
      chips.append(wrap);
    }
    const plus = h("button", { type: "button", class: "chip neue-art", "aria-expanded": String(plusOffen), "aria-label": "Neue Art hinzufügen", title: "Neue Art hinzufügen (z. B. Dokumentation)", onclick: () => { plusOffen = !plusOffen; offen = false; zeichne(); } }, "+ Art");
    chips.append(plus);
    if (plusOffen) {
      const f = h("input", { type: "text", maxlength: 30, placeholder: "Neue Art, z. B. Dokumentation", "aria-label": "Name der neuen Art" });
      const meldung = h("span", { class: "fehler", role: "alert" });
      const ok = async () => {
        try { bib.zustand.arten = artHinzufuegen(bib.zustand.arten, f.value); await ctx.speichern(); plusOffen = false; art = bib.zustand.arten[bib.zustand.arten.length - 1].id; zeichne(); }
        catch (e) { meldung.textContent = e.message; }
      };
      f.addEventListener("keydown", (e) => { if (e.key === "Enter") ok(); if (e.key === "Escape") { plusOffen = false; zeichne(); } });
      chips.append(h("div", { class: "plus-form" }, f, h("button", { class: "sekundaer", onclick: ok }, "Hinzufügen"), meldung));
      setTimeout(() => f.focus(), 0);
    }
    // Die Liste wird neu gebaut: Stelle und Tastatur-Fokus behalten, sonst springt sie beim Anhaken nach oben.
    const alteListe = genreLeiste.querySelector(".genre-scroll"), stelle = alteListe ? alteListe.scrollTop : 0, fokus = alteListe && alteListe.contains(document.activeElement) ? document.activeElement.value : null;
    leeren(genreLeiste);
    const verfuegbar = alleGenres(alleTitel);
    genres = genres.filter((g) => verfuegbar.some((v) => v.name === g)); // entfernte Genres nicht mehr filtern
    const katVerfuegbar = kategorieAuswahl(alleTitel, katListe());
    kats = kats.filter((k) => katVerfuegbar.some((v) => v.id === k));
    // Aufklappliste zum Anhaken, gleich fuer Genres und Kategorien
    const filterListe = (art, name, eintraege, gewaehlt, setze, modus, setzeModus, leerText) => {
      const auf = listeOffen === art;
      const wrap = h("div", { class: "mehr-wrap" }, h("button", { class: "chip" + (gewaehlt.length ? " aktiv" : ""), "data-liste": art, "aria-expanded": String(auf), onclick: () => { listeOffen = auf ? null : art; if (!auf) { offen = false; kachelAnsicht.schliesse(); } zeichne(); } }, name + (gewaehlt.length ? " (" + gewaehlt.length + ")" : "") + " ▾"));
      if (auf) wrap.append(h("div", { class: "mehr-liste genre-liste" },
        eintraege.length ? h("div", { class: "modus" }, [["alle", "Alle gewählten"], ["eines", "Eines davon"]].map(([k, n]) => h("button", { class: "chip" + (modus === k ? " aktiv" : ""), "aria-pressed": String(modus === k), onclick: () => { setzeModus(k); zeichne(); } }, n))) : null,
        h("div", { class: "genre-scroll" }, eintraege.length ? eintraege.map((e) => h("label", { class: "mehr-eintrag" }, h("input", { type: "checkbox", value: e.id, checked: gewaehlt.includes(e.id), onchange: (x) => { setze(x.target.checked ? gewaehlt.concat([e.id]) : gewaehlt.filter((y) => y !== e.id)); zeichne(); } }), h("span", { class: "gname" }, e.name), h("span", { class: "zahl" }, String(e.anzahl)))) : h("p", { class: "leer" }, leerText)),
        gewaehlt.length ? h("button", { class: "link", onclick: () => { setze([]); zeichne(); } }, "Auswahl zurücksetzen") : null));
      return wrap;
    };
    const weg = (name, fn) => h("button", { class: "chip aktiv klein", title: "Entfernen", onclick: () => { fn(); zeichne(); } }, name + " ×");
    genreLeiste.append(...[
      filterListe("genres", "Genres", verfuegbar.map((g) => ({ id: g.name, name: g.name, anzahl: g.anzahl })), genres, (l) => { genres = l; }, genreModus, (m) => { genreModus = m; }, "Noch keine Genres. Sie kommen mit den Titeln, oder du wählst eigene auf der Seite eines Titels."),
      filterListe("kategorien", "Kategorien", katVerfuegbar, kats, (l) => { kats = l; }, katModus, (m) => { katModus = m; }, "Noch keine Kategorie benotet. Sobald du zum Beispiel „Story“ benotest, filterst du hier danach."),
      weitereFilter, kachelAnsicht.menue,
      ...genres.map((g) => weg(g, () => { genres = genres.filter((x) => x !== g); })), ...kats.map((k) => weg(katName(k), () => { kats = kats.filter((x) => x !== k); })),
      genres.length > 1 ? h("span", { class: "hinweis" }, genreModus === "alle" ? "Titel mit allen gewählten Genres" : "Titel mit mindestens einem der Genres") : null,
      kats.length > 1 ? h("span", { class: "hinweis" }, katModus === "alle" ? "Titel mit Noten in allen gewählten Kategorien" : "Titel mit einer Note in mindestens einer der Kategorien") : null,
    ].filter(Boolean));
    const neueListe = genreLeiste.querySelector(".genre-scroll");
    if (neueListe) { neueListe.scrollTop = stelle; const f = fokus !== null && [...neueListe.querySelectorAll("input")].find((x) => x.value === fokus); if (f) f.focus({ preventScroll: true }); }
    zeichneWeitere(alleTitel, !!fp);
    zeichneFilter();
    leeren(raster);
    const q = text.trim();
    inNotiz = new Set();
    const gefunden = (t) => { if (!q) return true; const r = suchTreffer(t, q, ((bib.zustand.gruppen || {})[t.gruppe] || {}).name || ""); if (r === "notiz") inNotiz.add(t.id); return !!r; };
    const gefiltert = alleTitel.filter((t) => (art === "alle" || t.art === art) && passtZuFilter(t, { jahr, wertung: wertungAb, favorit, kategorien: kats, katModus }) && gefunden(t));
    let liste = filtereNachGenres(gefiltert, genres, genreModus);
    const wertT = kats.length ? (t) => auswahlNote(t, kats) : undefined;
    const wertE = kats.length ? (e) => { const w = (e.typ === "ordner" ? e.titel : [e.t]).map(wertT).filter((x) => x !== null); return w.length ? w.reduce((a, b) => a + b, 0) / w.length : null; } : undefined;
    if (fp && sortFremd === "unterschied") liste = liste.slice().sort((a, b) => (unterschied(zeilen.get(b.id)) ?? -1) - (unterschied(zeilen.get(a.id)) ?? -1) || a.titel.localeCompare(b.titel, "de"));
    else liste = sortiereTitel(liste, fp ? sortFremd : sortierung, wertT);
    const gesamt = alleTitel.length;
    if (!liste.length) {
      raster.append(h("p", { class: "leer" }, fp ? "Hier ist nichts, was zu deiner Auswahl passt." : ansicht === "geplant" && !gesamt ? "Hier landen Titel, die du noch anschauen willst. Beim Hinzufügen oder im Profil eines anderen wählst du „Noch anschauen“." : ansicht === "schaut" && !gesamt ? "Hier landet, was du gerade schaust, mit deinem Stand („Folge 7 von 12“). Wähle beim Hinzufügen „Schaue gerade“ oder ändere den Status auf der Seite eines Titels." : gesamt ? "Nichts gefunden." : "Noch leer. Tippe auf „Hinzufügen“ und suche deinen ersten Titel."));
      const knoepfe = fp ? [] : leerKnoepfe(q);
      if (knoepfe.length) raster.append(h("div", { class: "leer-knoepfe" }, knoepfe));
      return;
    }
    if (fp) { zeichneFremde(fp, liste, wertE); return; }
    // Was gerade laeuft, steht einzeln da (nicht im Ordner), damit "+1 Folge" direkt erreichbar ist.
    if (ansicht === "schaut") { inPortionen(liste, kachel, (t) => [t.id]); return; }
    const eintraege = gruppiere(liste, bib.zustand.gruppen);
    // Anzahl und Wertung eines Ordners zaehlen alle seine Titel, nicht nur die in diesem Reiter
    for (const e of eintraege) if (e.typ === "ordner") zaehleGanz(e, bib.zustand);
    inPortionen(sortiereEintraege(eintraege, sortierung, wertE), (e) => (e.typ === "ordner" ? ordnerKachel(e) : kachel(e.t)), (e) => (e.typ === "ordner" ? e.titel.map((t) => t.id) : [e.t.id]));
  }
  // Fremde Bibliothek: Ordner des anderen als eine Kachel, Antippen zeigt ihren Inhalt.
  function zeichneFremde(fp, liste, wertE) {
    const ordner = fp.gruppen || {};
    if (ordnerFremd && ordner[ordnerFremd]) {
      raster.append(h("div", { class: "ordner-kopf" }, h("button", { type: "button", class: "link", onclick: () => { ordnerFremd = null; zeichne(); } }, "← Alle Titel"), h("strong", null, ordner[ordnerFremd].name)));
      inPortionen(liste.filter((t) => t.gruppe === ordnerFremd), (t) => fremdKachel(zeilen.get(t.id)), () => []);
      return;
    }
    // Gleich einsortiert wie in der eigenen Bibliothek (Ordner nach Schnitt bzw. Name); "Unterschied" behaelt seine Reihenfolge.
    inPortionen(sortiereEintraege(gruppiere(liste, ordner), sortFremd, wertE), (e) => {
      if (e.typ !== "ordner") return fremdKachel(zeilen.get(e.t.id));
      const gid = e.id, drin = e.titel, w = e.gesamt;
      return h("button", { type: "button", class: "kachel ordner", "aria-label": "Ordner " + ordner[gid].name + " öffnen", onclick: () => { ordnerFremd = gid; zeichne(); } },
        h("div", { class: "kachel-bild" }, (() => { const b = drin.map((x) => (zeilen.get(x.id).mein || {}).bild).find(Boolean); return titelBild({ id: drin[0].id, titel: ordner[gid].name, art: drin[0].art, bild: b }); })(), h("span", { class: "ordner-zeichen", "aria-hidden": "true" }, symbol("ordner"))),
        h("div", { class: "kachel-text" }, h("strong", null, ordner[gid].name), h("span", null, drin.length + " Titel"), katWertung(drin) || (w !== null ? h("span", { class: "wertung" }, "★ " + formatWertung(w)) : h("span", { class: "unbewertet" }, "nicht bewertet"))));
    }, () => []);
  }
  // Zum Hinzufuegen, ohne den Umweg ueber das Menue. Was hier schon in der Suche steht, wird dort gleich gesucht.
  const zumHinzufuegen = () => {
    const q = text.trim();
    if (q && !(ctx.suche && ctx.suche.letzte && ctx.suche.text.trim() === q)) { ctx.suche = { text: q, letzte: null, filterArt: "alle" }; ctx.scroll = null; }
  };
  // Am PC oben neben der Ueberschrift, am Handy als rundes Plus unten rechts, wo der Daumen hinkommt (Nutzerwunsch 2026-12-26)
  const neuKnopf = h("a", { class: "knopf-link haupt-knopf neu-knopf", href: "#/neu", "aria-label": "Titel hinzufügen", onclick: zumHinzufuegen }, symbol("neu"), h("span", null, "+ Hinzufügen"));
  // Leere Liste: erst sagen, wo der Titel schon steht (anderer Reiter oder von einem Filter versteckt), dann das Hinzufuegen anbieten.
  function leerKnoepfe(q) {
    const alle = Object.values(bib.zustand.titel);
    if (!alle.length) return [h("a", { class: "knopf-link", href: "#/neu", onclick: zumHinzufuegen }, "Ersten Titel hinzufügen")];
    if (!q) return [];
    const passt = alle.filter((t) => suchTreffer(t, q, ((bib.zustand.gruppen || {})[t.gruppe] || {}).name || ""));
    const da = REITER.map(([k, name]) => [k, name, passt.filter((t) => reiterVon(t) === k).length]).filter(([, , n]) => n);
    return [...da.map(([k, name, n]) => h("button", { type: "button", class: "sekundaer", onclick: () => { ansicht = k; art = "alle"; genres = []; kats = []; jahr = ""; wertungAb = ""; favorit = false; zeichne(); } }, (k === ansicht ? "Ohne Filter" : "In „" + name + "“") + ": " + n + " Treffer")),
      h("a", { class: "knopf-link", href: "#/neu", onclick: zumHinzufuegen }, "„" + (q.length > 30 ? q.slice(0, 29) + "…" : q) + "“ hinzufügen")];
  }
  const umschalter = h("div", { class: "umschalter", role: "tablist" });
  function zeichneUmschalter() {
    leeren(umschalter);
    neuKnopf.hidden = von !== "ich"; // in der Bibliothek eines anderen legt man nichts an
    const fremde = bib.fremdeProfile();
    if (fremde.length) {
      umschalter.append(h("label", { class: "profilwahl" }, "Bibliothek von ",
        h("select", { "aria-label": "Bibliothek von", onchange: (e) => { von = e.target.value; ordnerFremd = null; art = "alle"; genres = []; kats = []; beziehung = "alle"; zeichne(); } },
          h("option", { value: "ich", selected: von === "ich" }, "mir"), ...fremde.map((f) => h("option", { value: f.profilId, selected: von === f.profilId }, f.name))),
        info("Hier siehst du die Titel eines anderen Profils so, wie du deine eigene Bibliothek siehst: mit Suche, Filtern und Sortierung. Dazu zeigt die App bei jedem Titel, ob du ihn hast und wie du ihn bewertet hast. „Beide gesehen“ zeigt, was ihr beide schon geschaut habt, „Größter Unterschied zu mir“ sortiert nach dem größten Abstand der Wertungen. Was dir fehlt, legst du mit „Noch anschauen“ auf deine Merkliste.")));
    }
    if (von !== "ich") {
      const fp = fremdesProfil();
      const rows = fp ? abgleich(bib.zustand, fp) : [];
      for (const [k, name, zahl] of [["alle", "Alle", rows.length], ["beide", "Beide gesehen", rows.filter(beideGesehen).length], ["fehlt", "Fehlt mir", rows.filter((r) => r.status === "fehlt").length]])
        umschalter.append(h("button", { type: "button", class: "chip" + (beziehung === k ? " aktiv" : ""), onclick: () => { beziehung = k; zeichne(); } }, name + " (" + zahl + ")"));
      return;
    }
    const alle = Object.values(bib.zustand.titel);
    const zahlVon = (k) => alle.filter((t) => reiterVon(t) === k).length;
    for (const [k, name, zahl] of REITER.map(([k, name]) => [k, name, zahlVon(k)]))
      umschalter.append(h("button", { type: "button", role: "tab", class: "chip" + (ansicht === k ? " aktiv" : ""), "aria-selected": String(ansicht === k), onclick: () => { ansicht = k; art = "alle"; genres = []; kats = []; zeichne(); } }, name + " ", h("span", { class: "zahl" }, "(" + zahl + ")")));
    umschalter.append(info("„Angeschaut“ sind Titel, die du schon gesehen hast und bewertest; dort steht auch Abgebrochenes. „Schaue gerade“ merkt sich, bei welcher Folge du bist. „Noch anschauen“ ist deine Merkliste: Dort stehen Titel ohne Bewertung, sie zählen in keinem Mittelwert und werden nicht geteilt. Im Schnellmenü eines Titels (Text antippen) oder auf seiner Seite änderst du den Status. Mehrere auf einmal: Halte einen Titel lange gedrückt, tippe weitere an und wähle unten, was damit passieren soll."));
  }
  root.append(verlustLeiste(ctx.bib.zustand) || "", sicherungsLeiste(ctx) || "", h("div", { class: "bib-kopf" }, h("h2", null, "Bibliothek"), neuKnopf), umschalter,
    h("div", { class: "such-zeile" }, suchfeld, filterKnopf), gewaehlt, filterFeld, raster, ende);
  filterFeld.append(h("div", { class: "leiste" }, chips, auswahl), genreLeiste);
  zeichne();
  if (alt.y) { fuelle(alt.y); scrollTo(0, alt.y); }
  ctx.beimSchliessen.add(() => waechter.disconnect());
  ctx.beimSchliessen.add(() => { ctx.bibliothekAnsicht = { von, beziehung, sortFremd, ansicht, art, text, genres, ordnerFremd, genreModus, kats, katModus, jahr, wertungAb, favorit, y: scrollY }; });
}
