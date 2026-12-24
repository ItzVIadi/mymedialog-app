import { h } from "./dom.js";
import { offeneAenderungen } from "../sicherungshinweis.js";
import { istIos, letzteSicherung } from "./sicherung.js";

// iPhone/iPad: Beim Verlassen darf eine Web-App nichts anzeigen. Darum leise Zeichen: ein Punkt am Menue-Knopf, die Zahl beim
// Eintrag "Sicherung" und (wenn Mitteilungen erlaubt sind) eine rote Zahl am App-Symbol auf dem Home-Bildschirm.
export const offen = (zustand) => (istIos() ? offeneAenderungen(zustand, letzteSicherung()) : 0);

export const zahlMoeglich = () => istIos() && !!navigator.standalone && "setAppBadge" in navigator && typeof Notification !== "undefined";
export const zahlErlaubnis = () => (zahlMoeglich() ? Notification.permission : "nein"); // "default" = noch nicht gefragt

export function setzeZahl(n) {
  if (!zahlMoeglich()) return;
  try { Promise.resolve(n > 0 ? navigator.setAppBadge(Math.min(n, 99)) : navigator.clearAppBadge()).catch(() => {}); } catch (_) { /* nur ein Hinweis */ }
}

// Abschnitt auf der Seite "Sicherung"
export function zahlAbschnitt(ctx) {
  if (!zahlMoeglich()) return null;
  const abschnitt = h("section", { class: "auto-sicherungen zahl-abschnitt" });
  const zeichne = () => {
    const e = zahlErlaubnis();
    abschnitt.replaceChildren(...[h("h3", null, "Erinnerung am App-Symbol"),
      h("p", { class: "hinweis" }, e === "granted" ? "An. Am App-Symbol steht eine rote Zahl, solange Änderungen noch nicht in deiner Sicherungsdatei sind. Nach dem Sichern verschwindet sie."
        : e === "denied" ? "Aus. Zum Einschalten: iPhone-Einstellungen → Mitteilungen → MyMedialog → erlauben."
          : "Eine rote Zahl am App-Symbol zeigt dir beim Verlassen, wie viele Änderungen noch nicht gesichert sind. Dafür fragt das iPhone nach Mitteilungen. MyMedialog schickt dir keine Nachrichten."),
      e === "default" ? h("button", { class: "haupt", onclick: async () => { try { await Notification.requestPermission(); } catch (_) {} setzeZahl(offen(ctx.bib.zustand)); zeichne(); } }, "Einschalten") : null].filter(Boolean));
  };
  zeichne();
  return abschnitt;
}
