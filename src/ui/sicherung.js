import { h } from "./dom.js";
import { importiere } from "../exportimport.js";
import { alsDatei, ausDatei, frageBeiFremder } from "../sicherungsdatei.js";
import { speicherePdf } from "./pdf-ausgabe.js";
import { ordnerNamen, eigeneDatei, ordnerMoeglich, ordnerStatus, ordnerZuletzt, ordnerFehler, ordnerAktuell, ordnerVorher, wartet, sichereInOrdner, waehleOrdner, schalteEin, schalteAus } from "./autosicherung.js";
import { zahlAbschnitt } from "./erinnerung.js";
import { zaehleStand, stempel, istIosGeraet, sicherungsWeg, gueltigerVermerk, dateiName, wieErsetzen } from "../sicherungshinweis.js";

export const sicherungsName = (zustand) => dateiName({ ios: istIos(), nativ: istNativ(), datum: new Date(), name: zustand.name });

// In der Android-App (Capacitor) gibt es keinen Download im Browser-Sinn: Datei in den Zwischenspeicher schreiben und das Teilen-Menue oeffnen.
export const istNativ = () => !!(typeof window !== "undefined" && window.Capacitor && typeof window.Capacitor.isNativePlatform === "function" && window.Capacitor.isNativePlatform());
// Adresse der Web-App, die in Links steht (in der App selbst ist location nur "localhost")
export const OEFFENTLICHE_ADRESSE = "https://itzviadi.github.io/mymedialog-app/";
export const basisAdresse = () => (istNativ() ? OEFFENTLICHE_ADRESSE : location.href);
export const alsBase64 = (bytes) => { let s = ""; for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000)); return btoa(s); };
async function nativTeilen(name, inhalt) {
  const { Filesystem, Share } = window.Capacitor.Plugins;
  const bin = inhalt instanceof Uint8Array;
  await Filesystem.writeFile(bin ? { path: name, data: alsBase64(inhalt), directory: "CACHE" } : { path: name, data: String(inhalt), directory: "CACHE", encoding: "utf8" });
  const { uri } = await Filesystem.getUri({ path: name, directory: "CACHE" });
  await Share.share({ title: name, url: uri, dialogTitle: "Datei speichern oder senden" });
}
export async function teileLink(titel, link) {
  if (istNativ()) { try { await window.Capacitor.Plugins.Share.share({ title: titel, url: link }); } catch (_) { /* abgebrochen */ } return; }
  if (navigator.share) await navigator.share({ title: titel, url: link }).catch(() => {});
}

export async function download(name, inhalt, typ = "application/json") {
  if (istNativ()) { try { await nativTeilen(name, inhalt); } catch (e) { if (!/cancel/i.test(String(e && (e.message || e)))) alert("Die Datei konnte nicht ausgegeben werden: " + (e && e.message || e)); } return; }
  const blob = new Blob([inhalt], { type: typ });
  const url = URL.createObjectURL(blob);
  const a = h("a", { download: name });
  a.href = url; // nicht ueber h(): das laesst nur https, data und # zu, der Link bliebe leer und es kaeme keine Datei
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}

const MERKEN = "mymedialog.sicherung", SPAETER = "mymedialog.sicherung-spaeter";
export function letzteSicherung() { try { return gueltigerVermerk(JSON.parse(localStorage.getItem(MERKEN)), sicherungsWeg({ nativ: istNativ(), ios: istIos(), kannTeilen: true })); } catch (_) { return null; } }
export const istIos = () => typeof navigator !== "undefined" && istIosGeraet(navigator);
// Letzter Stand mit Titeln: damit faellt auf, wenn das Geraet die Daten spaeter verloren hat (Bibliothek leer, obwohl frueher gefuellt).
const HATTE = "mymedialog.hatte-daten";
export function datenMerk() { try { return JSON.parse(localStorage.getItem(HATTE)); } catch (_) { return null; } }
export function merkeDaten(zustand) { try { const n = zaehleStand(zustand).titel; if (n > 0) localStorage.setItem(HATTE, JSON.stringify({ titel: n, zeit: new Date().toISOString() })); } catch (_) {} }
export function vergissDaten() { try { localStorage.setItem(HATTE, JSON.stringify({ titel: 0, zeit: new Date().toISOString() })); } catch (_) {} }
export function spaeterBis() { try { return localStorage.getItem(SPAETER); } catch (_) { return null; } }
export function verschiebeErinnerung(stunden = 24) { try { localStorage.setItem(SPAETER, new Date(Date.now() + stunden * 36e5).toISOString()); } catch (_) {} }
const DATEI_FEHLER = "mymedialog.datei-fehler"; // letzter Fehler der Automatik beim Ersetzen der ausgewaehlten Datei
export function merkeDateiFehler(text) { try { if (text) localStorage.setItem(DATEI_FEHLER, text); else localStorage.removeItem(DATEI_FEHLER); } catch (_) {} }
export const dateiFehler = () => { try { return localStorage.getItem(DATEI_FEHLER); } catch (_) { return null; } };
export function merkeSicherung(zustand) { merkeDateiFehler(null); try { localStorage.setItem(MERKEN, JSON.stringify(Object.assign({ datei: true, zeit: new Date().toISOString(), stempel: stempel(zustand) }, zaehleStand(zustand)))); localStorage.removeItem(SPAETER); } catch (_) {} window.dispatchEvent(new Event("mymedialog-gesichert")); }

// Android-App: Name der gemerkten Sicherungsdatei ("" = noch keine oder nicht mehr da)
export async function gemerkteDatei() { try { return (istNativ() && (await window.Capacitor.Plugins.Speichern.gemerkt()).name) || ""; } catch (_) { return ""; } }

// Speichert die Sicherungsdatei: Android-App = beim ersten Mal "Speichern unter", danach wird dieselbe Datei ersetzt (`neu` = andere waehlen), iPhone/iPad = Menue mit "In Dateien sichern",
// sonst Download. Gibt true zurueck, wenn die Sicherung ausgegeben wurde (false: abgebrochen oder fehlgeschlagen).
export async function speichereSicherung(zustand, { neu = false } = {}) {
  const name = sicherungsName(zustand), weniger = (l) => confirm("Achtung: In deiner Sicherungsdatei sind " + l.titel + " Titel, in der App sind gerade nur " + zaehleStand(zustand).titel + ". Willst du die Datei trotzdem ersetzen?");
  // Automatik an und keine eigene Datei gewaehlt: dieselbe Datei nehmen, statt eine weitere anzulegen
  if (istNativ() && !neu && ordnerMoeglich() && (await ordnerStatus()).gewaehlt && !(await gemerkteDatei())) {
    if (wartet(zustand) && !weniger(letzteSicherung())) return false;
    if (await sichereInOrdner(zustand, { trotzdem: true })) return true;
    alert("Die Sicherung konnte nicht gespeichert werden" + (ordnerFehler() ? ": " + ordnerFehler() : ".")); return false;
  }
  const text = await alsDatei(zustand);
  const datei = typeof File === "function" ? new File([text], name, { type: "application/json" }) : null;
  const kannTeilen = !!(datei && typeof navigator !== "undefined" && navigator.canShare && navigator.canShare({ files: [datei] }));
  const weg = sicherungsWeg({ nativ: istNativ(), ios: istIos(), kannTeilen });
  if (weg === "dialog") {
    try {
      const alte = neu ? "" : await eigeneDatei(zustand), vorher = letzteSicherung(), jetzt = zaehleStand(zustand).titel;
      const wie = alte ? wieErsetzen(vorher, jetzt) : "dialog";
      if (wie === "frage" && !weniger(vorher)) return false;
      const r = await window.Capacitor.Plugins.Speichern.speichern({ name, data: text, mime: "application/json", ersetzen: wie !== "dialog" });
      if (!r || !r.gespeichert) return false;
      await eigeneDatei(zustand); // merkt sich, dass der Name von der App kommt
    } catch (e) { alert("Die Sicherung konnte nicht gespeichert werden: " + ((e && e.message) || e)); return false; }
    merkeSicherung(zustand); return true;
  }
  if (weg === "teilen") {
    // Nur die Datei, ohne title/text: iOS legt sonst beim Sichern eine zusaetzliche Textdatei daneben.
    try { await navigator.share({ files: [datei] }); merkeSicherung(zustand); return true; }
    catch (e) { if (e && e.name === "AbortError") return false; /* sonst: Download als Ausweg */ }
  }
  await download(name, text); merkeSicherung(zustand); return true;
}

export function zeigeSicherung(root, ctx) {
  const { bib } = ctx;
  const meldung = h("p", { class: "hinweis", "aria-live": "polite" });
  const fehler = h("p", { class: "hinweis fehler", role: "alert" });
  // Nach dem Einspielen oder Wiederherstellen stimmt die Zahl sonst nicht mehr.
  const anzahl = () => Object.keys(bib.zustand.titel).length, anzahlText = h("span");
  const zeigeStand = () => { anzahlText.textContent = "(" + anzahl() + " Titel)"; ctx.kopfNeu(); };
  zeigeStand();
  const datei = h("input", { type: "file", accept: ".json,application/json", "aria-label": "Sicherungsdatei wählen", hidden: true });
  datei.addEventListener("change", async () => {
    meldung.textContent = ""; fehler.textContent = "";
    const f = datei.files && datei.files[0];
    if (!f) return;
    try {
      if (f.size > 100 * 1024 * 1024) throw new Error("Datei ist zu groß.");
      const inhalt = await ausDatei(await f.text()), r = importiere(inhalt, bib.zustand), frage = await frageBeiFremder(inhalt, bib.zustand);
      if (frage && !confirm(frage)) { meldung.textContent = "Nicht eingespielt. Deine Bibliothek ist unverändert."; datei.value = ""; return; }
      const vorher = bib.zustand;
      bib.zustand = r.zustand;
      try { await ctx.speichern(); } catch (e) { bib.zustand = vorher; throw e; }
      zeigeStand();
      meldung.textContent = r.hinzugefuegt + " neu oder ergänzt, " + r.uebersprungen + " schon vorhanden (übersprungen). Nichts wurde überschrieben.";
    } catch (e) { fehler.textContent = "Import nicht möglich: " + e.message.replace(/\.?$/, ".") + " Deine Bibliothek wurde nicht verändert."; }
    datei.value = "";
  });
  const letzteText = () => { const l = letzteSicherung(); return l ? "Letzte Sicherungsdatei: " + new Date(l.zeit).toLocaleString("de-DE", { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" }) + " (" + l.titel + " Titel)." : "Du hast noch keine Sicherungsdatei gespeichert."; };
  const letzte = h("p", { class: "hinweis" }, letzteText());
  // Android-App: zeigt, welche Datei ersetzt wird, und laesst eine andere waehlen
  const ziel = h("div", { class: "sicherungs-ziel" });
  async function ladeZiel() {
    const name = await gemerkteDatei(), an = ordnerMoeglich() && (await ordnerStatus()).gewaehlt;
    knopf.textContent = an ? "Jetzt sichern" : "Sicherung speichern (Datei)";
    ziel.replaceChildren(...(name ? [h("p", { class: "hinweis" }, "Deine Sicherungsdatei, sie wird immer ersetzt: " + name), h("div", { class: "zeile breit" }, h("button", { class: "sekundaer", onclick: () => sichern({ neu: true }) }, "Andere Datei wählen …"))]
      : istNativ() && !an ? [h("p", { class: "hinweis" }, "Beim ersten Mal wählst du, wo die Datei liegen soll. Danach ersetzt die App immer dieselbe Datei.")] : []));
  }
  const knopf = h("button", { class: ordnerMoeglich() ? "sekundaer" : "haupt", onclick: () => sichern() }, "Sicherung speichern (Datei)");
  async function sichern(wahl) {
    meldung.textContent = ""; fehler.textContent = "";
    if (await speichereSicherung(bib.zustand, wahl)) { meldung.textContent = "Sicherung gespeichert (" + anzahl() + " Titel)."; letzte.textContent = letzteText(); }
    await ladeZiel();
  }
  ladeZiel();
  const pdfKnopf = h("button", { class: "sekundaer", onclick: async () => {
    meldung.textContent = ""; fehler.textContent = "";
    if (!anzahl()) { alert("Noch keine Titel für das PDF."); return; }
    pdfKnopf.disabled = true; pdfKnopf.textContent = "Wird erstellt …";
    try { await speicherePdf(bib.zustand); } catch (e) { alert("Das PDF konnte nicht erstellt werden: " + ((e && e.message) || e)); }
    pdfKnopf.disabled = false; pdfKnopf.textContent = "Als PDF speichern";
  } }, "Als PDF speichern");
  const auto = h("section", { class: "auto-sicherungen" });
  const zeit = (iso) => { const d = new Date(iso); return isNaN(d) ? "?" : d.toLocaleString("de-DE", { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" }); };
  async function ladeAuto() {
    const liste = await bib.sicherungen();
    auto.replaceChildren(...[h("h3", null, "Ältere Stände in der App"),
      h("p", { class: "hinweis" }, "MyMedialog hebt den Stand vor dem letzten Speichern und zwei ältere Stände auf, falls du etwas versehentlich gelöscht hast. Sie verschwinden, wenn die App gelöscht wird."),
      bib.sicherungsFehler ? h("p", { class: "hinweis fehler", role: "alert" }, "Die automatische Sicherung hat zuletzt nicht geklappt: " + bib.sicherungsFehler) : null,
      liste.length ? h("ul", { class: "auto-liste" }, liste.map((e) => h("li", null,
        h("span", null, (e.art === "vorher" ? "Vor dem letzten Speichern" : "Stand") + " · " + zeit(e.zeit) + " · " + e.titel + (e.titel === 1 ? " Titel" : " Titel")),
        h("button", { class: "sekundaer", onclick: async () => {
          if (!confirm("Bibliothek auf den Stand vom " + zeit(e.zeit) + " (" + e.titel + " Titel) zurücksetzen? Der jetzige Stand wird vorher selbst gesichert.")) return;
          meldung.textContent = ""; fehler.textContent = "";
          try { await bib.wiederherstellen(e.key); zeigeStand(); meldung.textContent = "Wiederhergestellt: Stand vom " + zeit(e.zeit) + ". Der Stand davor liegt jetzt als „vor dem letzten Speichern“ bereit."; await ladeAuto(); }
          catch (err) { fehler.textContent = "Wiederherstellen nicht möglich: " + err.message; }
        } }, "Wiederherstellen")))) : h("p", { class: "hinweis" }, "Noch kein älterer Stand.")].filter(Boolean));
  }
  const ordner = h("section", { class: "auto-sicherungen" });
  const RAT = "Mach regelmäßig eine Sicherungsdatei und leg sie an einen sicheren Ort, z. B. in dein Cloud-Laufwerk.", rat = h("span", null, RAT);
  async function ladeOrdner() {
    if (!ordnerMoeglich()) return;
    const st = await ordnerStatus(), zuletzt = ordnerZuletzt(), schief = ordnerFehler();
    const name = st.gewaehlt ? await gemerkteDatei() : "", l = letzteSicherung(), n = anzahl(), dateiSchief = dateiFehler();
    const fertig = n > 0 && !schief && !dateiSchief && !!zuletzt && ordnerAktuell(bib.zustand), haelt = st.gewaehlt && n > 0 && wartet(bib.zustand), namen = ordnerNamen(bib.zustand), datei = name || namen.datei, vorher = ordnerVorher();
    letzte.hidden = st.gewaehlt; rat.textContent = st.gewaehlt ? "Geht das Gerät kaputt oder verloren, hilft nur eine Kopie woanders: Schick dir ab und zu eine mit „Sicherung senden …“, z. B. in dein Cloud-Laufwerk." : RAT;
    ordner.replaceChildren(...[h("h3", null, "Automatische Sicherung"),
      !st.gewaehlt ? null : h("p", { class: "sicherungs-stand" + (schief || dateiSchief || haelt ? " schief" : fertig ? " fertig" : ""), role: "status" }, !n ? "An. Noch keine Titel zum Sichern."
        : haelt ? "Angehalten: Es fehlen viele Titel." : schief || dateiSchief ? "Nicht alles gesichert. Beim nächsten Speichern oder Start versucht es die App wieder."
          : fertig ? "✓ Alles gesichert · " + zeit(zuletzt) + " · " + n + " Titel" : "Letzte Änderung wird gleich gesichert …"),
      st.gewaehlt ? h("p", { class: "hinweis" }, "Ein paar Sekunden nach jeder Änderung schreibt die App von selbst. Es sind nie mehr als zwei Dateien, und sie bleiben auch erhalten, wenn du die App löschst:") : null,
      st.gewaehlt ? h("ul", { class: "sicherungs-ziele" },
        h("li", null, h("strong", null, datei), (name ? " (deine ausgewählte Datei): " : " in " + (st.name || "deinem Ordner") + ": ") + (haelt ? "bleibt auf dem Stand mit " + l.titel + " Titeln." : "immer der neueste Stand.")),
        h("li", null, h("strong", null, namen.vorher), " in " + (st.name || "deinem Ordner") + ": " + (vorher ? "ein älterer Stand, aufgehoben am " + zeit(vorher) + ". Er wird etwa einmal in der Woche erneuert." : "kommt bald dazu, ein etwa eine Woche alter Stand, falls du etwas aus Versehen löschst."))) : null,
      haelt ? h("p", { class: "hinweis fehler", role: "alert" }, "In " + datei + " stehen " + l.titel + " Titel, in der App sind nur noch " + n + ". Zur Sicherheit wird diese Datei deshalb nicht ersetzt.") : null,
      haelt ? h("div", { class: "zeile breit" }, h("button", { class: "sekundaer", onclick: () => sichern() }, "Trotzdem ersetzen")) : null,
      dateiSchief ? h("p", { class: "hinweis fehler", role: "alert" }, datei + " konnte nicht geschrieben werden: " + dateiSchief) : null,
      st.gewaehlt ? null : h("p", { class: "hinweis" }, st.einfachMoeglich ? "Aus. Ein Tipp genügt: Danach sichert die App nach jeder Änderung von selbst in „Dokumente/MyMedialog“. Die Dateien bleiben auch erhalten, wenn du die App löschst."
          : "Aus. Wähle einmal einen Ordner (z. B. Dokumente/MyMedialog), dann sichert die App von selbst. Die Datei bleibt auch erhalten, wenn du die App löschst."),
      schief ? h("p", { class: "hinweis fehler", role: "alert" }, "Das letzte Schreiben hat nicht geklappt: " + schief) : null,
      h("div", { class: "zeile breit" }, !st.gewaehlt && st.einfachMoeglich ? h("button", { class: "haupt", onclick: async () => {
        meldung.textContent = ""; fehler.textContent = "";
        try { await schalteEin(ctx); } catch (e) { fehler.textContent = "Einschalten nicht möglich: " + e.message; }
        await ladeOrdner(); await ladeZiel();
      } }, "Einschalten") : null,
      h("button", { class: st.gewaehlt || st.einfachMoeglich ? "sekundaer" : "haupt", onclick: async () => {
        meldung.textContent = ""; fehler.textContent = "";
        try { const r = await waehleOrdner(ctx); if (r.wiederhergestellt) meldung.textContent = "Wiederhergestellt: " + r.wiederhergestellt + " Titel aus dem Ordner."; await ladeOrdner(); await ladeZiel(); }
        catch (e) { fehler.textContent = "Ordner nicht nutzbar: " + e.message; }
      } }, st.gewaehlt ? "Anderen Ordner wählen" : st.einfachMoeglich ? "Eigenen Ordner wählen …" : "Ordner wählen"),
      st.gewaehlt ? h("button", { class: "sekundaer", onclick: async () => { await schalteAus(); await ladeOrdner(); await ladeZiel(); } }, "Ausschalten") : null)].filter(Boolean));
  }
  // Die Seite zeigt den Stand live: Die Sicherung laeuft erst einige Sekunden nach der Aenderung.
  if (ordnerMoeglich()) {
    const neu = () => { if (ordner.isConnected) ladeOrdner(); else for (const w of ["mymedialog-ordner", "mymedialog-gesichert"]) window.removeEventListener(w, neu); };
    setTimeout(() => { for (const w of ["mymedialog-ordner", "mymedialog-gesichert"]) window.addEventListener(w, neu); });
  }
  ladeOrdner();
  ladeAuto().catch((e) => { auto.textContent = "Sicherungen konnten nicht gelesen werden: " + e.message; });
  root.append(
    h("h2", null, "Sicherung"),
    h("p", null, "Deine Bibliothek liegt nur auf diesem Gerät ", anzahlText, ". ", rat),
    ordnerMoeglich() ? ordner : "",
    ordnerMoeglich() ? h("h3", { class: "von-hand" }, "Von Hand sichern") : "",
    h("div", { class: "zeile breit" },
      knopf,
      h("button", { class: "sekundaer", onclick: () => datei.click() }, "Sicherung einspielen …"), datei,
      // In der App zusaetzlich verschicken (Cloud, Mail, anderes Handy); zum Speichern ist der Knopf links da.
      istNativ() ? h("button", { class: "sekundaer", onclick: async () => download(sicherungsName(bib.zustand), await alsDatei(bib.zustand)) }, "Sicherung senden …") : null),
    meldung, fehler, letzte, ziel,
    istIos() ? h("div", { class: "hinweis ios-hinweis" },
      h("p", null, "So speicherst du auf iPhone/iPad:"),
      h("ol", null,
        h("li", null, "Tippe auf „Sicherung speichern (Datei)“."),
        h("li", null, "Wische im Menü nach unten und wähle „In Dateien sichern“."),
        h("li", null, "Wähle iCloud Drive und tippe auf „Sichern“."),
        h("li", null, "Gibt es die Datei schon, wähle „Ersetzen“. So bleibt es bei einer Datei.")),
      h("p", null, "Safari kann die Daten einer Web-App löschen. Mit der Datei in iCloud Drive holst du alles zurück.")) : "",
    h("p", { class: "hinweis" }, "Einspielen fügt nur hinzu: vorhandene Titel und Bewertungen bleiben unverändert. Auf einem neuen Gerät oder nach dem Löschen der App-Daten holt das Einspielen deine ganze Bibliothek zurück."),
    zahlAbschnitt(ctx) || "",
    h("section", { class: "auto-sicherungen" }, h("h3", null, "Zum Lesen und Ausdrucken"),
      h("p", { class: "hinweis" }, "Die Sicherungsdatei versteht nur die App. Zum Anschauen gibt es ein PDF mit allen Titeln, Noten, Notizen und deiner Merkliste. Einspielen lässt es sich nicht."),
      h("div", { class: "zeile breit" }, pdfKnopf)),
    auto,
    h("p", { class: "hinweis" }, ctx.dauerhaft ? "Das Gerät hält die Daten dauerhaft vor (auch bei knappem Speicher)." : "Das Gerät hat den Speicher nicht als dauerhaft zugesagt. Eine Sicherungsdatei ist deshalb besonders wichtig."));
}
