// Ordner fuer zusammengehoerige Titel: Hinweis "gehoert zu einer Reihe", Auswahl der Teile und Uebersicht.
import { h, leeren, info, beiEnter } from "./dom.js";
import { titelBild } from "./titelbild.js";
import { ladeBundle, serienOrdnerId } from "../sources/bundle.js";
import { netzText } from "../sources/gemeinsam.js";
import { passtZuSuche } from "../suchtext.js";
import { merkeBundle, ordnerWertung, gruppeVon, teilId, mitglieder, staffelnMitDaten, uebernehmeSerie, inOrdner, ausOrdner, benenneOrdner, setzeOrdnerBild, anzahlText, loeseOrdner } from "../gruppen.js";
import { staffelNr } from "../sources/folgen.js";
import { gesamtWertung, istGeplant } from "../model.js";
import { statusVon, statusName, standText } from "../status.js";
import { formatWertung } from "../sortierung.js";
import { bildWahl } from "./bildwahl.js";
import { zeigeRueckgaengig } from "./rueckgaengig.js";
import { mehrfachAuswahl } from "./mehrfach.js";

const FORMAT = { TV: "Serie", TV_SHORT: "Kurzserie", MOVIE: "Film", OVA: "OVA", ONA: "Web-Serie", SPECIAL: "Special", STAFFEL: "Staffel", MANGA: "Manga", NOVEL: "Roman", ONE_SHOT: "One-Shot" };
const teilText = (x) => [FORMAT[x.format], x.offen ? (x.jahr ? "angekündigt für " + x.jahr : "angekündigt") : x.jahr, x.folgen ? x.folgen + (x.folgen === 1 ? " Folge" : " Folgen") : null].filter(Boolean).join(" · ");
const bildVon = (x) => titelBild(x, { klein: true });

// Je Titel nur einmal pro Sitzung bei der Quelle nachfragen
export function hole(ctx, t) {
  const merk = ctx.bundles || (ctx.bundles = new Map());
  const id = teilId(t);
  if (!merk.has(id)) merk.set(id, ladeBundle(t, { tmdbKey: ctx.tmdbKey }).catch((e) => { merk.delete(id); throw e; }));
  return merk.get(id);
}

// Gibt es zu diesem Titel schon einen Ordner?
export function ordnerZu(zustand, t) {
  const gruppen = zustand.gruppen || {};
  const da = zustand.titel[teilId(t)];
  return [da && da.gruppe, gruppeVon(zustand, teilId(t)), serienOrdnerId(t)].find((id) => id && Object.hasOwn(gruppen, id)) || null;
}

// Auf Vorschau und Profil: erscheint nur, wenn es weitere Teile gibt.
export function reiheHinweis(ctx, t) {
  const box = h("div", { class: "reihe-hinweis", hidden: true });
  const gid = ordnerZu(ctx.bib.zustand, t);
  const zeige = (...kinder) => { box.hidden = false; leeren(box); box.append(...kinder); };
  const da = ctx.bib.zustand.titel[teilId(t)];
  if (gid) { zeige(h("span", null, (da && da.gruppe !== gid ? "Passt zum Ordner „" : "Gehört zum Ordner „") + ctx.bib.zustand.gruppen[gid].name + "“."), h("a", { class: "knopf-link", href: "#/ordner/" + encodeURIComponent(gid) }, "Ordner öffnen")); return box; }
  hole(ctx, t).then((b) => {
    if (!b) return;
    const serie = b.teile[0].format === "STAFFEL";
    zeige(h("span", null, serie ? "Diese Serie hat " + b.teile.length + " Staffeln." : "Es gibt eine ganze Reihe: " + b.teile.length + " Teile."),
      h("button", { type: "button", class: "sekundaer", onclick: () => { ctx.reihe = { bundle: b, von: teilId(t) }; ctx.gehe("#/reihe"); } }, serie ? "Staffeln ansehen und auswählen" : "Teile ansehen und auswählen"));
  }).catch(() => { /* ohne Netz: kein Hinweis */ });
  return box;
}

// Auf dem Profil: Titel (auch selbst angelegte) von Hand in einen Ordner legen oder herausnehmen.
export function ordnerWahl(ctx, t) {
  const z = ctx.bib.zustand;
  const fehler = h("p", { class: "hinweis fehler", role: "alert" });
  const sichere = async () => { try { await ctx.speichern(); } catch (_) {} ctx.neu(); };
  if (t.gruppe && (z.gruppen || {})[t.gruppe]) return h("p", null, h("button", { type: "button", class: "link", onclick: () => { ausOrdner(z, t.id); sichere(); } }, "Aus dem Ordner nehmen"));
  const ordner = Object.entries(z.gruppen || {}).sort((a, b) => a[1].name.localeCompare(b[1].name, "de"));
  const name = h("input", { type: "text", maxlength: 200, value: t.titel, "aria-label": "Name des neuen Ordners" });
  const neu = h("label", null, "Name des neuen Ordners", name);
  const wahl = h("select", { "aria-label": "Ordner wählen", onchange: () => { neu.hidden = wahl.value !== ""; } }, h("option", { value: "" }, "Neuer Ordner …"), ordner.map(([id, g]) => h("option", { value: id }, g.name)));
  const hinein = () => { try { inOrdner(z, t.id, { gid: ordner.length ? wahl.value : "", name: name.value }); sichere(); } catch (e) { fehler.textContent = e.message; } };
  beiEnter(name, hinein);
  return h("details", { class: "ordner-wahl" }, h("summary", null, "In einen Ordner legen"),
    h("div", { class: "formular" }, ordner.length ? h("label", null, "Ordner", wahl) : null, neu, fehler,
      h("button", { type: "button", class: "sekundaer", onclick: hinein }, "Hineinlegen")));
}

export function zeigeReihe(root, ctx) {
  if (!ctx.reihe) { ctx.ersetze("#/neu"); return; }
  const { bundle, von } = ctx.reihe;
  const z = ctx.bib.zustand;
  const wahlen = new Map();
  // Eine schon als Ganzes bewertete Serie: ihre Staffeln wandern beim Speichern mit in den Ordner.
  const alt = von && Object.hasOwn(z.titel, von) && serienOrdnerId(z.titel[von]) === bundle.id && staffelNr(z.titel[von]) === null ? z.titel[von] : null;
  const wandert = alt ? staffelnMitDaten(alt) : new Set();
  const fehler = h("p", { class: "hinweis fehler", role: "alert" });
  const speichern = h("button", { type: "button", class: "haupt ordner-speichern" });
  const zaehle = () => [...wahlen.values()].filter((s) => s.value).length;
  const beschrifte = () => { const n = zaehle(); speichern.textContent = n ? "Ordner speichern (" + n + " neu)" : "Ordner speichern"; };
  const zeilen = bundle.teile.map((x) => {
    const id = teilId(x);
    const da = Object.hasOwn(z.titel, id);
    let rechts;
    if (da) rechts = h("span", { class: "schon" }, istGeplant(z.titel[id]) ? "✓ auf der Merkliste" : statusVon(z.titel[id]) === "schaut" ? "✓ schaust du gerade" : "✓ in der Bibliothek");
    else if (wandert.has(staffelNr(x))) rechts = h("span", { class: "schon" }, "✓ deine Bewertung wird übernommen");
    else {
      const s = h("select", { "aria-label": x.titel + " hinzufügen als", onchange: beschrifte },
        [["", "Nicht hinzufügen"], ...(x.offen ? [] : [["gesehen", "Angeschaut"], ["schaut", "Schaue gerade"]]), ["geplant", "Noch anschauen"]].map(([w, n]) => h("option", { value: w, selected: w === (id === von ? (x.offen ? "geplant" : "gesehen") : "") }, n)));
      wahlen.set(id, s); rechts = s;
    }
    return h("li", { class: "teil" }, bildVon(x), h("div", { class: "teil-text" }, h("strong", null, x.titel), h("span", null, teilText(x)), rechts));
  });
  const alle = (wert, name) => h("button", { type: "button", class: "chip", onclick: () => { for (const s of wahlen.values()) if ([...s.options].some((o) => o.value === wert)) s.value = wert; beschrifte(); } }, name);
  speichern.addEventListener("click", async () => {
    fehler.textContent = "";
    if (!zaehle() && !wandert.size && !bundle.teile.some((x) => Object.hasOwn(z.titel, teilId(x)))) { fehler.textContent = "Wähle mindestens einen Teil aus."; return; }
    const neu = [...wahlen].filter(([, s]) => s.value), gesehen = neu.filter(([, s]) => s.value === "gesehen").map(([id]) => id);
    const laeuft = neu.length === 1 && neu[0][1].value === "schaut" ? neu[0][0] : null;
    merkeBundle(ctx.bib, bundle, Object.fromEntries([...wahlen].map(([id, s]) => [id, s.value])));
    if (alt) uebernehmeSerie(ctx.bib, alt.id, bundle);
    try { await ctx.speichern(); } catch (_) { return; }
    ctx.reihe = null; ctx.vorschau = null;
    // Genau ein Teil neu angeschaut: gleich bewerten (zurueck geht es von dort in den Ordner)
    ctx.ersetze(gesehen.length === 1 && Object.hasOwn(z.titel, gesehen[0]) ? "#/titel/" + encodeURIComponent(gesehen[0]) + "?aktion=sichtung" : laeuft ? "#/titel/" + encodeURIComponent(laeuft) : "#/ordner/" + encodeURIComponent(bundle.id));
  });
  beschrifte();
  root.append(h("a", { href: "#/neu", class: "zurueck", onclick: (e) => { e.preventDefault(); history.back(); } }, "← Zurück"), h("h2", null, bundle.name),
    h("p", { class: "hinweis" }, "Wähle, was in den Ordner soll. Den Rest merkt sich MyMedialog, du kannst ihn später dazunehmen."),
    wahlen.size ? h("div", { class: "chips" }, alle("gesehen", "Alle: angeschaut"), alle("geplant", "Alle: noch anschauen"), alle("", "Nichts")) : "",
    h("ul", { class: "teile" }, zeilen), fehler, speichern);
}

// Ordner aufloesen mit Nachfrage (Ordnerseite und Schnellmenue der Bibliothek).
export async function loeseMitFrage(ctx, gid, danach) {
  const name = ctx.bib.zustand.gruppen[gid].name;
  if (!confirm("Ordner „" + name + "“ auflösen? Deine Titel und Bewertungen bleiben erhalten.")) return;
  loeseOrdner(ctx.bib.zustand, gid);
  try { await ctx.speichern(); } catch (_) { /* Alarm erscheint oben */ }
  danach();
  zeigeRueckgaengig(ctx, "Ordner „" + name + "“ aufgelöst.");
}

export function zeigeOrdner(root, ctx, gid) {
  const z = ctx.bib.zustand;
  const g = (z.gruppen || {})[gid];
  if (!g) { if (history.length > 1) history.back(); else ctx.ersetze("#/"); return; }
  const meldung = h("p", { class: "hinweis", "aria-live": "polite" });
  const drin = mitglieder(z, gid);
  const teile = new Map(g.teile.map((x) => [teilId(x), x]));
  const anzahl = drin.filter((t) => teile.has(teilId(t))).length;
  const w = ordnerWertung(drin);
  const bewertet = drin.filter((t) => gesamtWertung(t) !== null).length;
  const speichereUndZeige = async () => { try { await ctx.speichern(); } catch (_) {} ctx.neu(); };
  // Nur die eigenen Titel; alle Teile der Reihe stehen erst unter "Teile ansehen und auswählen".
  const zeilen = drin.map((t) => {
    const x = teile.get(teilId(t));
    const wert = gesamtWertung(t);
    return h("li", { class: "teil" }, bildVon(t), h("div", { class: "teil-text" },
      h("a", { href: "#/titel/" + encodeURIComponent(t.id) }, h("strong", null, t.titel)),
      h("span", null, x ? (x.vonHand ? x.jahr || "Selbst hinzugefügt" : teilText(x)) : "Ganze Serie · dein früherer Gesamteindruck"),
      h("span", { class: wert !== null ? "wertung" : "unbewertet" }, wert !== null ? "★ " + formatWertung(wert) : statusVon(t) !== "gesehen" ? statusName(t) : "noch nicht bewertet"),
      statusVon(t) === "schaut" || statusVon(t) === "abgebrochen" ? h("span", { class: "vermerk" }, [wert !== null ? statusName(t) : null, standText(z, t)].filter(Boolean).join(" · ")) : null));
  });

  // Mehrere Teile auswaehlen wie in der Bibliothek: lange druecken oder der Knopf.
  const teileListe = h("ul", { class: "teile waehlbar" }, zeilen);
  // Ist der Ordner danach leer: erst den Schritt der Auswahl im Verlauf verlassen, dann zur Bibliothek.
  const danach = () => { if ((ctx.bib.zustand.gruppen || {})[gid]) ctx.neu(); else addEventListener("popstate", () => ctx.ersetze("#/"), { once: true }); };
  const mehrfach = mehrfachAuswahl(ctx, teileListe, { neu: danach, kachel: ".teil" });
  drin.forEach((t, i) => mehrfach.merke(zeilen[i], [t.id]));

  // Name und Bild des Ordners; was offen war, bleibt beim Neuzeichnen offen.
  const offen = ctx.ordnerOffen && ctx.ordnerOffen.gid === gid ? ctx.ordnerOffen : (ctx.ordnerOffen = { gid, alles: false, name: false, dazu: false, weg: false, bild: false, wahl: new Set() });
  const merke = (k) => ({ open: offen[k], ontoggle: (e) => { offen[k] = e.target.open; } });
  const nameFeld = h("input", { type: "text", maxlength: 200, value: g.name, "aria-label": "Name des Ordners" });
  const nameFehler = h("p", { class: "hinweis fehler", role: "alert" });
  const umbenennen = () => { try { benenneOrdner(z, gid, nameFeld.value); offen.name = false; speichereUndZeige(); } catch (e) { nameFehler.textContent = e.message; } };
  nameFeld.addEventListener("keydown", (e) => { if (e.key === "Enter") umbenennen(); });
  const frei = Object.values(z.titel).filter((t) => !t.gruppe).sort((a, b) => a.titel.localeCompare(b.titel, "de"));
  const liste = h("ul", { class: "dazu-liste" });
  const filter = h("input", { type: "search", placeholder: "In deiner Bibliothek suchen…", "aria-label": "Titel zum Dazulegen suchen", oninput: () => zeigeFrei() });
  // Mehrere Titel ankreuzen (bleibt beim Suchen erhalten), dann auf einmal dazulegen.
  const dazu = h("button", { type: "button", class: "haupt", onclick: () => { for (const id of offen.wahl) if (z.titel[id] && !z.titel[id].gruppe) inOrdner(z, id, { gid }); offen.wahl.clear(); speichereUndZeige(); } });
  const zaehleWahl = () => { dazu.disabled = !offen.wahl.size; dazu.textContent = offen.wahl.size ? offen.wahl.size + " Titel dazulegen" : "Titel ankreuzen zum Dazulegen"; };
  function zeigeFrei() {
    const q = filter.value.trim();
    const passt = frei.filter((t) => !q || [t.titel].concat(t.titelAlt || []).some((n) => passtZuSuche(n, q)));
    leeren(liste);
    liste.append(...passt.slice(0, 30).map((t) => h("li", null, h("label", { class: "haken" },
      h("input", { type: "checkbox", checked: offen.wahl.has(t.id), onchange: (e) => { if (e.target.checked) offen.wahl.add(t.id); else offen.wahl.delete(t.id); zaehleWahl(); } }),
      h("span", { class: "haken-text" }, t.titel + (t.jahr ? " (" + t.jahr + ")" : ""))))));
    if (!passt.length) liste.append(h("li", null, h("span", { class: "hinweis" }, frei.length ? "Nichts gefunden." : "Alle deine Titel sind schon in Ordnern.")));
    else if (passt.length > 30) liste.append(h("li", null, h("span", { class: "hinweis" }, "Weitere findest du über die Suche oben.")));
    zaehleWahl();
  }
  zeigeFrei();
  const bild = bildWahl({ start: g.bild || null, beiAenderung: (b) => { if ((b || null) === (g.bild || null)) return; setzeOrdnerBild(z, gid, b); speichereUndZeige(); } });
  const abschnitte = [
    h("details", merke("dazu"), h("summary", null, "Titel aus der Bibliothek dazulegen"), h("div", { class: "formular" }, filter, liste, frei.length ? dazu : null)),
    drin.length ? h("details", merke("weg"), h("summary", null, "Titel aus dem Ordner nehmen"), h("p", { class: "hinweis" }, "Der Titel und deine Bewertung bleiben in deiner Bibliothek."),
      h("ul", { class: "dazu-liste" }, drin.map((t) => h("li", null, h("span", null, t.titel), h("button", { type: "button", class: "chip klein", "aria-label": t.titel + " aus dem Ordner nehmen", onclick: () => { ausOrdner(z, t.id); speichereUndZeige(); } }, "Herausnehmen"))))) : null,
    h("details", merke("name"), h("summary", null, "Ordner umbenennen"), h("div", { class: "formular" }, nameFeld, nameFehler, h("button", { type: "button", class: "sekundaer", onclick: umbenennen }, "Name speichern"))),
    h("details", merke("bild"), h("summary", null, "Ordnerbild ändern"), h("p", { class: "hinweis" }, "Ohne eigenes Bild zeigt der Ordner das Bild des zuerst erschienenen Titels."), bild)];

  const suche = h("button", { type: "button", class: "sekundaer", onclick: async () => {
    meldung.textContent = "Suche läuft …"; suche.disabled = true;
    try {
      const x = g.teile.find((y) => !y.vonHand && y.art !== "buch") || g.teile[0];
      const b = await ladeBundle(x, { tmdbKey: ctx.tmdbKey });
      const bekannt = new Set(g.teile.map(teilId));
      const neu = b ? b.teile.filter((y) => !bekannt.has(teilId(y))) : [];
      if (!neu.length) { meldung.textContent = "Nichts Neues. Der Ordner kennt alle Teile."; suche.disabled = false; return; }
      g.teile = g.teile.concat(neu);
      await ctx.speichern();
      meldung.textContent = neu.length + (neu.length === 1 ? " neuer Teil" : " neue Teile") + " gefunden. Unter „Teile ansehen und auswählen“ kannst du sie hinzufügen."; suche.disabled = false;
    } catch (e) { meldung.textContent = "Nachsehen nicht möglich: " + netzText(e); suche.disabled = false; }
  } }, "Nach neuen Teilen suchen");
  root.append(h("a", { href: "#/", class: "zurueck" }, "← Bibliothek"), h("h2", null, g.name),
    h("p", { class: "gesamt" }, w !== null ? "★ " + formatWertung(w) + " (Durchschnitt aus " + bewertet + (bewertet === 1 ? " bewerteten Teil)" : " bewerteten Teilen)") : "noch nicht bewertet"),
    h("p", { class: "hinweis" }, anzahlText(g, anzahl, drin.filter((t) => teile.has(teilId(t)) && statusVon(t) === "gesehen").length) + (g.teile.every((x) => x.vonHand) ? " in diesem Ordner. " : ". "), info("Jeden Teil bewertest du einzeln. Die Wertung des Ordners ist der Durchschnitt der bewerteten Teile.")),
    zeilen.length ? teileListe : h("p", { class: "leer" }, "Noch nichts in diesem Ordner."),
    h("div", { class: "zeile breit" }, zeilen.length ? h("button", { type: "button", class: "sekundaer", onclick: () => mehrfach.beginne() }, "Mehrere auswählen") : null,
      g.teile.some((x) => !Object.hasOwn(z.titel, teilId(x))) || g.teile.some((x) => !x.vonHand) ? h("button", { type: "button", class: "haupt", onclick: () => { ctx.reihe = { bundle: { id: gid, name: g.name, teile: g.teile }, von: null }; ctx.gehe("#/reihe"); } }, "Teile ansehen und auswählen") : null),
    // Alles zum Aendern steckt hinter einem Knopf, damit die Seite ruhig bleibt.
    h("details", { class: "ordner-pflege", ...merke("alles") }, h("summary", null, "Ordner bearbeiten"),
      h("div", { class: "zeile" },
        g.teile.some((x) => !x.vonHand) ? suche : null,
        h("button", { type: "button", class: "sekundaer", onclick: () => ctx.gehe("#/eigen?ordner=" + encodeURIComponent(gid)) }, "Eigenen Titel hinzufügen")),
      meldung, abschnitte,
      h("p", null, h("button", { type: "button", class: "link gefahr", onclick: () => loeseMitFrage(ctx, gid, () => ctx.gehe("#/")) }, "Ordner auflösen"))));
  if (offen.zeige) { const ziel = { name: nameFeld, dazu: filter, bild }[offen.zeige]; delete offen.zeige; setTimeout(() => { const d = ziel.closest("details"); if (d) d.scrollIntoView({ block: "start" }); }, 0); } // aus dem Schnellmenue der Bibliothek
}
