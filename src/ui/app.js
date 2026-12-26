import { h, leeren, beiEnter } from "./dom.js";
import { symbol } from "./symbole.js";
import { ohneBild } from "./titelbild.js";
import { starteAussehen } from "./aussehen.js";
import { starteHand } from "./hand.js";
import { starteZiehen } from "./ziehen.js";
import { ueberwacheUpdates, pruefeAppUpdate, updateKnopf, versionText } from "./update.js";
import { Bibliothek, speicherIndexedDB } from "../store.js";
import { planeBildsuche } from "./bildsuche.js";
import { uebernehmeNotiz } from "../entwurf.js";
import { uebernehmeFolge, vergissFolge, gleicheFolgeAb } from "../folgennotiz.js";
import { importiere } from "../exportimport.js";
import { ausDatei } from "../sicherungsdatei.js";
import { zeigeBibliothek } from "./bibliothek.js";
import { zeigeHinzufuegen } from "./hinzufuegen.js";
import { zeigeVorschau } from "./vorschau.js";
import { zeigeReihe, zeigeOrdner } from "./reihe.js";
import { zeigeEntdecken } from "./entdecken.js";
import { zeigeProfil } from "./profil.js";
import { zeigeEigenenTitel } from "./eigener-titel.js";
import { zeigeEinfuehrung } from "./einfuehrung.js";
import { zeigeStatistik } from "./statistik.js";
import { zeigeSicherung, download, merkeDaten, istIos } from "./sicherung.js";
import { planeSicherung, holeSicherungNach, sichereVorUpdate, ordnerMoeglich, waehleOrdner } from "./autosicherung.js";
import { verlustLeiste } from "./sicherungsleiste.js";
import { offen, setzeZahl } from "./erinnerung.js";
import { zeigeTeilen, zeigeEinstellungen } from "./teilen.js";
import { zeigeEmpfangen, zeigeProfile, zeigeFremdesProfil } from "./profile.js";
import { paketAusHash } from "../teilen.js";
import { starteVerlauf } from "./rueckgaengig.js";

const root = document.getElementById("app");
const kopf = document.querySelector(".kopf");

async function ladeSchluessel() {
  try { const m = await import("../../config.local.js"); return { tmdb: m.TMDB_KEY || "", rawg: m.RAWG_KEY || "" }; } catch (_) { return { tmdb: "", rawg: "" }; }
}

const sichererName = (x) => { try { return decodeURIComponent(x); } catch (_) { return x; } };

// Laedt ein Titelbild nicht (weg, kaputt, ohne Netz), steht dort der Anfangsbuchstabe statt einer leeren Flaeche.
document.addEventListener("error", (e) => {
  const img = e.target;
  if (!(img instanceof HTMLImageElement)) return;
  const kasten = img.closest(".kachel, .teil, .profil-kopf, .treffer-zeile");
  const name = kasten && kasten.querySelector("strong, h2");
  if (name) img.replaceWith(ohneBild(img.dataset.art, name.textContent, kasten.matches(".teil, .treffer-zeile") ? "klein" : ""));
}, true);

async function start() {
  const adapter = speicherIndexedDB();
  starteHand();
  await starteAussehen(adapter);
  await uebernehmeNotiz(adapter).catch(() => {});
  const bib = await Bibliothek.laden(adapter);
  await gleicheFolgeAb(adapter).catch(() => {});
  if (uebernehmeFolge(bib.zustand)) await bib.speichern().then(() => vergissFolge(adapter), () => {});
  const schluessel = await ladeSchluessel();
  const tmdbKey = schluessel.tmdb, rawgKey = schluessel.rawg;
  const status = h("span", { class: "status", "aria-live": "polite" });
  const alarm = h("div", { class: "alarm", role: "alert", hidden: true });
  document.body.insertBefore(alarm, document.getElementById("app"));
  if (bib.warnung) { alarm.hidden = false; alarm.textContent = bib.warnung; }
  const ctx = { bib, adapter, tmdbKey, rawgKey, beimSchliessen: new Set(), speichern: async () => { try { await bib.speichern(); alarm.hidden = true; } catch (e) { alarm.hidden = false; alarm.textContent = "Speichern ist fehlgeschlagen (" + e.message + "). Bitte jetzt „Jetzt sichern“ nutzen, damit nichts verloren geht."; throw e; } }, gehe: (hash) => { location.hash = hash; }, ersetze: (hash) => location.replace(hash), neu: () => route(), kopfNeu: () => navigation() };
  starteVerlauf(ctx);

  // Mehrere Fenster: nach jedem Speichern Bescheid geben; die anderen holen sich den neuen Stand.
  const kanal = typeof BroadcastChannel === "function" ? new BroadcastChannel("mymedialog") : null;
  const holeNeues = async () => {
    try {
      if (!(await bib.uebernehmeFremdes())) return;
      const f = document.activeElement; // nicht neu zeichnen, solange jemand etwas eingibt
      if (!root.querySelector("form") && !(f && /^(INPUT|TEXTAREA|SELECT)$/.test(f.tagName))) route();
    } catch (_) { /* beim naechsten Speichern wird ohnehin abgeglichen */ }
  };
  if (kanal) kanal.onmessage = holeNeues;
  document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") holeNeues(); });

  const versionAnzeige = h("span", { class: "kopf-version" });
  versionText().then((t) => { versionAnzeige.textContent = t; });
  let statusText = "";
  bib.beiStatus = (s) => { if (s === "gespeichert") { merkeDaten(bib.zustand); planeSicherung(bib); planeOffen(); planeBildsuche(ctx); if (kanal) kanal.postMessage("gespeichert"); } statusText = s === "speichert" ? "Speichert …" : s === "gespeichert" ? "Gespeichert ✓" : "Nicht gespeichert!"; status.replaceChildren(statusText, s === "gespeichert" ? h("span", { class: "status-zeit" }, " " + new Date().toLocaleTimeString("de-DE", { hour: "2-digit", minute: "2-digit" })) : ""); status.className = "status " + s; };

  // iPhone: Punkt am Menue und Zahl am App-Symbol, solange Aenderungen in keiner Sicherungsdatei stecken
  let offenUhr = null;
  function zeigeOffen() {
    clearTimeout(offenUhr); offenUhr = null;
    const n = offen(bib.zustand), zahl = seitenleiste.querySelector(".offen-zahl");
    menueKnopf.classList.toggle("ungesichert", n > 0);
    menueKnopf.setAttribute("aria-label", "Menü ein- oder ausklappen" + (n > 0 ? ", " + n + (n === 1 ? " Änderung" : " Änderungen") + " noch nicht gesichert" : ""));
    if (zahl) { zahl.hidden = !(n > 0); zahl.textContent = n > 99 ? "99+" : String(n); }
    setzeZahl(n);
  }
  const planeOffen = () => { clearTimeout(offenUhr); offenUhr = setTimeout(zeigeOffen, 400); };
  document.addEventListener("visibilitychange", () => { if (document.visibilityState === "hidden" && offenUhr) zeigeOffen(); });
  window.addEventListener("mymedialog-gesichert", zeigeOffen);

  // Kopfzeile: Logo und Name in der Mitte, links der Knopf fuer die Seitenleiste, rechts Speicherstatus und Name.
  const EINTRAEGE = [["#/", "bibliothek", "Bibliothek"], ["#/neu", "neu", "Hinzufügen"], ["#/statistik", "statistik", "Statistik"], ["#/teilen", "teilen", "Teilen"], ["#/profile", "profile", "Profile"], ["#/sicherung", "sicherung", "Sicherung"], ["#/einstellungen", "einstellungen", "Einstellungen"], ["#/einfuehrung", "hilfe", "Einführung"]];
  const seitenleiste = h("nav", { class: "seitenleiste", "aria-label": "Hauptmenü" });
  const abdeckung = h("div", { class: "abdeckung", hidden: true });
  const setzeLeiste = (auf) => { seitenleiste.classList.toggle("offen", auf); abdeckung.hidden = !auf; menueKnopf.setAttribute("aria-expanded", String(auf)); };
  const menueKnopf = h("button", { type: "button", class: "menue-knopf", "aria-label": "Menü ein- oder ausklappen", "aria-expanded": "false", onclick: () => setzeLeiste(!seitenleiste.classList.contains("offen")) }, symbol("menue"));
  abdeckung.addEventListener("click", () => setzeLeiste(false));
  const mitMausNav = () => matchMedia("(hover: hover) and (min-width: 700px)").matches;
  seitenleiste.addEventListener("mouseenter", () => { if (mitMausNav()) setzeLeiste(true); });
  seitenleiste.addEventListener("mouseleave", () => { if (mitMausNav()) setzeLeiste(false); });
  seitenleiste.addEventListener("click", (e) => { if (e.target.closest("a")) setzeLeiste(false); });
  document.addEventListener("keydown", (e) => { if (e.key === "Escape") setzeLeiste(false); });
  document.body.insertBefore(abdeckung, kopf);
  document.body.insertBefore(seitenleiste, kopf);
  const vorUpdate = () => sichereVorUpdate(ctx);
  function navigation() {
    const aktiv = "#/" + (location.hash.replace(/^#\/?/, "").split(/[/?]/)[0] || "");
    const gefunden = EINTRAEGE.find(([ziel]) => ziel === (["#/vorschau", "#/eigen", "#/entdecken", "#/reihe"].includes(aktiv) ? "#/neu" : aktiv)) || (aktiv.startsWith("#/titel") || aktiv === "#/ordner" ? EINTRAEGE[0] : null);
    const hat = !!bib.zustand.name;
    document.body.classList.toggle("ohne-menue", !hat);
    leeren(seitenleiste);
    if (hat) seitenleiste.append(...EINTRAEGE.map(([ziel, zeichen, name]) => h("a", { href: ziel, class: gefunden && gefunden[0] === ziel ? "aktiv" : "", "aria-current": gefunden && gefunden[0] === ziel ? "page" : false, title: name }, h("span", { class: "symbol" }, symbol(zeichen)), h("span", { class: "text" }, name), ziel === "#/sicherung" ? h("span", { class: "offen-zahl", hidden: true }) : null)));
    leeren(kopf);
    kopf.append(hat ? menueKnopf : h("span", { class: "menue-platz" }),
      h("a", { class: "marke", href: "#/", "aria-label": "MyMedialog, zur Bibliothek" }, h("img", { src: "icons/icon-192.png", alt: "", width: 32, height: 32 }), h("h1", null, "MyMedialog")),
      h("div", { class: "kopf-rechts" }, updateKnopf(vorUpdate), hat ? status : null, hat ? h("span", { class: "konto" }, h("span", { class: "name" }, bib.zustand.name), versionAnzeige) : null));
    kopf.classList.toggle("mit-update", !!updateKnopf(vorUpdate));
    zeigeOffen();
  }

  function zeigeNamensfrage() {
    leeren(root);
    const feld = h("input", { type: "text", placeholder: "Dein Name", "aria-label": "Dein Name", maxlength: 40, autofocus: true });
    const nameFehler = h("p", { class: "hinweis fehler", role: "alert" });
    const ok = async () => { if (!feld.value.trim()) { nameFehler.textContent = "Gib zuerst einen Namen ein. Ein Spitzname reicht."; feld.focus(); return; } bib.setzeName(feld.value); await bib.speichern();
      // Neu hier: kurze Einfuehrung. Nicht, wenn man ueber einen geteilten Link kam oder schon Titel hat.
      if (/^#?\/?$/.test(location.hash) && !Object.keys(bib.zustand.titel).length) ctx.ersetze("#/einfuehrung"); else route(); };
    beiEnter(feld, ok);
    // Schon eine Sicherungsdatei (neues Geraet, Daten geloescht)? Dann hier direkt einspielen, ohne erst einen Namen zu waehlen.
    const fehler = h("p", { class: "hinweis fehler", role: "alert" });
    const datei = h("input", { type: "file", accept: ".json,application/json", "aria-label": "Sicherungsdatei wählen", hidden: true });
    datei.addEventListener("change", async () => {
      fehler.textContent = "";
      const f = datei.files && datei.files[0];
      if (!f) return;
      try {
        if (f.size > 100 * 1024 * 1024) throw new Error("Datei ist zu groß.");
        const vorher = bib.zustand;
        bib.zustand = importiere(await ausDatei(await f.text()), vorher).zustand;
        try { await ctx.speichern(); } catch (e) { bib.zustand = vorher; throw e; }
        route();
      } catch (e) { fehler.textContent = "Import nicht möglich: " + e.message.replace(/\.?$/, ".") + " Es wurde nichts verändert."; }
      datei.value = "";
    });
    root.append(verlustLeiste(bib.zustand, () => datei.click()) || "", h("h2", null, "Willkommen bei MyMedialog"), h("p", null, "Wie heißt du? Der Name erscheint später, wenn du dein Profil teilst."), feld, nameFehler, h("button", { class: "haupt", onclick: ok }, "Los geht’s"),
      h("p", { class: "hinweis" }, "Schon eine Sicherungsdatei von MyMedialog? Dann spiel sie hier ein, dein Name und alle Titel kommen zurück."),
      h("button", { class: "sekundaer", onclick: () => datei.click() }, "Sicherung einspielen …"), datei, fehler);
    // Android-App: Nach einer Neuinstallation den Sicherungs-Ordner wieder waehlen; die neueste Datei wird selbst gefunden.
    if (ordnerMoeglich()) root.append(h("p", { class: "hinweis" }, "Hattest du die App schon einmal? Wähle deinen Sicherungs-Ordner, MyMedialog sucht sich den neuesten Stand selbst."),
      h("button", { class: "sekundaer", onclick: async () => {
        fehler.textContent = "";
        try { const r = await waehleOrdner(ctx); if (r.wiederhergestellt) route(); else if (r.gewaehlt) fehler.textContent = "In diesem Ordner liegt keine Sicherung. Gib deinen Namen ein, dann geht es neu los."; }
        catch (e) { fehler.textContent = "Wiederherstellen nicht möglich: " + e.message; }
      } }, "Aus Sicherungs-Ordner wiederherstellen"));
    // iPhone im Safari-Fenster: erst zum Home-Bildschirm, denn die installierte App hat einen eigenen Speicher.
    if (istIos() && !navigator.standalone) root.prepend(h("div", { class: "sicherungs-leiste", role: "status" },
      h("span", null, "Bevor du loslegst: Tippe in Safari auf „Teilen“ und dann „Zum Home-Bildschirm“. Öffne MyMedialog danach nur noch über das neue Symbol und gib dort deinen Namen ein. Einträge, die du hier im Browser machst, sind in der App sonst nicht da.")));
    feld.focus();
  }

  let seite = null, letzterPfad = null;
  // Neuzeichnen derselben Seite: die Stelle bleibt. (Wird ein Feld mit Fokus entfernt, kuerzt der Browser die Seite kurz und wuerde springen.)
  function route() {
    const pfad = location.hash.split("?")[0], y = scrollY, gleich = pfad === letzterPfad;
    letzterPfad = pfad;
    zeichneSeite(!gleich);
    if (gleich && scrollY !== y) scrollTo(0, y);
  }
  function zeichneSeite(nachOben) {
    for (const f of ctx.beimSchliessen) { try { f(); } catch (_) {} } // offene Entwuerfe vor dem Wechsel sichern
    ctx.beimSchliessen.clear();
    // Die Kategorien-Seite gab es bis 0.13.0; alte Lesezeichen landen in der Bibliothek.
    if (/^#\/kategorien\b/.test(location.hash)) history.replaceState(null, "", "#/");
    // Suche, Filter und Stelle der Bibliothek gelten weiter, wenn man aus einem Titel oder Ordner zurueckkommt; ueber andere Seiten beginnt sie neu.
    seite = location.hash.replace(/^#\/?/, "").split(/[/?]/)[0];
    // Nach dem Hinzufuegen bleibt nur der Reiter (z. B. "Noch anschauen"), Suche und Filter nicht.
    const hinzu = ["neu", "vorschau", "eigen", "entdecken", "reihe"].includes(seite) && ctx.bibliothekAnsicht;
    if (!["", "titel", "ordner"].includes(seite)) ctx.bibliothekAnsicht = hinzu ? { ansicht: hinzu.ansicht } : null;
    setzeLeiste(false);
    navigation();
    leeren(root);
    if (nachOben) scrollTo(0, 0);
    if (!bib.zustand.name) return zeigeNamensfrage();
    const empfangen = paketAusHash(location.hash);
    if (empfangen) return zeigeEmpfangen(root, ctx, empfangen);
    const [pfad, abfrage] = location.hash.replace(/^#/, "").split("?");
    const teile = (pfad || "/").split("/").filter(Boolean);
    if (teile[0] === "neu") zeigeHinzufuegen(root, ctx);
    else if (teile[0] === "vorschau") zeigeVorschau(root, ctx);
    else if (teile[0] === "reihe") zeigeReihe(root, ctx);
    else if (teile[0] === "ordner" && teile[1]) zeigeOrdner(root, ctx, sichererName(teile[1]));
    else if (teile[0] === "entdecken") zeigeEntdecken(root, ctx);
    else if (teile[0] === "eigen") zeigeEigenenTitel(root, ctx, new URLSearchParams(abfrage || "").get("name") || "", new URLSearchParams(abfrage || "").get("ordner"));
    else if (teile[0] === "statistik") zeigeStatistik(root, ctx);
    else if (teile[0] === "sicherung") zeigeSicherung(root, ctx);
    else if (teile[0] === "einfuehrung") zeigeEinfuehrung(root, ctx);
    else if (teile[0] === "teilen") zeigeTeilen(root, ctx);
    else if (teile[0] === "profile") zeigeProfile(root, ctx);
    else if (teile[0] === "profil" && teile[1]) zeigeFremdesProfil(root, ctx, sichererName(teile[1]));
    else if (teile[0] === "einstellungen") zeigeEinstellungen(root, ctx);
    else if (teile[0] === "titel" && teile[1]) zeigeProfil(root, ctx, sichererName(teile[1]), /vorhanden=1/.test(abfrage || ""), new URLSearchParams(abfrage || "").get("aktion"));
    else zeigeBibliothek(root, ctx);
  }
  // Beim Schliessen/Wechseln des Tabs: Entwuerfe sofort sichern, Bibliothek nochmal schreiben, dauerhaften Speicher anfordern
  const flush = () => { for (const f of ctx.beimSchliessen) { try { f(); } catch (_) {} } bib.speichernWennNoetig().catch(() => {}); };
  window.addEventListener("pagehide", flush);
  document.addEventListener("visibilitychange", () => { if (document.visibilityState === "hidden") flush(); });
  try { if (navigator.storage && navigator.storage.persist) ctx.dauerhaft = await navigator.storage.persist(); } catch (_) {}
  window.addEventListener("hashchange", route);
  window.addEventListener("online", () => planeBildsuche(ctx));
  route(); holeSicherungNach(bib); planeBildsuche(ctx);
  if ("serviceWorker" in navigator && (location.protocol === "https:" || location.hostname === "127.0.0.1" || location.hostname === "localhost")) ueberwacheUpdates(vorUpdate);
  pruefeAppUpdate(navigation); starteZiehen();
}
start().catch((e) => { root.textContent = "Fehler beim Start: " + e.message; console.error(e); });
