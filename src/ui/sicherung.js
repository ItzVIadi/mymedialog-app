import { h } from "./dom.js";
import { exportiere, importiere } from "../exportimport.js";

export const sicherungsName = () => "watchlog-" + new Date().toISOString().slice(0, 10) + ".json";

export function download(name, inhalt, typ = "application/json") {
  const blob = new Blob([inhalt], { type: typ });
  const url = URL.createObjectURL(blob);
  const a = h("a", { href: url, download: name });
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}

export function zeigeSicherung(root, ctx) {
  const { bib } = ctx;
  const meldung = h("p", { class: "hinweis", "aria-live": "polite" });
  const fehler = h("p", { class: "hinweis fehler", role: "alert" });
  const anzahl = Object.keys(bib.zustand.titel).length;
  const datei = h("input", { type: "file", accept: ".json,application/json", "aria-label": "Sicherungsdatei wählen", hidden: true });
  datei.addEventListener("change", async () => {
    meldung.textContent = ""; fehler.textContent = "";
    const f = datei.files && datei.files[0];
    if (!f) return;
    try {
      if (f.size > 100 * 1024 * 1024) throw new Error("Datei ist zu groß.");
      const r = importiere(await f.text(), bib.zustand);
      const vorher = bib.zustand;
      bib.zustand = r.zustand;
      try { await ctx.speichern(); } catch (e) { bib.zustand = vorher; throw e; }
      meldung.textContent = r.hinzugefuegt + " neu oder ergänzt, " + r.uebersprungen + " schon vorhanden (übersprungen). Nichts wurde überschrieben.";
    } catch (e) { fehler.textContent = "Import nicht möglich: " + e.message.replace(/\.?$/, ".") + " Deine Bibliothek wurde nicht verändert."; }
    datei.value = "";
  });
  const auto = h("section", { class: "auto-sicherungen" });
  const zeit = (iso) => { const d = new Date(iso); return isNaN(d) ? "?" : d.toLocaleString("de-DE", { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" }); };
  async function ladeAuto() {
    const liste = await bib.sicherungen();
    auto.replaceChildren(...[h("h3", null, "Automatische Sicherungen im Browser"),
      h("p", { class: "hinweis" }, "Vor jedem Speichern legt Watchlog den vorherigen Stand zur Seite. Es gibt immer nur diese eine Sicherung, sie wird bei jedem Speichern ersetzt. Gilt nur in diesem Browser. Eine Sicherungsdatei brauchst du trotzdem."),
      bib.sicherungsFehler ? h("p", { class: "hinweis fehler", role: "alert" }, "Die automatische Sicherung hat zuletzt nicht geklappt: " + bib.sicherungsFehler) : null,
      liste.length ? h("ul", { class: "auto-liste" }, liste.map((e) => h("li", null,
        h("span", null, "Stand vor dem letzten Speichern" + " · " + zeit(e.zeit) + " · " + e.titel + (e.titel === 1 ? " Titel" : " Titel")),
        h("button", { class: "sekundaer", onclick: async () => {
          if (!confirm("Bibliothek auf den Stand vom " + zeit(e.zeit) + " (" + e.titel + " Titel) zurücksetzen? Der jetzige Stand wird vorher selbst gesichert.")) return;
          meldung.textContent = ""; fehler.textContent = "";
          try { await bib.wiederherstellen(e.key); meldung.textContent = "Wiederhergestellt: Stand vom " + zeit(e.zeit) + ". Der Stand davor liegt jetzt als „vor dem letzten Speichern“ bereit."; await ladeAuto(); }
          catch (err) { fehler.textContent = "Wiederherstellen nicht möglich: " + err.message; }
        } }, "Wiederherstellen")))) : h("p", { class: "hinweis" }, "Noch keine automatische Sicherung (entsteht beim zweiten Speichern).")].filter(Boolean));
  }
  ladeAuto().catch((e) => { auto.textContent = "Sicherungen konnten nicht gelesen werden: " + e.message; });
  root.append(
    h("h2", null, "Sicherung"),
    h("p", null, "Deine Bibliothek liegt nur in diesem Browser (" + anzahl + " Titel). Mach regelmäßig eine Sicherungsdatei und leg sie an einen sicheren Ort, z. B. in dein Cloud-Laufwerk."),
    h("div", { class: "zeile" },
      h("button", { class: "haupt", onclick: () => download(sicherungsName(), exportiere(bib.zustand)) }, "Sicherung speichern (Datei)"),
      h("button", { class: "sekundaer", onclick: () => datei.click() }, "Sicherung einspielen …"), datei),
    h("p", { class: "hinweis" }, "Einspielen fügt nur hinzu: vorhandene Titel und Sichtungen bleiben unverändert."),
    meldung, fehler,
    auto,
    h("p", { class: "hinweis" }, ctx.dauerhaft ? "Der Browser hält die Daten dauerhaft vor (auch bei knappem Speicher)." : "Der Browser hat den Speicher nicht als dauerhaft zugesagt. Eine Sicherungsdatei ist deshalb besonders wichtig."));
}
