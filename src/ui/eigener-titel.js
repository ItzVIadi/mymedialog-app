import { h } from "./dom.js";
import { setzeStatus, STATUS } from "../status.js";
import { erstelleEigenenTitel, doppelter } from "../eigen.js";
import { doppeltFrage } from "./vorschau.js";
import { genreWahl } from "./genrewahl.js";
import { bildWahl } from "./bildwahl.js";
import { entwurfAnbinden } from "./entwurf-ui.js";
import { inOrdner } from "../gruppen.js";

export function zeigeEigenenTitel(root, ctx, vorname, gid) {
  const { bib } = ctx;
  const ordner = gid && (bib.zustand.gruppen || {})[gid];
  const fehler = h("p", { class: "hinweis fehler", role: "alert" });
  const name = h("input", { type: "text", maxlength: 200, value: vorname || "", "aria-label": "Name des Titels", placeholder: "Name" });
  const art = h("select", { "aria-label": "Art" }, bib.zustand.arten.map((a) => h("option", { value: a.id }, a.name)));
  const jahr = h("input", { type: "text", inputmode: "numeric", maxlength: 4, "aria-label": "Jahr (optional)", placeholder: "Jahr (optional)" });
  const bild = bildWahl({ beiAenderung: () => {} });
  let genres = [];
  const genrePlatz = h("div"), genreText = h("span", { class: "detail-text" });
  const zeichneGenres = () => { genreText.textContent = genres.join(", "); genrePlatz.replaceChildren(genreWahl({ art: art.value, hat: () => genres, titel: bib.zustand.titel, umschalten: (g, an) => { genres = genres.filter((x) => x !== g).concat(an ? [g] : []); genreText.textContent = genres.join(", "); art.dispatchEvent(new Event("input", { bubbles: true })); } })); };
  art.addEventListener("change", zeichneGenres);

  const status = h("select", { "aria-label": "Status" }, STATUS.map(([k, n]) => h("option", { value: k }, n)));
  const wieWeiter = h("p", { class: "hinweis wie-weiter" });
  const zeigeWieWeiter = () => { wieWeiter.textContent = status.value === "gesehen" ? "Nach „Anlegen“ öffnet sich gleich deine erste Bewertung. Dort benotest du Kategorien wie „Story“ und die Genres." : "Bewerten kannst du den Titel später auf seiner Seite, mit Kategorien wie „Story“ und den Genres."; };
  status.addEventListener("change", zeigeWieWeiter); zeigeWieWeiter();
  const banner = h("p", { class: "hinweis", "aria-live": "polite" });
  let entwurf = null;

  async function speichern(e) {
    e.preventDefault();
    fehler.textContent = "";
    try {
      const t = erstelleEigenenTitel(bib.zustand, { titel: name.value, art: art.value, jahr: jahr.value, bild: bild.holeBild() });
      const da = doppelter(bib.zustand, t);
      if (da && !confirm(doppeltFrage(da))) return;
      t.eigeneGenres = genres.slice();
      setzeStatus(bib.zustand, t, status.value);
      bib.titelHinzufuegen(t);
      if (ordner) inOrdner(bib.zustand, t.id, { gid });
      await ctx.speichern();
      await entwurf.fertig();
      ctx.ersetze("#/titel/" + encodeURIComponent(t.id) + (status.value === "gesehen" ? "?aktion=sichtung" : "")); // gesehen: gleich bewerten
    } catch (err) { fehler.textContent = err.message; }
  }
  root.append(h("a", { href: "#/neu", class: "zurueck", onclick: (e) => { e.preventDefault(); history.back(); } }, "← Zurück"), h("h2", null, "Eigenen Titel anlegen"),
    ordner ? h("p", { class: "hinweis" }, "Er kommt in den Ordner „" + ordner.name + "“.") : "",
    h("p", { class: "hinweis" }, "Für alles, was keine Datenbank kennt: Name, Art und – wenn du magst – ein Bild."),
    banner,
    h("form", { onsubmit: speichern, class: "formular" },
      h("label", null, "Name", name), h("label", null, "Art", art), h("label", null, "Jahr", jahr),
      h("div", null, h("span", { class: "feldname" }, "Bild"), bild),
      h("details", { class: "form-details genre-auswahl" }, h("summary", null, "Genres – was ist es? (freiwillig)", genreText), genrePlatz),
      h("label", null, "Status", status),
      wieWeiter,
      fehler, h("button", { class: "haupt", type: "submit" }, "Anlegen")));
  zeichneGenres();
  const formEl = root.querySelector("form");
  // Name aus der Suche oder Ordner in der Adresse: eigener Entwurf, damit nichts vermischt wird.
  entwurf = entwurfAnbinden({ ctx, key: vorname ? "eigen:name:" + vorname : ordner ? "eigen:ordner:" + gid : "eigen", form: formEl, banner,
    hole: () => ({ name: name.value, art: art.value, jahr: jahr.value, status: status.value, bild: bild.holeBild(), genres }),
    setze: (w) => { name.value = w.name || ""; if ([...art.options].some((o) => o.value === w.art)) art.value = w.art; jahr.value = w.jahr || ""; if (STATUS.some(([k]) => k === w.status)) status.value = w.status; zeigeWieWeiter(); bild.setzeBild(w.bild || null); genres = Array.isArray(w.genres) ? w.genres.slice() : []; zeichneGenres(); },
    leer: () => { name.value = vorname || ""; jahr.value = ""; art.selectedIndex = 0; status.selectedIndex = 0; zeigeWieWeiter(); bild.setzeBild(null); genres = []; zeichneGenres(); } });
  setTimeout(() => name.focus(), 0);
}
