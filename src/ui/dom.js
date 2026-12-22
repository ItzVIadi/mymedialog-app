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

// Kleiner Kreis mit "i": Klick zeigt/versteckt eine Erklaerung direkt daneben.
export function info(text) {
  const box = h("span", { class: "info-text", role: "note", hidden: true }, text);
  const knopf = h("button", { type: "button", class: "info-knopf", "aria-label": "Erklärung anzeigen", "aria-expanded": "false", onclick: (e) => {
    e.stopPropagation(); box.hidden = !box.hidden; knopf.setAttribute("aria-expanded", String(!box.hidden));
  } }, "i");
  return h("span", { class: "info" }, knopf, box);
}
