import { h } from "./dom.js";

// Meldet "Neue Version verfügbar": Der neue Service Worker wartet, bis der Nutzer auf "Aktualisieren" klickt.
export function ueberwacheUpdates() {
  if (!("serviceWorker" in navigator)) return;
  let leiste = null, neuLaden = false;
  const zeige = (worker) => {
    if (leiste) return;
    leiste = h("div", { class: "update-leiste", role: "status" },
      h("span", null, "Neue Version verfügbar."),
      h("button", { type: "button", class: "haupt kein-abstand", onclick: () => { neuLaden = true; worker.postMessage("aktualisieren"); } }, "Aktualisieren"),
      h("button", { type: "button", class: "sekundaer kein-abstand", "aria-label": "Später", onclick: () => leiste.remove() }, "Später"));
    document.body.append(leiste);
  };
  navigator.serviceWorker.addEventListener("controllerchange", () => { if (neuLaden) location.reload(); });
  navigator.serviceWorker.register("sw.js").then((reg) => {
    const pruefe = () => { if (reg.waiting && navigator.serviceWorker.controller) zeige(reg.waiting); };
    pruefe();
    reg.addEventListener("updatefound", () => {
      const w = reg.installing;
      if (w) w.addEventListener("statechange", () => { if (w.state === "installed") pruefe(); });
    });
    const suche = () => reg.update().catch(() => {});
    document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") suche(); });
    setInterval(suche, 30 * 60 * 1000);
  }).catch(() => {});
}
