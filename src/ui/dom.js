// Kleine Hilfe zum Bauen von Elementen. Text kommt immer als Textknoten (nie als HTML), Bild-Adressen nur https.
export function h(tag, attrs, ...kinder) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v === false || v === null || v === undefined) continue;
    if (k === "class") el.className = v;
    else if (k.startsWith("on") && typeof v === "function") el.addEventListener(k.slice(2), v);
    else if (k === "src" || k === "href") { if (/^(https:|data:image\/|#|icons\/[a-z0-9-]+\.(svg|png)$)/.test(String(v))) el.setAttribute(k, v); }
    else el.setAttribute(k, v === true ? "" : String(v));
  }
  for (const kind of kinder.flat()) {
    if (kind === null || kind === undefined || kind === false) continue;
    el.append(kind instanceof Node ? kind : document.createTextNode(String(kind)));
  }
  return el;
}
// Enter in einem einzelnen Eingabefeld loest dasselbe aus wie der Knopf daneben.
export function beiEnter(feld, fn) { feld.addEventListener("keydown", (e) => { if (e.key === "Enter" && !e.isComposing) { e.preventDefault(); if (!e.repeat) fn(); } }); return feld; }
export function leeren(el) { while (el.firstChild) el.removeChild(el.firstChild); return el; }

// Ein unberuehrter Regler steht schon auf 5: ein Klick darauf aendert nichts und loest kein input/change aus, soll aber zaehlen.
export function klickZaehlt(regler) {
  const zaehle = () => {
    if (!regler.classList.contains("ungesetzt")) return;
    regler.dispatchEvent(new Event("input", { bubbles: true }));
    regler.dispatchEvent(new Event("change", { bubbles: true }));
  };
  regler.addEventListener("click", zaehle);
  // Finger: Android meldet beim Tipp auf die 5 keinen Klick. Beim Scrollen kommt pointercancel statt pointerup.
  regler.addEventListener("pointerup", (e) => { if (e.pointerType !== "mouse") setTimeout(zaehle, 0); });
}

// Wohin der Erklaerungstext kommt: als eigener Block unter die Zeile mit dem Knopf. Stuende er in der Zeile (oder in einer
// Flex-Reihe), wuerde er den Knopf beim Oeffnen verschieben. Liefert [Elternelement, davor einfuegen].
function platzDarunter(el) {
  const kopfzeile = el.closest("summary");
  if (kopfzeile) return [kopfzeile, null];
  const stil = (x) => getComputedStyle(x), inZeile = (x) => /^(inline|contents)/.test(stil(x).display);
  const reihe = (x) => { const s = stil(x); return s.display.includes("flex") && !s.flexDirection.startsWith("column"); };
  while (el.parentElement !== document.body && (reihe(el.parentElement) || inZeile(el.parentElement) || (el.parentElement.parentElement && reihe(el.parentElement.parentElement)))) {
    // Reihe mit Umbruch: hinter das letzte Element derselben Bildschirmzeile, dort beginnt der Text eine eigene Zeile.
    if (reihe(el.parentElement) && stil(el.parentElement).flexWrap === "wrap") {
      const unten = el.getBoundingClientRect().bottom;
      let n = el.nextElementSibling;
      while (n && (stil(n).display === "none" || n.getBoundingClientRect().top < unten)) n = n.nextElementSibling;
      return [el.parentElement, n, true];
    }
    el = el.parentElement;
  }
  const unterkante = el.getBoundingClientRect().bottom, tiefer = (x) => x.matches("input, select, textarea") && x.getBoundingClientRect().top >= unterkante - 2; // Feld in der naechsten Zeile
  let nach = el.nextElementSibling;
  while (nach && !tiefer(nach) && (inZeile(nach) || stil(nach).display === "none")) nach = nach.nextElementSibling;
  return [el.parentElement, nach];
}

// Kleiner Kreis mit "i": Der Knopf bleibt fest an seiner Stelle, die Erklaerung klappt darunter auf und wieder zu.
export function info(text) {
  const box = h("span", { class: "info-text", role: "note", hidden: true, onclick: (e) => { e.stopPropagation(); e.preventDefault(); } }, text);
  // Wird die Seite neu gezeichnet, darf der Text nicht ohne seinen Knopf stehen bleiben.
  const waechter = typeof MutationObserver === "function" ? new MutationObserver(() => { if (!knopf.isConnected) { box.remove(); waechter.disconnect(); } }) : null;
  const knopf = h("button", { type: "button", class: "info-knopf", "aria-label": "Erklärung anzeigen", "aria-expanded": "false", onclick: (e) => {
    e.stopPropagation();
    e.preventDefault();
    const auf = box.hidden;
    if (auf) { const [eltern, davor, inReihe] = platzDarunter(huelle); box.classList.toggle("in-reihe", !!inReihe); eltern.insertBefore(box, davor); if (waechter) waechter.observe(document.body, { childList: true, subtree: true }); }
    else { huelle.append(box); if (waechter) waechter.disconnect(); }
    box.hidden = !auf;
    knopf.setAttribute("aria-expanded", String(auf));
  } }, "i");
  const huelle = h("span", { class: "info" }, knopf, box);
  return huelle;
}
