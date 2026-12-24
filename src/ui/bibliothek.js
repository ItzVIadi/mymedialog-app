import { h, leeren, info } from "./dom.js";
import { artName, artHinzufuegen, chipAufteilung } from "../arten.js";
import { gesamtWertung, kategorienSpanne, woraus, istGeplant } from "../model.js";
import { alleGenres, filtereNachGenres } from "../genres.js";
import { ansichtSteuerung } from "./ansicht.js";
import { statusVon, setzeStatus, standText } from "../status.js";
import { standZeile, fertigBewerten } from "./fortschritt.js";
import { passtZuFilter, jahrWahl, suchTreffer, WERTUNGEN } from "../filter.js";
import { titelBild } from "./titelbild.js";
import { symbol } from "./symbole.js";
import { sicherungsLeiste, verlustLeiste } from "./sicherungsleiste.js";
import { sortiereTitel, formatWertung, SORTIERUNGEN } from "../sortierung.js";
import { gruppiere, sortiereEintraege, anzahlText, zaehleGanz } from "../gruppen.js";
import { abgleich, uebernehmeGeplant, unterschied, beideGesehen } from "../abgleich.js";
import { loescheTitel } from "../rueckgaengig.js";
import { zeigeRueckgaengig } from "./rueckgaengig.js";
import { mehrfachAuswahl } from "./mehrfach.js";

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
  let genreOffen = false;
  let jahr = alt.jahr || "", wertungAb = alt.wertungAb || "", favorit = !!alt.favorit;
  let inNotiz = new Set(); // Titel, die die Suche nur ueber eine Notiz gefunden hat
  let plusOffen = false;
  let sortierung = (() => { const e = bib.zustand.einstellungen.sortierung; if (e && e !== "zuletzt") return e; try { return localStorage.getItem("mymedialog.sortierung") || "wertung-ab"; } catch (_) { return "wertung-ab"; } })();
  if (!SORTIERUNGEN.some(([k]) => k === sortierung)) sortierung = "wertung-ab";
  const raster = h("div", { class: "raster" });
  const mehrfach = mehrfachAuswahl(ctx, raster, { neu: () => zeichne(), vorher: schliesse });
  const kachelAnsicht = ansichtSteuerung(raster, () => { offen = false; genreOffen = false; zeichne(); });
  listenZu = () => { if (offen || genreOffen || kachelAnsicht.offen) { offen = false; genreOffen = false; kachelAnsicht.schliesse(); zeichne(); } };
  const suchfeld = h("input", { type: "search", value: text, placeholder: "Titel oder Notiz suchen…", "aria-label": "Suche in der Bibliothek", oninput: (e) => { text = e.target.value; zeichne(); } });
  const chips = h("div", { class: "chips" });
  const genreLeiste = h("div", { class: "chips genre-leiste" });
  // Handy: Arten, Sortierung, Genres und Ansicht liegen hinter dem Knopf "Filter"; was gewaehlt ist, bleibt als Chip sichtbar. Am PC steht alles offen da.
  let filterOffen = false;
  const filterFeld = h("div", { class: "filter-feld", id: "filter-feld" });
  const filterKnopf = h("button", { type: "button", class: "chip filter-knopf", "aria-controls": "filter-feld", onclick: () => { filterOffen = !filterOffen; if (!filterOffen) { offen = false; genreOffen = false; plusOffen = false; kachelAnsicht.schliesse(); } zeichne(); } });
  const gewaehlt = h("div", { class: "chips filter-gewaehlt" });
  function zeichneFilter() {
    const n = (art === "alle" ? 0 : 1) + genres.length + (jahr ? 1 : 0) + (wertungAb ? 1 : 0) + (favorit ? 1 : 0), a = bib.zustand.arten.find((x) => x.id === art);
    filterKnopf.textContent = "Filter" + (n ? " (" + n + ")" : "") + (filterOffen ? " ▴" : " ▾");
    filterKnopf.classList.toggle("aktiv", n > 0);
    filterKnopf.setAttribute("aria-expanded", String(filterOffen));
    filterFeld.classList.toggle("offen", filterOffen);
    const weg = (name, fn) => h("button", { type: "button", class: "chip aktiv klein", "aria-label": "Filter entfernen: " + name, onclick: () => { fn(); zeichne(); } }, name + " ×");
    leeren(gewaehlt).append(...(art === "alle" ? [] : [weg(a ? a.plural : art, () => { art = "alle"; })]), ...genres.map((g) => weg(g, () => { genres = genres.filter((x) => x !== g); })),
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

  function fremdKachel(r) {
    const { t, status, mein } = r;
    const w = gesamtWertung(t);
    const dif = unterschied(r);
    const merk = mein && istGeplant(mein);
    const meinW = mein ? gesamtWertung(mein) : null;
    const wertung = w !== null ? h("span", { class: "wertung" }, "★ " + formatWertung(w), h("small", { class: "aus", title: woraus(t) }, katKurz(kategorienSpanne(t)))) : h("span", { class: "unbewertet" }, "nicht bewertet");
    const unten = mein
      ? h("span", { class: "abgleich " + status }, (status === "vielleicht" ? "Vielleicht: " : "") + (merk ? "auf deiner Merkliste" : meinW === null && statusVon(mein) === "schaut" ? "schaust du gerade" : meinW === null && statusVon(mein) === "abgebrochen" ? "hast du abgebrochen" : "Du: " + (meinW !== null ? "★ " + formatWertung(meinW) : "unbewertet") + (dif !== null && dif >= 3 ? " · Unterschied " + formatWertung(dif) : "")))
      : h("button", { class: "sekundaer", onclick: async () => { try { uebernehmeGeplant(bib, t); await ctx.speichern(); } catch (_) { /* Alarm erscheint oben */ } zeichne(); } }, "Noch anschauen");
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
    const wertung = w !== null ? h("span", { class: "wertung", title: woraus(t) }, "★ " + formatWertung(w), h("small", { class: "aus", title: woraus(t) }, katKurz(kategorienSpanne(t)))) : h("span", { class: "unbewertet" }, "noch nicht bewertet");
    const punkt = (text, fn, extra = "") => h("button", { type: "button", role: "menuitem", class: "menue-punkt " + extra, onclick: (e) => { e.stopPropagation(); schliesse(); fn(); } }, text);
    const menue = h("div", { class: "schnellmenue", role: "menu", "aria-label": "Schnellmenü für " + t.titel, hidden: true },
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
      }, "gefahr"));
    const knopf = h("button", { type: "button", class: "kachel-text", "aria-haspopup": "menu", "aria-expanded": "false", title: "Schnellmenü" },
      h("strong", null, t.titel), h("span", null, [artName(bib.zustand.arten, t.art), t.jahr].filter(Boolean).join(" · ")), wertung, status === "abgebrochen" ? h("span", { class: "vermerk" }, "Abgebrochen" + (t.fortschritt && t.fortschritt.folge ? " bei " + standText(bib.zustand, t) : "")) : null, inNotiz.has(t.id) ? h("span", { class: "vermerk" }, "Gefunden in deiner Notiz") : null, h("span", { class: "menue-hinweis", "aria-hidden": "true" }, "⋮ Schnellmenü"));
    const unten = h("div", { class: "kachel-unten" }, menue, knopf);
    const karte = h("div", { class: "kachel" },
      h("a", { class: "kachel-bild", href: profil, "aria-label": t.titel + " öffnen" }, titelBild(t), t.favorit ? h("span", { class: "herz-zeichen", role: "img", "aria-label": "Favorit" }, symbol("herz", "voll")) : null),
      unten, status === "schaut" ? standZeile(ctx, t, zeichne) : null);
    const oeffne = () => { if (menueOffen && menueOffen.karte !== karte) schliesse(); menue.hidden = false; platziere(menue, knopf); knopf.setAttribute("aria-expanded", "true"); menueOffen = { karte, menue, knopf }; };
    knopf.addEventListener("click", (e) => { e.stopPropagation(); if (menueOffen && menueOffen.karte === karte) schliesse(); else oeffne(); });
    // Mit der Maus: schon beim Darueberfahren oeffnen, beim Verlassen der Karte schliessen
    unten.addEventListener("mouseenter", () => { if (mitMaus() && !mehrfach.aktiv) oeffne(); });
    karte.addEventListener("mouseleave", () => { if (mitMaus() && menueOffen && menueOffen.karte === karte) schliesse(); });
    return mehrfach.merke(karte, [t.id]);
  }

  // Ein Ordner als Kachel: erstes Bild, Anzahl der Teile in dieser Ansicht und die Wertung ueber alle bewerteten Teile
  function ordnerKachel(e) {
    const ziel = "#/ordner/" + encodeURIComponent(e.id);
    const w = e.gesamt;
    const bild = e.bild || e.erster.bild;
    return mehrfach.merke(h("a", { class: "kachel ordner", href: ziel, "aria-label": "Ordner " + e.name + " öffnen" },
      h("div", { class: "kachel-bild" }, titelBild({ titel: e.name, art: e.erster.art, bild }), h("span", { class: "ordner-zeichen", title: "Ordner mit mehreren Teilen", "aria-hidden": "true" }, symbol("ordner"))),
      h("div", { class: "kachel-text" }, h("strong", null, e.name), h("span", null, anzahlText(bib.zustand.gruppen[e.id], e.anzahl, e.gesehen)),
        w !== null ? h("span", { class: "wertung" }, "★ " + formatWertung(w)) : h("span", { class: "unbewertet" }, "noch nicht bewertet"))), e.titel.map((t) => t.id));
  }

  function zeichne() { mehrfach.leere(); zeichneAlles(); mehrfach.fertig(); }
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
      const knopf = h("button", { class: "chip" + (aktivInMehr ? " aktiv" : ""), "aria-expanded": String(offen), "aria-haspopup": "listbox", onclick: () => { offen = !offen; if (offen) { genreOffen = false; kachelAnsicht.schliesse(); } zeichne(); } }, (aktivInMehr ? aktivInMehr.plural : "mehr") + " ▾");
      const wrap = h("div", { class: "mehr-wrap" }, knopf);
      if (offen) wrap.append(h("div", { class: "mehr-liste", role: "listbox" }, mehr.map((a) => h("button", { role: "option", class: "mehr-eintrag" + (art === a.id ? " aktiv" : ""), onclick: () => { art = a.id; offen = false; zeichne(); } }, a.plural, h("span", { class: "zahl" }, String(alleTitel.filter((x) => x.art === a.id).length))))));
      chips.append(wrap);
    }
    const plus = h("button", { class: "plus", "aria-label": "Neue Art hinzufügen", title: "Neue Art hinzufügen (z. B. Dokumentation)", onclick: () => { plusOffen = !plusOffen; offen = false; zeichne(); } }, "+");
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
    const gKnopf = h("button", { class: "chip" + (genres.length ? " aktiv" : ""), "aria-expanded": String(genreOffen), onclick: () => { genreOffen = !genreOffen; if (genreOffen) { offen = false; kachelAnsicht.schliesse(); } zeichne(); } }, "Genres" + (genres.length ? " (" + genres.length + ")" : "") + " ▾");
    const gWrap = h("div", { class: "mehr-wrap" }, gKnopf);
    if (genreOffen) {
      const modus = h("div", { class: "modus" },
        h("button", { class: "chip" + (genreModus === "alle" ? " aktiv" : ""), onclick: () => { genreModus = "alle"; zeichne(); } }, "Alle gewählten"),
        h("button", { class: "chip" + (genreModus === "eines" ? " aktiv" : ""), onclick: () => { genreModus = "eines"; zeichne(); } }, "Eines davon"));
      const liste = verfuegbar.length
        ? verfuegbar.map((g) => h("label", { class: "mehr-eintrag" }, h("input", { type: "checkbox", value: g.name, checked: genres.includes(g.name), onchange: (e) => { genres = e.target.checked ? genres.concat([g.name]) : genres.filter((x) => x !== g.name); zeichne(); } }), h("span", { class: "gname" }, g.name), h("span", { class: "zahl" }, String(g.anzahl))))
        : [h("p", { class: "leer" }, "Noch keine Genres. Sie kommen mit den Titeln, oder du fügst eigene im Profil hinzu.")];
      gWrap.append(h("div", { class: "mehr-liste genre-liste" }, modus, h("div", { class: "genre-scroll" }, liste), genres.length ? h("button", { class: "link", onclick: () => { genres = []; zeichne(); } }, "Auswahl zurücksetzen") : null));
    }
    genreLeiste.append(gWrap, weitereFilter, ...genres.map((g) => h("button", { class: "chip aktiv klein", title: "Entfernen", onclick: () => { genres = genres.filter((x) => x !== g); zeichne(); } }, g + " ×")));
    if (genres.length > 1) genreLeiste.append(h("span", { class: "hinweis" }, genreModus === "alle" ? "Titel mit allen gewählten Genres" : "Titel mit mindestens einem der Genres"));
    genreLeiste.append(kachelAnsicht.menue);
    const neueListe = genreLeiste.querySelector(".genre-scroll");
    if (neueListe) { neueListe.scrollTop = stelle; const f = fokus !== null && [...neueListe.querySelectorAll("input")].find((x) => x.value === fokus); if (f) f.focus({ preventScroll: true }); }
    zeichneWeitere(alleTitel, !!fp);
    zeichneFilter();
    leeren(raster);
    const q = text.trim();
    inNotiz = new Set();
    const gefunden = (t) => { if (!q) return true; const r = suchTreffer(t, q, ((bib.zustand.gruppen || {})[t.gruppe] || {}).name || ""); if (r === "notiz") inNotiz.add(t.id); return !!r; };
    const gefiltert = alleTitel.filter((t) => (art === "alle" || t.art === art) && passtZuFilter(t, { jahr, wertung: wertungAb, favorit }) && gefunden(t));
    let liste = filtereNachGenres(gefiltert, genres, genreModus);
    if (fp && sortFremd === "unterschied") liste = liste.slice().sort((a, b) => (unterschied(zeilen.get(b.id)) ?? -1) - (unterschied(zeilen.get(a.id)) ?? -1) || a.titel.localeCompare(b.titel, "de"));
    else liste = sortiereTitel(liste, fp ? sortFremd : sortierung);
    const gesamt = alleTitel.length;
    if (!liste.length) {
      raster.append(h("p", { class: "leer" }, fp ? "Hier ist nichts, was zu deiner Auswahl passt." : ansicht === "geplant" && !gesamt ? "Hier landen Titel, die du noch anschauen willst. Beim Hinzufügen oder im Profil eines anderen wählst du „Noch anschauen“." : ansicht === "schaut" && !gesamt ? "Hier landet, was du gerade schaust, mit deinem Stand („Folge 7 von 12“). Wähle beim Hinzufügen „Schaue gerade“ oder ändere den Status auf der Seite eines Titels." : gesamt ? "Nichts gefunden." : "Noch leer. Tippe oben auf „Hinzufügen“ und suche deinen ersten Titel."));
      return;
    }
    if (fp) { zeichneFremde(fp, liste); return; }
    // Was gerade laeuft, steht einzeln da (nicht im Ordner), damit "+1 Folge" direkt erreichbar ist.
    if (ansicht === "schaut") { raster.append(...liste.map(kachel)); return; }
    const eintraege = gruppiere(liste, bib.zustand.gruppen);
    // Anzahl und Wertung eines Ordners zaehlen alle seine Titel, nicht nur die in diesem Reiter
    for (const e of eintraege) if (e.typ === "ordner") zaehleGanz(e, bib.zustand);
    for (const e of sortiereEintraege(eintraege, sortierung)) raster.append(e.typ === "ordner" ? ordnerKachel(e) : kachel(e.t));
  }
  // Fremde Bibliothek: Ordner des anderen als eine Kachel, Antippen zeigt ihren Inhalt.
  function zeichneFremde(fp, liste) {
    const ordner = fp.gruppen || {};
    if (ordnerFremd && ordner[ordnerFremd]) {
      raster.append(h("div", { class: "ordner-kopf" }, h("button", { type: "button", class: "link", onclick: () => { ordnerFremd = null; zeichne(); } }, "← Alle Titel"), h("strong", null, ordner[ordnerFremd].name)));
      for (const t of liste) if (t.gruppe === ordnerFremd) raster.append(fremdKachel(zeilen.get(t.id)));
      return;
    }
    // Gleich einsortiert wie in der eigenen Bibliothek (Ordner nach Schnitt bzw. Name); "Unterschied" behaelt seine Reihenfolge.
    for (const e of sortiereEintraege(gruppiere(liste, ordner), sortFremd)) {
      if (e.typ !== "ordner") { raster.append(fremdKachel(zeilen.get(e.t.id))); continue; }
      const gid = e.id, drin = e.titel, w = e.gesamt;
      raster.append(h("button", { type: "button", class: "kachel ordner", "aria-label": "Ordner " + ordner[gid].name + " öffnen", onclick: () => { ordnerFremd = gid; zeichne(); } },
        h("div", { class: "kachel-bild" }, (() => { const b = drin.map((x) => (zeilen.get(x.id).mein || {}).bild).find(Boolean); return titelBild({ titel: ordner[gid].name, art: drin[0].art, bild: b }); })(), h("span", { class: "ordner-zeichen", "aria-hidden": "true" }, symbol("ordner"))),
        h("div", { class: "kachel-text" }, h("strong", null, ordner[gid].name), h("span", null, drin.length + " Titel"), w !== null ? h("span", { class: "wertung" }, "★ " + formatWertung(w)) : h("span", { class: "unbewertet" }, "nicht bewertet"))));
    }
  }
  const umschalter = h("div", { class: "umschalter", role: "tablist" });
  function zeichneUmschalter() {
    leeren(umschalter);
    const fremde = bib.fremdeProfile();
    if (fremde.length) {
      umschalter.append(h("label", { class: "profilwahl" }, "Bibliothek von ",
        h("select", { "aria-label": "Bibliothek von", onchange: (e) => { von = e.target.value; ordnerFremd = null; art = "alle"; genres = []; beziehung = "alle"; zeichne(); } },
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
    for (const [k, name, zahl] of [["gesehen", "Angeschaut", zahlVon("gesehen")], ["schaut", "Schaue gerade", zahlVon("schaut")], ["geplant", "Noch anschauen", zahlVon("geplant")]])
      umschalter.append(h("button", { type: "button", role: "tab", class: "chip" + (ansicht === k ? " aktiv" : ""), "aria-selected": String(ansicht === k), onclick: () => { ansicht = k; art = "alle"; genres = []; zeichne(); } }, name + " ", h("span", { class: "zahl" }, "(" + zahl + ")")));
    umschalter.append(info("„Angeschaut“ sind Titel, die du schon gesehen hast und bewertest; dort steht auch Abgebrochenes. „Schaue gerade“ merkt sich, bei welcher Folge du bist. „Noch anschauen“ ist deine Merkliste: Dort stehen Titel ohne Bewertung, sie zählen in keinem Mittelwert und werden nicht geteilt. Im Schnellmenü eines Titels (Text antippen) oder auf seiner Seite änderst du den Status. Mehrere auf einmal: Halte einen Titel lange gedrückt, tippe weitere an und wähle unten, was damit passieren soll."));
  }
  root.append(verlustLeiste(ctx.bib.zustand) || "", sicherungsLeiste(ctx) || "", h("h2", { class: bib.fremdeProfile().length ? "handy-unsichtbar" : "" }, "Bibliothek"), umschalter,
    h("div", { class: "such-zeile" }, suchfeld, filterKnopf), gewaehlt, filterFeld, raster);
  filterFeld.append(h("div", { class: "leiste" }, chips, auswahl), genreLeiste);
  zeichne();
  if (alt.y) scrollTo(0, alt.y);
  ctx.beimSchliessen.add(() => { ctx.bibliothekAnsicht = { von, beziehung, sortFremd, ansicht, art, text, genres, ordnerFremd, genreModus, jahr, wertungAb, favorit, y: scrollY }; });
}
