import { h } from "./dom.js";
import { sicherungFaellig, datenVerloren } from "../sicherungshinweis.js";
import { ordnerMoeglich, ordnerStatus, schalteEin } from "./autosicherung.js";
import { speichereSicherung, letzteSicherung, spaeterBis, verschiebeErinnerung, istIos, datenMerk, vergissDaten } from "./sicherung.js";

// Rote Leiste: Die Bibliothek ist leer, obwohl sie frueher Titel hatte (Daten vom Geraet geloescht?).
export function verlustLeiste(zustand, einspielen = null) {
  const merk = datenMerk();
  if (!datenVerloren(zustand, merk)) return null;
  const leiste = h("div", { class: "sicherungs-leiste verlust", role: "alert" },
    h("span", null, "Deine Bibliothek ist leer, vorher waren es " + merk.titel + " Titel. Hat das Gerät die Daten gelöscht? Spiel deine Sicherungsdatei ein."),
    einspielen ? h("button", { class: "haupt klein", onclick: einspielen }, "Sicherung einspielen") : h("a", { class: "knopf haupt klein", href: "#/sicherung" }, "Sicherung einspielen"),
    h("button", { class: "sekundaer klein", onclick: () => { vergissDaten(); leiste.remove(); } }, "Ist so gewollt"));
  return leiste;
}

// Erinnerung oben in der Bibliothek, wenn viel Neues seit der letzten Sicherungsdatei dazugekommen ist.
export function sicherungsLeiste(ctx) {
  // Android-App ohne gewaehlten Ordner: zuerst den automatischen Schutz anbieten.
  if (ordnerMoeglich()) {
    const platz = h("div", { class: "schutz-platz" });
    ordnerStatus().then((st) => {
      if (st.gewaehlt || !Object.keys(ctx.bib.zustand.titel).length) return;
      const leiste = h("div", { class: "sicherungs-leiste", role: "status" },
        h("span", null, "Schütze deine Einträge: Ein Tipp, dann sichert die App nach jeder Änderung von selbst."),
        h("button", { class: "haupt klein", onclick: async () => {
          try { if (!(await schalteEin(ctx))) return; } catch (e) { alert("Einschalten nicht möglich: " + e.message); return; }
          leiste.replaceChildren(h("span", null, "✓ Automatische Sicherung ist an. Du musst nichts mehr tun.")); setTimeout(() => leiste.remove(), 6000);
        } }, "Einschalten"));
      platz.append(leiste);
    });
    return platz;
  }
  const r = sicherungFaellig(ctx.bib.zustand, letzteSicherung(), spaeterBis(), Date.now(), istIos());
  if (!r.faellig) return null;
  let text = r.nieGesichert ? "Du hast noch keine Sicherungsdatei. Deine Bibliothek liegt nur auf diesem Gerät." : r.aenderungen + (r.aenderungen === 1 ? " Änderung" : " Änderungen") + " seit der letzten Sicherung.";
  if (istIos() && r.nieGesichert) text += " Auf dem iPhone kann Safari sie löschen. Speichere die Datei am besten in iCloud Drive.";
  const leiste = h("div", { class: "sicherungs-leiste", role: "status" },
    h("span", null, text),
    h("button", { class: "haupt klein", onclick: async () => { if (await speichereSicherung(ctx.bib.zustand)) leiste.remove(); } }, "Sicherung speichern"),
    h("button", { class: "sekundaer klein", onclick: () => { verschiebeErinnerung(24); leiste.remove(); } }, "Später"));
  return leiste;
}
