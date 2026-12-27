import { h, info, leeren } from "./dom.js";
import { symbol } from "./symbole.js";
import { oeffneScanner } from "./scanner.js";
import { lesePaketRoh } from "../paket.js";
import { paketFehlerText } from "../paketfehler.js";
import { paketAusHash, aktualisierungsText, PROFIL_DATEITYPEN } from "../teilen.js";
import { gesamtWertung, woraus, istGeplant } from "../model.js";
import { statusVon } from "../status.js";
import { abgleich } from "../abgleich.js";
import { vergleiche, uebernimm, fehlendes, anzahl, holeTitel } from "../uebernehmen.js";
import { vergleichsBlock, plusHinweis } from "./vergleich.js";
import { formatWertung } from "../sortierung.js";
import { artName } from "../arten.js";

// Nimmt einen Link, einen Link-Text oder reinen Paket-Text und liefert den Paket-Text (oder null).
export function paketTextAus(eingabe) {
  const s = String(eingabe || "").trim();
  const i = s.indexOf("#");
  return paketAusHash(i >= 0 ? s.slice(i) : "#p=" + s);
}

// Bestaetigungsseite: Profil aus Link/Datei pruefen und hinzufuegen
export function zeigeEmpfangen(root, ctx, paket) {
  const { bib } = ctx;
  const meld = h("p", { "aria-live": "polite" }, "Paket wird geprüft …");
  const knoepfe = h("div", { class: "zeile" });
  root.append(h("h2", null, "Profil erhalten"), meld, knoepfe);
  lesePaketRoh(paket).then(({ profil, roh }) => {
    const n = Object.keys(profil.titel).length;
    const gleich = Object.hasOwn(bib.zustand.fremde, profil.profilId);
    meld.textContent = "Profil von „" + (profil.name || "Ohne Namen") + "“ mit " + n + (n === 1 ? " Titel" : " Titeln") + (profil.notizen ? " (mit Notizen)" : "") + (gleich ? "." : ". Es wird getrennt von deinen eigenen Wertungen gespeichert.");
    if (gleich) { const u = aktualisierungsText(bib.zustand.fremde[profil.profilId], profil); meld.textContent += " Du hast dieses Profil schon. " + u.text; if (u.warnung) meld.className = "hinweis fehler"; }
    knoepfe.append(
      h("button", { class: "haupt", onclick: async () => { try { await bib.profilHinzufuegen(profil, roh); ctx.gehe("#/profil/" + profil.profilId); } catch (e) { meld.textContent = e.message; } } }, gleich ? "Profil ersetzen" : "Hinzufügen"),
      h("button", { class: "sekundaer", onclick: () => ctx.gehe("#/profile") }, "Abbrechen"));
  }).catch((e) => { meld.className = "hinweis fehler"; meld.setAttribute("role", "alert"); meld.textContent = "Das hat nicht geklappt: " + paketFehlerText(e); knoepfe.append(h("button", { class: "sekundaer", onclick: () => ctx.gehe("#/profile") }, "Zurück")); });
}

export function zeigeProfile(root, ctx) {
  const { bib } = ctx;
  const fehler = h("p", { class: "hinweis fehler", role: "alert" });
  const datei = h("input", { type: "file", accept: PROFIL_DATEITYPEN, hidden: true, "aria-label": "Profil-Datei wählen" });
  datei.addEventListener("change", async () => {
    fehler.textContent = ""; const f = datei.files && datei.files[0]; if (!f) return;
    if (f.size > 30 * 1024 * 1024) { fehler.textContent = "Datei ist zu groß."; return; }
    try { zeigeEmpfangenNeu(new Uint8Array(await f.arrayBuffer())); } catch (e) { fehler.textContent = paketFehlerText(e); }
    datei.value = "";
  });
  function zeigeEmpfangenNeu(bytes) { root.replaceChildren(); zeigeEmpfangen(root, ctx, bytes); }
  const feld = h("input", { type: "text", placeholder: "Link hier einfügen", "aria-label": "Link einfügen" });
  const ok = () => { fehler.textContent = ""; const t = paketTextAus(feld.value); if (!t) { fehler.textContent = "Das sieht nicht nach einem MyMedialog-Link aus."; return; } zeigeEmpfangenNeu(t); };
  feld.addEventListener("keydown", (e) => { if (e.key === "Enter") ok(); });
  function scanne() {
    fehler.textContent = "";
    const zu = oeffneScanner({ beiText: (text) => { const t = paketTextAus(text); if (t) ctx.gehe("#p=" + t); else fehler.textContent = "Das war kein MyMedialog-QR-Code."; } });
    ctx.beimSchliessen.add(zu);
  }
  const liste = bib.fremdeProfile();
  root.append(h("h2", null, "Profile von anderen ", info("Hier liegen Kopien der Profile, die dir jemand geschickt hat. Sie sind getrennt von deinen eigenen Daten und fließen nie in deine Mittelwerte ein. Einen neuen Stand ersetzt du, indem du den neuen Link öffnest. „Entfernen“ löscht nur die Kopie bei dir.")),
    liste.length ? h("ul", { class: "auto-liste" }, liste.map((p) => h("li", null,
      h("span", null, h("strong", null, p.name), " · " + p.titelAnzahl + " Titel"), h("a", { class: "knopf-link", href: "#/profil/" + p.profilId }, "Profil ansehen"),
      h("button", { class: "link gefahr", onclick: async () => { if (confirm("Profil von „" + p.name + "“ entfernen? Deine eigenen Daten bleiben unverändert.")) { await bib.profilEntfernen(p.profilId); ctx.neu(); } } }, "Entfernen"))))
      : h("p", { class: "hinweis" }, "Noch kein Profil von jemand anderem. Öffne einen Link, den du bekommen hast, oder füge ihn hier ein."),
    h("div", { class: "zeile breit" }, h("button", { class: "haupt kein-abstand mit-symbol", onclick: scanne }, symbol("kamera"), "QR-Code scannen"), info("Die Kamera öffnet sich. Halte sie auf den QR-Code von der Teilen-Seite einer anderen Person. Danach siehst du, von wem das Profil ist, und bestätigst mit „Hinzufügen“. Die Kamera wird nur zum Scannen benutzt, es wird nichts gespeichert.")),
    h("div", { class: "zeile breit" }, feld, h("button", { class: "sekundaer", onclick: ok }, "Link öffnen")),
    h("div", { class: "zeile breit" }, h("button", { class: "sekundaer", onclick: () => datei.click() }, "Profil-Datei öffnen (.mymedialog)"), datei), fehler,
    h("section", { class: "mein-profil" }, h("h3", null, "Dein eigenes Profil"),
      h("p", { class: "hinweis" }, "Deinen Link und deinen QR-Code für andere findest du unter „Teilen“."),
      h("a", { class: "knopf-link breit", href: "#/teilen" }, "Meinen Link und QR-Code zeigen")));
}

export function zeigeFremdesProfil(root, ctx, id) {
  const { bib } = ctx;
  let p = null;
  try { p = bib.fremdesProfil(id); } catch (_) { p = null; }
  if (!p) { root.append(h("p", { class: "leer" }, "Profil nicht gefunden."), h("a", { class: "knopf-link", href: "#/profile" }, "Zu den Profilen")); return; }
  // Bleibt beim Neuzeichnen (z. B. nach dem Rueckgaengig-Pfeil) und beim Zurueckkommen aus einem Titel erhalten.
  const st = ctx.fremdAnsicht && ctx.fremdAnsicht.id === id ? ctx.fremdAnsicht : (ctx.fremdAnsicht = { id, gewaehlt: new Set(), offen: new Set(), nurFehlende: false, vergleichen: false, vorn: new Set() });
  const { gewaehlt, offen } = st;
  const wer = p.name || "Andere Person";
  const gemeinsam = (r) => r.status === "habe" || r.status === "vielleicht";
  const meld = h("p", { class: "hinweis", "aria-live": "polite" });
  const platz = h("div");
  const rang = (r) => gesamtWertung(r.t) ?? -1;
  const titelZahl = (n) => n + (n === 1 ? " Titel" : " Titeln");

  // Fehlende Titel zu mir holen: Genres und Kategorien kommen mit, Noten und Notizen nicht.
  async function hole(liste, geplant) {
    let n = 0;
    try { for (const t of liste) if (holeTitel(bib, t, p, geplant).neu) n++; await ctx.speichern(); }
    catch (e) { meld.textContent = "Konnte nicht gespeichert werden: " + e.message; return; }
    for (const t of liste) gewaehlt.delete(t.id);
    meld.textContent = n + " Titel bei „" + (geplant ? "Noch anschauen" : "Angeschaut") + "“ hinzugefügt, ohne Noten.";
    zeichne();
  }
  const fehlt = (r) => fehlendes(vergleiche(bib.zustand, r.mein, r.t, p));
  async function alles() {
    const liste = daten.filter((r) => r.status === "habe").map((r) => [r, fehlt(r)]).filter(([, f]) => anzahl(f));
    const n = liste.reduce((x, [, f]) => x + anzahl(f), 0);
    if (!confirm(n + (n === 1 ? " Eintrag" : " Einträge") + " (Genres, Kategorien, Jahr) bei " + titelZahl(liste.length) + " zu dir hinzufügen? Noten und Notizen kommen nicht mit.")) return;
    try { for (const [r] of liste) uebernimm(bib.zustand, r.mein, fehlt(r)); await ctx.speichern(); }
    catch (e) { meld.textContent = "Konnte nicht gespeichert werden: " + e.message; return; }
    zeichne();
    meld.textContent = n + (n === 1 ? " Eintrag" : " Einträge") + " hinzugefügt, ohne Noten.";
  }

  function zeile(r) {
    const { t, status, mein } = r;
    const w = gesamtWertung(t), meinW = mein ? gesamtWertung(mein) : null;
    const fremd = (w !== null ? "★ " + formatWertung(w) + " (" + woraus(t) + ")" : "unbewertet");
    if (st.vergleichen) {
      const n = h("span", { class: "plus-zahl" }), zeigeZahl = () => { const x = anzahl(fehlt(r)); n.hidden = !x; n.replaceChildren(symbol("neu"), String(x)); n.title = x + " fehlen dir"; };
      zeigeZahl();
      const d = h("details", { class: "vergleich-zeile", open: offen.has(t.id) }, h("summary", null, h("span", { class: "vergleich-kopf" }, h("span", null, h("strong", null, t.titel), " · du " + (meinW !== null ? "★ " + formatWertung(meinW) : "unbewertet") + " · " + wer + " " + (w !== null ? "★ " + formatWertung(w) : "unbewertet")), n)));
      // Erst beim Aufklappen bauen: bei vielen gemeinsamen Titeln bleibt die Seite schnell.
      const fuelle = () => { if (d.children.length < 2) d.append(vergleichsBlock(ctx, { mein, fremd: t, profil: p, vielleicht: status === "vielleicht", geaendert: () => { zeigeZahl(); zeichneKopf(); } })); };
      d.addEventListener("toggle", () => { if (d.open) { offen.add(t.id); fuelle(); } else offen.delete(t.id); });
      if (offen.has(t.id)) fuelle();
      return h("li", { class: "vergleich-eintrag" }, d);
    }
    let rechts, haken = null;
    if (gemeinsam(r)) {
      const merk = istGeplant(mein);
      rechts = h("span", { class: "abgleich " + status },
        (status === "vielleicht" ? "Vielleicht schon vorhanden: „" + mein.titel + "“ · " : "") + (merk ? "Auf deiner Merkliste" : meinW === null && statusVon(mein) === "schaut" ? "Schaust du gerade" : meinW === null && statusVon(mein) === "abgebrochen" ? "Hast du abgebrochen" : "Hast du" + (meinW !== null ? " · ★ " + formatWertung(meinW) : "")), " ",
        h("a", { class: "knopf-link klein", href: "#/titel/" + encodeURIComponent(mein.id) }, "öffnen"),
        status === "vielleicht" ? h("button", { class: "link", onclick: () => hole([t], true) }, "Trotzdem merken") : null);
    } else {
      haken = h("input", { type: "checkbox", checked: gewaehlt.has(t.id), "aria-label": t.titel + " auswählen", onchange: (e) => { if (e.target.checked) gewaehlt.add(t.id); else gewaehlt.delete(t.id); zeichneKopf(); } });
      rechts = h("span", { class: "abgleich fehlt" },
        h("button", { class: "sekundaer", onclick: () => hole([t], true) }, "Noch anschauen"), h("button", { class: "sekundaer", onclick: () => hole([t], false) }, "Angeschaut"));
    }
    const wasFuer = h("span", null, h("strong", null, t.titel), " · " + [artName(bib.zustand.arten, t.art), t.jahr, t.gruppe && p.gruppen && p.gruppen[t.gruppe] ? "Ordner " + p.gruppen[t.gruppe].name : null].filter(Boolean).join(" · ") + " · " + fremd);
    return h("li", null, haken ? h("label", { class: "haken" }, haken, wasFuer) : wasFuer, rechts);
  }

  const kopf = h("div", { class: "abgleich-kopf" });
  let daten = [];
  function zeichneKopf() {
    leeren(kopf);
    const fehlen = daten.filter((r) => r.status === "fehlt"), art = (an, name) => h("button", { type: "button", class: "chip" + (st.vergleichen === an ? " aktiv" : ""), "aria-pressed": String(st.vergleichen === an), onclick: () => { if (st.vergleichen === an) return; st.vergleichen = an; if (an) st.vorn = new Set(daten.filter((r) => gemeinsam(r) && anzahl(fehlt(r))).map((r) => r.t.id)); meld.textContent = ""; zeichne(); } }, name);
    kopf.append(h("div", { class: "umschalter" }, art(false, "Titel"), art(true, "Vergleichen")));
    if (st.vergleichen) {
      const beide = daten.filter(gemeinsam), n = daten.filter((r) => r.status === "habe").reduce((x, r) => x + anzahl(fehlt(r)), 0);
      kopf.append(h("p", { class: "hinweis" }, beide.length + " Titel habt ihr beide. Tippe auf einen Titel für den Vergleich."));
      if (beide.length) kopf.append(plusHinweis());
      if (n) kopf.append(h("div", { class: "zeile breit" }, h("button", { type: "button", class: "sekundaer alles-knopf", onclick: alles }, "Alles übernehmen, was mir fehlt (" + n + ")")));
      return;
    }
    if (!fehlen.length) return;
    const wahl = fehlen.filter((r) => gewaehlt.has(r.t.id)).map((r) => r.t), alle = wahl.length === fehlen.length;
    kopf.append(
      h("label", { class: "haken" }, h("input", { type: "checkbox", checked: st.nurFehlende, onchange: (e) => { st.nurFehlende = e.target.checked; zeichne(); } }), "Nur, was ich noch nicht habe (" + fehlen.length + ")"),
      h("label", { class: "haken" }, h("input", { type: "checkbox", checked: alle, onchange: () => { for (const r of fehlen) if (alle) gewaehlt.delete(r.t.id); else gewaehlt.add(r.t.id); zeichne(); } }), "Alle fehlenden auswählen"));
    if (wahl.length) kopf.append(h("p", { class: "hinweis" }, wahl.length + " ausgewählt. Hinzufügen bei:"), h("div", { class: "zeile breit" }, h("button", { type: "button", class: "sekundaer", onclick: () => hole(wahl, true) }, "Noch anschauen"), h("button", { type: "button", class: "sekundaer", onclick: () => hole(wahl, false) }, "Angeschaut")));
  }
  function zeichne() {
    daten = abgleich(bib.zustand, p).sort((a, b) => rang(b) - rang(a) || a.t.titel.localeCompare(b.t.titel, "de"));
    if (!daten.some((r) => r.status === "fehlt")) st.nurFehlende = false;
    zeichneKopf();
    // Vergleich: zuerst, wo mir etwas fehlt. Beim Oeffnen festgelegt, damit beim Uebernehmen nichts springt.
    const sicht = st.vergleichen ? daten.filter(gemeinsam).sort((a, b) => st.vorn.has(b.t.id) - st.vorn.has(a.t.id)) : st.nurFehlende ? daten.filter((r) => r.status === "fehlt") : daten;
    leeren(platz);
    platz.append(sicht.length ? h("ul", { class: "auto-liste abgleich-liste" }, sicht.map(zeile)) : h("p", { class: "leer" }, st.vergleichen ? "Ihr habt noch keinen Titel gemeinsam." : "Dieses Profil ist leer."));
  }
  zeichne();
  root.append(h("a", { href: "#/profile", class: "zurueck" }, "← Profile"),
    h("h2", null, "Profil von " + (p.name || "Ohne Namen") + " ", info("Das ist eine Kopie des Profils, nur zum Ansehen. Die App vergleicht sie mit deiner Bibliothek: „Hast du“ zeigt deine eigene Wertung. Alles andere fügst du mit „Noch anschauen“ oder „Angeschaut“ zu dir hinzu. Genres und Kategorien kommen mit, Noten und Notizen nicht: Du bewertest selbst. Unter „Vergleichen“ siehst du bei gemeinsamen Titeln, was dir fehlt, und übernimmst es einzeln.")),
    h("p", { class: "hinweis" }, Object.keys(p.titel).length + " Titel · nur zum Ansehen, getrennt von deinen eigenen Wertungen"),
    kopf, meld, platz);
}
