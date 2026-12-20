import { h } from "./dom.js";
import { sicherungFaellig } from "../sicherungshinweis.js";
import { speichereSicherung, letzteSicherung, spaeterBis, verschiebeErinnerung } from "./sicherung.js";

// Erinnerung oben in der Bibliothek, wenn viel Neues seit der letzten Sicherungsdatei dazugekommen ist.
export function sicherungsLeiste(ctx) {
  const r = sicherungFaellig(ctx.bib.zustand, letzteSicherung(), spaeterBis());
  if (!r.faellig) return null;
  const text = r.nieGesichert ? "Du hast noch keine Sicherungsdatei. Deine Bibliothek liegt nur auf diesem Gerät." : r.aenderungen + (r.aenderungen === 1 ? " Änderung" : " Änderungen") + " seit der letzten Sicherung.";
  const leiste = h("div", { class: "sicherungs-leiste", role: "status" },
    h("span", null, text),
    h("button", { class: "haupt klein", onclick: async () => { if (await speichereSicherung(ctx.bib.zustand)) leiste.remove(); } }, "Sicherung speichern"),
    h("button", { class: "sekundaer klein", onclick: () => { verschiebeErinnerung(24); leiste.remove(); } }, "Später"));
  return leiste;
}
