// Mehrere Titel der eigenen Bibliothek auswaehlen: lange auf eine Kachel druecken (oder "Mehrere auswählen" im Schnellmenue),
// weitere antippen, dann unten Status, Ordner, Genres, Favorit oder Löschen. Ein Ordner zaehlt als alle Titel, die er in dieser Ansicht zeigt.
import { h } from "./dom.js";
import { symbol } from "./symbole.js";
import { STATUS, setzeStatus } from "../status.js";
import { inOrdner, ausOrdner } from "../gruppen.js";
import { genreWahl } from "./genrewahl.js";
import { genresVon, normalisiereGenres, eigenesGenreHinzufuegen, eigenesGenreEntfernen } from "../genres.js";
import { loescheTitel } from "../rueckgaengig.js";
import { zeigeRueckgaengig } from "./rueckgaengig.js";

const LANGE = 450, WACKELN = 10; // ms bis zur Auswahl; px, die der Finger dabei wandern darf
const anzahl = (n) => n + " Titel";

export function mehrfachAuswahl(ctx, raster, { neu, vorher = () => {}, kachel: wahlTeil = ".kachel" }) {
  const { bib } = ctx, z = () => bib.zustand;
  const kacheln = new Map(); // Kachel -> Kennungen ihrer Titel
  let an = false, wahl = new Set(), uhr = null, start = null, schluckeKlick = false, finger = false, feld = null; // feld: "status" | "ordner" | "genres"
  const leiste = h("div", { class: "auswahl-leiste", role: "region", "aria-label": "Ausgewählte Titel" });

  let rest = []; // Kennungen der Titel, deren Kacheln erst beim Scrollen gezeichnet werden
  const alleIds = () => [...kacheln.values()].flat().concat(rest);
  const ganz = (ids) => ids.length > 0 && ids.every((id) => wahl.has(id));
  function markiere() {
    raster.classList.toggle("waehlt", an);
    for (const [k, ids] of kacheln) {
      const drin = an && ganz(ids);
      k.classList.toggle("ausgewaehlt", drin);
      let zeichen = k.querySelector(".wahl-zeichen");
      if (an && !zeichen) k.append(zeichen = h("span", { class: "wahl-zeichen", role: "img" }));
      if (!an && zeichen) zeichen.remove();
      if (an) { zeichen.textContent = drin ? "✓" : ""; zeichen.setAttribute("aria-label", drin ? "ausgewählt" : "nicht ausgewählt"); }
    }
  }
  function zeichneLeiste() {
    const n = wahl.size, titel = [...wahl].map((id) => z().titel[id]).filter(Boolean), alle = alleIds(), alleDrin = ganz(alle), nurFavoriten = n > 0 && titel.every((t) => t.favorit);
    if (!n) feld = null;
    const knopf = (k, zeichen, name) => h("button", { type: "button", class: "sekundaer" + (feld === k ? " offen" : ""), disabled: !n, "aria-expanded": String(feld === k), onclick: () => { feld = feld === k ? null : k; zeichneLeiste(); } }, symbol(zeichen), name);
    leiste.replaceChildren(...[
      h("div", { class: "auswahl-kopf" }, h("button", { type: "button", class: "auswahl-zu", "aria-label": "Auswahl beenden", onclick: () => beende() }, "×"),
        h("strong", { role: "status" }, n ? n + " ausgewählt" : "Titel antippen"),
        h("button", { type: "button", class: "auswahl-alle", onclick: () => { wahl = new Set(alleDrin ? [] : alle); zeige(); } }, alleDrin ? "Keine" : "Alle")),
      feld ? { status: zuStatus, ordner: zuOrdner, genres: zuGenres }[feld](titel) : null,
      h("div", { class: "auswahl-knoepfe" },
        knopf("status", "status", "Status"), knopf("ordner", "ordner", "Ordner"), knopf("genres", "genres", "Genres"),
        h("button", { type: "button", class: "sekundaer", disabled: !n, onclick: () => tue((t) => { if (nurFavoriten) delete t.favorit; else t.favorit = true; }, nurFavoriten ? "keine Favoriten mehr" : "als Favorit gemerkt") }, symbol("herz", nurFavoriten ? "voll" : ""), "Favorit"),
        h("button", { type: "button", class: "sekundaer gefahr", disabled: !n, onclick: () => loesche(titel) }, symbol("weg"), "Löschen")),
    ].filter(Boolean));
    document.body.style.setProperty("--auswahl-hoehe", leiste.offsetHeight + "px"); // damit auch die letzte Kachel ueber der Leiste erreichbar ist
  }
  const zuStatus = () => h("div", { class: "auswahl-ziele" }, h("strong", null, "Verschieben nach"),
    h("div", { class: "auswahl-status" }, STATUS.map(([k, n]) => h("button", { type: "button", class: "sekundaer", onclick: () => tue((t) => setzeStatus(z(), t, k), "nach „" + n + "“ verschoben") }, n))));
  // Angehakt ist, was alle Gewaehlten haben. Jeder Tipp gilt sofort und ist ein eigener Schritt fuer "Rueckgaengig".
  function zuGenres(titel) {
    const alleHaben = (hole) => titel.map(hole).reduce((a, b) => { const da = new Set(b.map((g) => g.toLowerCase())); return a.filter((g) => da.has(g.toLowerCase())); });
    const umschalten = async (name, dazu) => {
      for (const t of titel) {
        const hat = genresVon(t).some((g) => g.toLowerCase() === name.toLowerCase());
        if (dazu && !hat) t.eigeneGenres = eigenesGenreHinzufuegen(t, name).eigeneGenres; else if (!dazu) t.eigeneGenres = eigenesGenreEntfernen(t, name).eigeneGenres;
      }
      try { await ctx.speichern(); } catch (_) { /* Alarm erscheint oben */ }
    };
    const arten = new Set(titel.map((t) => t.art));
    return h("div", { class: "auswahl-ziele" }, h("strong", null, titel.length === 1 ? "Genres" : "Genres für alle " + titel.length + " Titel"),
      genreWahl({ art: arten.size === 1 ? titel[0].art : "", titel: z().titel, hat: () => alleHaben(genresVon), fest: () => alleHaben((t) => normalisiereGenres(t.genres)), umschalten }));
  }
  function zuOrdner(titel) {
    const ordner = Object.entries(z().gruppen || {}).sort((a, b) => a[1].name.localeCompare(b[1].name, "de", { numeric: true }));
    const fehler = h("p", { class: "hinweis fehler", role: "alert" });
    const name = h("input", { type: "text", maxlength: 200, placeholder: "Name des neuen Ordners", "aria-label": "Name des neuen Ordners" });
    const ziel = h("select", { "aria-label": "Ordner wählen", onchange: () => { name.hidden = ziel.value !== ""; } }, h("option", { value: "" }, "Neuer Ordner …"), ordner.map(([id, g]) => h("option", { value: id }, g.name)));
    const hinein = () => {
      let gid = ziel.value;
      if (!gid && !name.value.trim()) { fehler.textContent = "Gib dem Ordner einen Namen."; name.focus(); return; }
      const heisst = gid ? z().gruppen[gid].name : name.value.trim();
      tue((t) => { gid = inOrdner(z(), t.id, { gid, name: heisst }); }, "in „" + heisst + "“");
    };
    name.addEventListener("keydown", (e) => { if (e.key === "Enter") hinein(); });
    return h("div", { class: "auswahl-ziele" }, h("strong", null, "In einen Ordner"), ziel, name, fehler,
      h("button", { type: "button", class: "haupt", onclick: hinein }, "In den Ordner legen"),
      titel.some((t) => t.gruppe) ? h("button", { type: "button", class: "sekundaer", onclick: () => tue((t) => ausOrdner(z(), t.id), "aus dem Ordner genommen") }, "Aus dem Ordner nehmen") : null);
  }
  // Eine Aenderung an allen Gewaehlten ist ein einziger Schritt fuer "Rueckgaengig".
  async function tue(aendere, text) {
    const ids = [...wahl].filter((id) => Object.hasOwn(z().titel, id));
    for (const id of ids) aendere(z().titel[id]);
    beende();
    try { await ctx.speichern(); } catch (_) { /* Alarm erscheint oben */ }
    zeigeRueckgaengig(ctx, anzahl(ids.length) + " " + text + ".");
  }
  function loesche(titel) {
    const b = titel.reduce((s, t) => s + (t.sichtungen || []).length, 0), n = titel.length;
    if (!confirm((n === 1 ? "„" + titel[0].titel + "“" : anzahl(n)) + (b ? " mit " + b + (b === 1 ? " Bewertung" : " Bewertungen") : "") + " löschen?\n\nDu kannst das danach mit „Rückgängig“ zurückholen, solange die App offen ist.")) return;
    tue((t) => loescheTitel(z(), t.id), "gelöscht");
  }

  const zeige = () => { markiere(); zeichneLeiste(); };
  // Die Zurueck-Taste des Handys beendet nur die Auswahl: dafuer liegt ein eigener Schritt im Verlauf.
  const beiZurueck = () => beende(false);
  const beiTaste = (e) => { if (e.key === "Escape") beende(); };
  function beginne(ids = [], oeffne = null) {
    if (an) return;
    vorher(); an = true; wahl = new Set(ids); feld = oeffne;
    history.pushState({ auswahl: true }, "", location.href);
    addEventListener("popstate", beiZurueck); document.addEventListener("keydown", beiTaste);
    document.body.classList.add("waehlt-aus"); document.body.append(leiste);
    zeige();
  }
  function beende(zurueck = true) {
    if (!an) return;
    an = false; wahl = new Set();
    removeEventListener("popstate", beiZurueck); document.removeEventListener("keydown", beiTaste);
    document.body.classList.remove("waehlt-aus"); leiste.remove();
    if (zurueck && history.state && history.state.auswahl) history.back();
    if (raster.isConnected) neu(); // Genres koennen sich geaendert haben
  }
  const kachelVon = (e) => { const k = e.target.closest && e.target.closest(wahlTeil); return k && kacheln.has(k) ? k : null; };

  const stopp = () => { clearTimeout(uhr); uhr = null; };
  raster.addEventListener("pointerdown", (e) => {
    schluckeKlick = false; stopp(); finger = e.pointerType !== "mouse";
    const k = kachelVon(e);
    if (an || !k || e.button || !e.isPrimary || e.target.closest(".schnellmenue,.stand")) return;
    start = [e.clientX, e.clientY];
    uhr = setTimeout(() => { uhr = null; schluckeKlick = true; beginne(kacheln.get(k)); try { navigator.vibrate && navigator.vibrate(15); } catch (_) { /* nur ein Extra */ } }, LANGE);
  });
  raster.addEventListener("pointermove", (e) => { if (uhr && Math.hypot(e.clientX - start[0], e.clientY - start[1]) > WACKELN) stopp(); });
  for (const art of ["pointerup", "pointercancel", "pointerleave", "dragstart"]) raster.addEventListener(art, stopp);
  raster.addEventListener("contextmenu", (e) => { if (finger && kachelVon(e)) e.preventDefault(); }); // sonst oeffnet Android das Link-Menue
  raster.addEventListener("click", (e) => {
    if (schluckeKlick) { schluckeKlick = false; e.preventDefault(); e.stopPropagation(); return; } // das Loslassen nach dem langen Druecken
    if (!an) return;
    e.preventDefault(); e.stopPropagation();
    const k = kachelVon(e);
    if (!k) return;
    const ids = kacheln.get(k), drin = ganz(ids);
    for (const id of ids) if (drin) wahl.delete(id); else wahl.add(id);
    zeige();
  }, true);
  ctx.beimSchliessen.add(() => setTimeout(() => { if (!raster.isConnected) beende(false); }, 0)); // andere Seite offen

  return {
    get aktiv() { return an; },
    beginne,
    leere: () => { kacheln.clear(); rest = []; },
    nochNicht: (ids) => { rest = ids; if (an) markiere(); },
    merke: (kachel, ids) => { kacheln.set(kachel, ids); return kachel; },
    // Nach dem Neuzeichnen: Was nicht mehr zu sehen ist, ist auch nicht mehr ausgewaehlt.
    fertig: () => { if (!an) return; const da = new Set(alleIds()); wahl = new Set([...wahl].filter((id) => da.has(id))); zeige(); },
  };
}
