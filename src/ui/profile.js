import { h, info, leeren } from "./dom.js";
import { symbol } from "./symbole.js";
import { oeffneScanner } from "./scanner.js";
import { lesePaketRoh } from "../paket.js";
import { paketFehlerText } from "../paketfehler.js";
import { paketAusHash, aktualisierungsText, PROFIL_DATEITYPEN } from "../teilen.js";
import { gesamtWertung, woraus, istGeplant } from "../model.js";
import { statusVon } from "../status.js";
import { abgleich, uebernehmeGeplant, vergleiche } from "../abgleich.js";
import { vergleichsBlock } from "./vergleich.js";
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
  const gewaehlt = new Set();
  let nurFehlende = false;
  let vergleichen = false; // Vergleichsmodus: nur Titel, die ihr beide gesehen habt; Klick auf einen Titel zeigt den Vergleich
  const vergleichbar = (r) => (r.status === "habe" || r.status === "vielleicht") && !istGeplant(r.mein) && gesamtWertung(r.mein) !== null;
  const meld = h("p", { class: "hinweis", "aria-live": "polite" });
  const platz = h("div");
  const rang = (r) => gesamtWertung(r.t) ?? -1;

  async function merke(liste) {
    let n = 0;
    try { for (const t of liste) if (uebernehmeGeplant(bib, t).neu) n++; await ctx.speichern(); }
    catch (e) { meld.textContent = "Konnte nicht gespeichert werden: " + e.message; return; }
    for (const t of liste) gewaehlt.delete(t.id);
    meld.textContent = n + (n === 1 ? " Titel" : " Titel") + " auf „Noch anschauen“ gelegt.";
    zeichne();
  }

  function zeile(r) {
    const { t, status, mein } = r;
    const w = gesamtWertung(t);
    const fremd = (w !== null ? "★ " + formatWertung(w) + " (" + woraus(t) + ")" : "unbewertet");
    let rechts;
    if (status === "habe" || status === "vielleicht") {
      const merk = istGeplant(mein);
      const meinW = gesamtWertung(mein);
      rechts = h("span", { class: "abgleich " + status },
        (status === "vielleicht" ? "Vielleicht schon vorhanden: „" + mein.titel + "“ · " : "") + (merk ? "Auf deiner Merkliste" : meinW === null && statusVon(mein) === "schaut" ? "Schaust du gerade" : meinW === null && statusVon(mein) === "abgebrochen" ? "Hast du abgebrochen" : "Hast du" + (meinW !== null ? " · ★ " + formatWertung(meinW) : "")), " ",
        h("a", { class: "knopf-link klein", href: "#/titel/" + encodeURIComponent(mein.id) }, "öffnen"),
        status === "vielleicht" ? h("button", { class: "link", onclick: () => merke([t]) }, "Trotzdem merken") : null);
    } else {
      rechts = h("span", { class: "abgleich fehlt" },
        h("label", { class: "haken" }, h("input", { type: "checkbox", checked: gewaehlt.has(t.id), "aria-label": t.titel + " auswählen", onchange: (e) => { if (e.target.checked) gewaehlt.add(t.id); else gewaehlt.delete(t.id); zeichneKopf(); } })),
        h("button", { class: "sekundaer", onclick: () => merke([t]) }, "Noch anschauen"));
    }
    const titelZeile = h("span", null, h("strong", null, t.titel), " · " + [artName(bib.zustand.arten, t.art), t.jahr, t.gruppe && p.gruppen && p.gruppen[t.gruppe] ? "Ordner " + p.gruppen[t.gruppe].name : null].filter(Boolean).join(" · ") + " · " + fremd);
    if (vergleichen) {
      const v = (() => { try { return vergleiche(bib, mein).find((x) => x.profilId === id); } catch (_) { return null; } })();
      if (v) {
        const d = h("details", { class: "vergleich-zeile" }, h("summary", null, h("strong", null, t.titel), " · du ★ " + formatWertung(gesamtWertung(mein)) + " · " + (p.name || "andere Person") + " " + (w !== null ? "★ " + formatWertung(w) : "unbewertet")), vergleichsBlock(mein, v));
        return h("li", { class: "vergleich-eintrag" }, d);
      }
    }
    return h("li", null, titelZeile, rechts);
  }

  const kopf = h("div", { class: "zeile abgleich-kopf" });
  let daten = [];
  function zeichneKopf() {
    leeren(kopf);
    const fehlen = daten.filter((r) => r.status === "fehlt");
    kopf.append(h("button", { class: vergleichen ? "haupt" : "sekundaer", "aria-pressed": String(vergleichen), onclick: () => { vergleichen = !vergleichen; zeichne(); } }, vergleichen ? "Vergleich beenden" : "Vergleichen"));
    if (vergleichen) { kopf.append(h("span", { class: "hinweis" }, daten.filter(vergleichbar).length + " Titel habt ihr beide bewertet. Tippe auf einen Titel für den Vergleich.")); return; }
    kopf.append(
      h("label", { class: "haken" }, h("input", { type: "checkbox", checked: nurFehlende, onchange: (e) => { nurFehlende = e.target.checked; zeichne(); } }), " Nur, was ich noch nicht habe (" + fehlen.length + ")"),
      h("button", { class: "sekundaer", disabled: !gewaehlt.size, onclick: () => merke(fehlen.filter((r) => gewaehlt.has(r.t.id)).map((r) => r.t)) }, "Ausgewählte merken (" + gewaehlt.size + ")"),
      h("button", { class: "sekundaer", disabled: !fehlen.length, onclick: () => { if (confirm(fehlen.length + " Titel auf „Noch anschauen“ legen?")) merke(fehlen.map((r) => r.t)); } }, "Alle fehlenden merken"));
  }
  function zeichne() {
    daten = abgleich(bib.zustand, p).sort((a, b) => rang(b) - rang(a) || a.t.titel.localeCompare(b.t.titel, "de"));
    zeichneKopf();
    const sicht = vergleichen ? daten.filter(vergleichbar) : nurFehlende ? daten.filter((r) => r.status === "fehlt") : daten;
    leeren(platz);
    platz.append(sicht.length ? h("ul", { class: "auto-liste abgleich-liste" }, sicht.map(zeile)) : h("p", { class: "leer" }, vergleichen ? "Ihr habt noch keinen Titel gemeinsam bewertet." : nurFehlende ? "Du hast schon alles aus diesem Profil." : "Dieses Profil ist leer."));
  }
  zeichne();
  root.append(h("a", { href: "#/profile", class: "zurueck" }, "← Profile"),
    h("h2", null, "Profil von " + (p.name || "Ohne Namen") + " ", info("Das ist eine Kopie des Profils, nur zum Ansehen. Die App vergleicht sie mit deiner Bibliothek: „Hast du“ zeigt deine eigene Wertung. Bei allem anderen kannst du „Noch anschauen“ wählen. Dann kommt nur der Titel auf deine Merkliste, ohne Wertung und Notiz des anderen. Wenn du ihn gesehen hast, bewertest du ihn selbst.")),
    h("p", { class: "hinweis" }, Object.keys(p.titel).length + " Titel · nur zum Ansehen, getrennt von deinen eigenen Wertungen"),
    kopf, meld, platz);
}
