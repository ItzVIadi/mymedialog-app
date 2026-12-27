import { h, info } from "./dom.js";
import { statusVon, setzeStatus, STATUS, weiter, setzeStand, standText, fertig, einheit } from "../status.js";
import { holeBeschreibung } from "../sources/beschreibung.js";
import { laufendeVon } from "../laufend.js";

const adresse = (t) => "#/titel/" + encodeURIComponent(t.id);
const sichere = async (ctx) => { try { await ctx.speichern(); } catch (_) { /* Alarm erscheint oben */ } };

// Fertig geschaut: als angeschaut merken und gleich bewerten. Gibt es schon eine angefangene Bewertung, geht genau die auf.
export async function fertigBewerten(ctx, t, wechsle = ctx.gehe) {
  setzeStatus(ctx.bib.zustand, t, "gesehen");
  await sichere(ctx);
  wechsle(adresse(t) + "?aktion=fertig");
}
const frage = (z, t) => "Das war " + (einheit(z, t) === "Kapitel" ? "das letzte Kapitel" : "die letzte " + einheit(z, t)) + " von „" + t.titel + "“.\n\nAls angeschaut markieren und jetzt bewerten?";

// Balken, "−1" (vertippt) und "+1 Folge" (Kachel und Titelseite). danach: neu zeichnen.
export function standZeile(ctx, t, danach, wechsle) {
  const z = ctx.bib.zustand, e = einheit(z, t), f = t.fortschritt;
  if (!e || !f) return null;
  const plus = h("button", { type: "button", class: "sekundaer plus-eins", "aria-label": "Eine " + e + " weiter: " + t.titel, onclick: async () => {
    if (fertig(t)) { fertigBewerten(ctx, t, wechsle); return; }
    weiter(t); await sichere(ctx);
    if (fertig(t) && confirm(frage(z, t))) { fertigBewerten(ctx, t, wechsle); return; }
    danach();
  } }, fertig(t) ? "Bewerten" : "+1 " + e);
  if (e === "Kapitel") plus.setAttribute("aria-label", "Ein Kapitel weiter: " + t.titel);
  if (fertig(t)) plus.setAttribute("aria-label", "Bewerten: " + t.titel);
  const minus = h("button", { type: "button", class: "sekundaer minus-eins", "aria-label": (e === "Kapitel" ? "Ein " : "Eine ") + e + " zurück: " + t.titel, disabled: !f.folge, onclick: async () => { weiter(t, -1); await sichere(ctx); danach(); } }, "−1");
  return h("div", { class: "stand" }, h("span", { class: "stand-text" }, standText(z, t)), f.von ? h("progress", { value: f.folge, max: f.von, "aria-label": "Fortschritt" }) : null, e === "Seite" ? (fertig(t) ? plus : null) : h("div", { class: "stand-knoepfe" }, minus, plus));
}

const gefragt = new Set(); // je Titel nur einmal pro Sitzung nach der Gesamtzahl fragen
function ergaenzeAnzahl(ctx, t) {
  if (!t.fortschritt || t.fortschritt.von || gefragt.has(t.id) || !["Folge", "Kapitel"].includes(einheit(ctx.bib.zustand, t))) return;
  gefragt.add(t.id);
  holeBeschreibung(t, { tmdbKey: ctx.tmdbKey, rawgKey: ctx.rawgKey }).then(async (b) => {
    const da = ctx.bib.zustand.titel[t.id], f = da && da.fortschritt;
    if (!b || !b.anzahl || !f || f.von || f.folge > b.anzahl) return;
    f.von = b.anzahl; ctx.verlauf.halteFest(true); // selbst nachgetragen, kein eigener Schritt
    await sichere(ctx);
    const auf = document.querySelector(".stand-aendern");
    if (location.hash === adresse(t) && !document.querySelector(".sichtung-form") && !(auf && auf.open)) ctx.neu();
  }).catch(() => { gefragt.delete(t.id); });
}

// Kasten oben auf der Titelseite, solange der Titel nicht einfach "angeschaut" ist.
export function statusBox(ctx, t) {
  const z = ctx.bib.zustand, s = statusVon(t);
  if (s === "gesehen") return null;
  const wechsel = (neu) => async () => { setzeStatus(z, t, neu); await sichere(ctx); ctx.neu(); };
  const bewerten = (text, art = "haupt") => h("button", { class: art, onclick: () => fertigBewerten(ctx, t, ctx.ersetze) }, text);
  if (s === "geplant") return h("div", { class: "geplant-box" }, h("strong", null, "Noch anschauen"), " ", info("Dieser Titel steht auf deiner Merkliste und zählt noch nicht in deine Bewertungen."),
    h("div", { class: "zeile breit" }, bewerten("Angeschaut – jetzt bewerten"), h("button", { class: "sekundaer", onclick: wechsel("schaut") }, "Schaue gerade")));
  if (s === "abgebrochen") return h("div", { class: "geplant-box" }, h("strong", null, "Abgebrochen"), t.fortschritt && t.fortschritt.folge ? " bei " + standText(z, t) : "", " ", info("Der Titel steht bei „Angeschaut“ mit dem Vermerk „Abgebrochen“. Bewerten kannst du ihn, musst du aber nicht."),
    h("div", { class: "zeile" }, h("button", { class: "sekundaer", onclick: wechsel("schaut") }, "Weiterschauen")));
  ergaenzeAnzahl(ctx, t);
  const e = einheit(z, t), f = t.fortschritt || { folge: 0, von: null };
  const folge = h("input", { type: "text", inputmode: "numeric", maxlength: 6, value: f.folge, "aria-label": "Aktueller Stand" });
  const von = h("input", { type: "text", inputmode: "numeric", maxlength: 6, value: f.von || "", placeholder: "unbekannt", "aria-label": "Gesamtzahl" });
  const fehler = h("p", { class: "hinweis fehler", role: "alert" });
  const plural = { Folge: "Folgen", Kapitel: "Kapitel", Seite: "Seiten" }[e];
  return h("div", { class: "geplant-box" }, h("strong", null, "Schaue gerade"), " ", info("Dein Stand ist nur für dich und wird nicht geteilt. Zwischendurch kannst du schon bewerten. Bist du fertig, machst du in derselben Bewertung weiter."),
    standZeile(ctx, t, () => ctx.neu(), ctx.ersetze),
    e ? h("details", { class: "stand-aendern" }, h("summary", null, "Stand ändern"),
      h("form", { class: "stand-form", onsubmit: async (ev) => { ev.preventDefault(); fehler.textContent = ""; try { setzeStand(t, folge.value, von.value); } catch (x) { fehler.textContent = x.message; return; } await sichere(ctx); ctx.neu(); } },
        h("label", null, e, folge), h("label", null, plural + " insgesamt", von), h("button", { class: "sekundaer", type: "submit" }, "Übernehmen")), fehler) : null,
    h("div", { class: "zeile breit" }, fertig(t) && e ? null : bewerten("Fertig – jetzt bewerten", e && t.fortschritt ? "sekundaer" : "haupt"), h("button", { class: "sekundaer", onclick: wechsel("abgebrochen") }, "Abgebrochen")));
}

// Unter "Titel verwalten": jeden Status von Hand setzen.
export function statusWahl(ctx, t) {
  const jetzt = statusVon(t);
  return h("div", { class: "status-wahl" }, h("label", null, "Status ", h("select", { "aria-label": "Status", onchange: async (e) => { if (e.target.value === "gesehen" && (!t.sichtungen.length || (jetzt === "schaut" && laufendeVon(t)))) { fertigBewerten(ctx, t, ctx.ersetze); return; } setzeStatus(ctx.bib.zustand, t, e.target.value); await sichere(ctx); scrollTo(0, 0); ctx.neu(); } }, STATUS.map(([k, n]) => h("option", { value: k, selected: k === jetzt }, n)))),
    " ", info("Gespeicherte Bewertungen bleiben bei jedem Status erhalten. „Noch anschauen“ legt den Titel zurück auf deine Merkliste."));
}
