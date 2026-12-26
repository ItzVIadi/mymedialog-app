import { versionText } from "./update.js";
import { sucheJetzt } from "./ziehen.js";
import { h, info } from "./dom.js";
import { aussehenAbschnitt } from "./aussehen.js";
import { handAbschnitt } from "./hand.js";
import { quellenAbschnitt } from "./quellen.js";
import { erzeugePaket } from "../paket.js";
import { auswahlIds, anzahlGeteilt, empfehlung, linkAus, profilDateiName } from "../teilen.js";
import { download, istNativ, basisAdresse, teileLink } from "./sicherung.js";
import { artName } from "../arten.js";
import { SORTIERUNGEN } from "../sortierung.js";
import { qrMatrix } from "../qr.js";

// QR-Code als SVG (immer schwarz auf weiss mit Ruhezone, damit er auch im dunklen Design lesbar bleibt).
function qrBild(text) {
  const m = qrMatrix(text), n = m.length, r = 4;
  const NS = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(NS, "svg");
  svg.setAttribute("xmlns", NS); svg.setAttribute("viewBox", "0 0 " + (n + 2 * r) + " " + (n + 2 * r)); svg.setAttribute("shape-rendering", "crispEdges");
  svg.setAttribute("role", "img"); svg.setAttribute("aria-label", "QR-Code zum Scannen mit der Handykamera"); svg.setAttribute("class", "qr");
  const bg = document.createElementNS(NS, "rect"); bg.setAttribute("width", n + 2 * r); bg.setAttribute("height", n + 2 * r); bg.setAttribute("fill", "#fff"); svg.append(bg);
  let d = "";
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (m[y][x]) d += "M" + (x + r) + " " + (y + r) + "h1v1h-1z";
  const pfad = document.createElementNS(NS, "path"); pfad.setAttribute("d", d); pfad.setAttribute("fill", "#000"); svg.append(pfad);
  return svg;
}

export function zeigeTeilen(root, ctx) {
  const { bib } = ctx;
  const w = { modus: "alles", art: (bib.zustand.arten[0] || {}).id, anzahl: 20, notizen: bib.zustand.einstellungen.notizenTeilen };
  const erg = h("div", { class: "teilen-ergebnis", "aria-live": "polite" });
  const fehler = h("p", { class: "hinweis fehler", role: "alert" });
  let lauf = 0;

  const modus = h("select", { "aria-label": "Was teilen?", onchange: () => { w.modus = modus.value; zeigeFelder(); aktualisiere(); } },
    h("option", { value: "alles" }, "Meine ganze Bibliothek"), h("option", { value: "beste" }, "Meine besten Titel"), h("option", { value: "art" }, "Nur eine Art"));
  const anzahl = h("input", { type: "number", min: 1, max: 5000, value: 20, "aria-label": "Wie viele beste Titel", oninput: () => { w.anzahl = anzahl.value; aktualisiere(); } });
  const art = h("select", { "aria-label": "Welche Art", onchange: () => { w.art = art.value; aktualisiere(); } }, bib.zustand.arten.map((a) => h("option", { value: a.id }, a.plural || a.name)));
  const notizen = h("input", { type: "checkbox", checked: w.notizen, onchange: () => { w.notizen = notizen.checked; aktualisiere(); } });
  const zeile = h("div", { class: "feld-reihe" });
  function zeigeFelder() { zeile.replaceChildren(...[h("label", null, "Was teilen?", modus), w.modus === "beste" ? h("label", null, "Anzahl", anzahl) : null, w.modus === "art" ? h("label", null, "Art", art) : null].filter(Boolean)); }

  async function aktualisiere() {
    const mein = ++lauf; fehler.textContent = "";
    try {
      await bib.speichernWennNoetig().catch(() => {}); // Profil-ID festschreiben
      const ids = auswahlIds(bib.zustand, w);
      const n = anzahlGeteilt(bib.zustand, ids);
      if (!n) { erg.replaceChildren(h("p", { class: "hinweis" }, w.modus === "beste" ? "Du hast noch keinen Titel benotet. Wähle „Meine ganze Bibliothek“ oder gib zuerst Noten." : "In dieser Art gibt es noch nichts zu teilen.")); return; }
      const paket = await erzeugePaket(bib.zustand, { notizen: w.notizen, ids: ids || undefined });
      if (mein !== lauf) return; // veraltete Berechnung
      const e = empfehlung(paket.laenge);
      const link = linkAus(basisAdresse(), paket.text);
      const dateiName = profilDateiName(bib.zustand.name);
      const linkFeld = h("input", { type: "text", readonly: true, value: link, "aria-label": "Link zum Teilen" });
      const kopieren = h("button", { class: "haupt", disabled: e.link === "nein", onclick: async () => { try { await navigator.clipboard.writeText(link); kopieren.textContent = "Kopiert ✓"; } catch (_) { linkFeld.select(); kopieren.textContent = "Markiert – bitte Strg+C"; } } }, "Link kopieren");
      const datei = h("button", { class: "sekundaer", onclick: () => download(dateiName, paket.bytes, "application/octet-stream") }, "Datei speichern (.mymedialog)");
      const teilen = navigator.share || istNativ() ? h("button", { class: "sekundaer", onclick: () => teileLink("Mein Profil bei MyMedialog", link) }, "Teilen …") : null;
      let qr = null;
      if (e.qr) { try { qr = qrBild(link); } catch (_) { qr = null; } }
      const lokal = !istNativ() && /^(127\.0\.0\.1|localhost|\[::1\])$/.test(location.hostname);
      const rat = e.link === "sicher" ? "Der Link ist kurz genug für jeden Messenger." : e.link === "meist" ? "Der Link ist lang, geht in WhatsApp/E-Mail meist, aber nicht überall. Die Datei geht immer." : "Das ist zu groß für einen Link. Schick die Datei.";
      erg.replaceChildren(...[
        h("p", null, n + " Titel · " + paket.laenge + " Zeichen · " + (w.notizen ? "mit Notizen" : "ohne Notizen")),
        h("p", { class: "hinweis" }, rat),
        e.link === "nein" ? null : h("h3", null, "Dein Link"), e.link === "nein" ? null : linkFeld,
        h("div", { class: "zeile breit" }, kopieren, datei, teilen),
        lokal ? h("p", { class: "hinweis fehler" }, "Hinweis: Die App läuft gerade nur auf diesem Rechner. Link und QR-Code funktionieren erst auf einem anderen Gerät, wenn die App im Netz veröffentlicht ist. Die Datei funktioniert schon jetzt.") : null,
        qr ? h("section", { class: "qr-block" }, h("h3", null, "QR-Code ", info("Die andere Person hält ihre Handykamera auf den Code und tippt auf den Link, der erscheint. Danach öffnet sich MyMedialog mit deinem Profil. Das geht nur bei kleinen und mittleren Profilen; bei großen nimm Link oder Datei.")), qr,
          h("div", { class: "zeile breit" }, h("button", { class: "sekundaer", onclick: () => download("mymedialog-qr.svg", new XMLSerializer().serializeToString(qr), "image/svg+xml") }, "QR-Bild speichern"))) : h("p", { class: "hinweis" }, "Für einen QR-Code ist dieses Profil zu groß. Wähle weniger Titel (z. B. „Meine besten Titel“) oder nimm Link oder Datei."),
      ].filter(Boolean));
    } catch (err) { if (mein === lauf) { erg.replaceChildren(); fehler.textContent = "Konnte das Paket nicht erstellen: " + err.message; } }
  }

  // Ohne angeschaute Titel gibt es weder Link noch QR-Code: dann sagen, was fehlt, statt leere Felder zu zeigen.
  const leer = !anzahlGeteilt(bib.zustand, null), nurGeplant = leer && Object.keys(bib.zustand.titel).length > 0;
  if (leer) zeile.replaceChildren(h("div", { class: "teilen-leer" }, h("h3", null, "Noch kein Link und kein QR-Code"),
    h("p", { class: "hinweis" }, (nurGeplant ? "Deine Titel stehen alle auf „Noch anschauen“, und die bleiben privat. " : "") + "Sobald du einen angeschauten Titel in der Bibliothek hast, erscheinen hier dein Link und dein QR-Code. Noten sind nicht nötig."),
    h("a", { class: "knopf-link breit", href: nurGeplant ? "#/" : "#/neu" }, nurGeplant ? "Zur Bibliothek" : "Titel hinzufügen")));
  else zeigeFelder();
  root.append(h("h2", null, "Teilen ", info("Dein Profil wird in einen Text (Link) oder eine Datei verpackt. Wer ihn öffnet, bekommt eine Kopie deines Stands von jetzt, mit nichts anderem als dem, was du gewählt hast. Später neu teilen heißt: Die Person öffnet den neuen Link und ersetzt die alte Kopie. Titel auf „Noch anschauen“ werden nie mitgeschickt.")),
    h("p", null, "Schick dein Profil an jemanden. Die Person öffnet es in ihrer MyMedialog-App und sieht deine Bewertungen neben ihren eigenen. Dein Profil geht nur an die, denen du den Link oder die Datei gibst."),
    zeile, ...(leer ? [] : [h("label", { class: "haken" }, notizen, h("span", { class: "haken-text" }, "Notizen mitschicken ", info("Deine Notizen zu jeder Bewertung gehen mit, wenn das Häkchen gesetzt ist. Ohne Häkchen sieht die andere Person nur deine Punkte."))),
    h("p", { class: "hinweis" }, "Die Voreinstellung für Notizen änderst du unter „Einstellungen“.")]), erg, fehler);
  if (!leer) aktualisiere();
}

export function zeigeEinstellungen(root, ctx) {
  const { bib } = ctx;
  const e = bib.zustand.einstellungen;
  const meld = h("p", { class: "hinweis einst-meldung", role: "status" });
  const sichere = async () => { try { await ctx.speichern(); meld.textContent = "Gespeichert ✓"; } catch (_) { meld.textContent = ""; } };
  const haken = (feld, text, erklaerung) => { const i = h("input", { type: "checkbox", checked: e[feld], onchange: () => { e[feld] = i.checked; sichere(); } }); return h("label", { class: "haken" }, i, h("span", { class: "haken-text" }, text + " ", info(erklaerung))); };

  // Alles speichert sofort: Textfelder kurz nach dem Tippen, beim Verlassen des Feldes und beim Seitenwechsel.
  const textfeld = (attrs, setze) => {
    let uhr = null, offen = false;
    const jetzt = () => { clearTimeout(uhr); if (offen) { offen = false; setze(feld.value.trim()); } };
    const feld = h("input", { type: "text", maxlength: 40, ...attrs, oninput: () => { offen = true; clearTimeout(uhr); uhr = setTimeout(jetzt, 700); }, onchange: jetzt });
    ctx.beimSchliessen.add(jetzt);
    return feld;
  };
  const name = textfeld({ value: bib.zustand.name || "", "aria-label": "Dein Name" }, (w) => { if (!w) { meld.textContent = "Der Name darf nicht leer sein. Es bleibt bei „" + bib.zustand.name + "“."; return; } bib.setzeName(w); sichere(); ctx.kopfNeu(); });
  const sortierung = h("select", { "aria-label": "Sortierung beim Öffnen", onchange: () => { e.sortierung = sortierung.value; sichere(); } },
    [["zuletzt", "Zuletzt benutzte"], ...SORTIERUNGEN].map(([k, n]) => h("option", { value: k, selected: e.sortierung === k }, n)));
  const ton = textfeld({ value: e.standardTon, placeholder: "z. B. Deutsch", "aria-label": "Standard-Ton-Sprache" }, (w) => { e.standardTon = w.slice(0, 40); sichere(); });
  const version = h("p", { class: "hinweis version" });
  versionText().then((t) => { version.textContent = t; });

  root.append(h("h2", null, "Einstellungen"), h("p", { class: "hinweis" }, "Jede Änderung wird sofort gespeichert."),
    h("section", { class: "einst" }, h("h3", null, "Profil"),
      h("label", null, "Dein Name ", info("Dieser Name steht in der Kopfzeile und erscheint bei anderen, wenn du dein Profil teilst. Wer ein früher geteiltes Profil schon hat, sieht den neuen Namen erst nach einem neuen Teilen."), name)),
    aussehenAbschnitt(ctx), matchMedia("(any-pointer: coarse)").matches && handAbschnitt(),
    h("section", { class: "einst" }, h("h3", null, "Bibliothek"),
      h("label", null, "Sortierung beim Öffnen ", info("„Zuletzt benutzte“ merkt sich, was du zuletzt in der Bibliothek gewählt hast. Eine feste Wahl hier gilt jedes Mal beim Öffnen."), sortierung),
      matchMedia("(any-hover: hover)").matches && haken("hoverMenue", "Schnellmenü öffnet beim Darüberfahren mit der Maus", "Am PC öffnet sich das Menü einer Kachel schon, wenn du mit der Maus darüberfährst. Ohne Haken öffnet es sich nur per Klick. Am Handy gilt immer Tippen.")),
    h("section", { class: "einst" }, h("h3", null, "Bewerten"),
      h("label", null, "Standard-Ton-Sprache ", info("Wird bei einer neuen Bewertung vorausgefüllt, wenn der Titel keine eigene Sprache mitbringt. Du kannst sie bei jeder Bewertung ändern."), ton)),
    h("section", { class: "einst" }, h("h3", null, "Teilen"),
      haken("notizenTeilen", "Beim Teilen standardmäßig meine Notizen mitschicken", "Beim Erstellen eines Pakets kannst du das für dieses eine Paket trotzdem ändern. Titel auf „Noch anschauen“ werden nie geteilt.")),
    h("section", { class: "einst" }, h("h3", null, "Daten"),
      h("p", { class: "hinweis" }, (istNativ() ? "Deine Daten liegen nur auf diesem Gerät" : "Deine Daten liegen nur in diesem Browser auf diesem Gerät") + (ctx.dauerhaft ? " (das Gerät hat sie als dauerhaft markiert)." : ".") + " Sichere sie regelmäßig als Datei."),
      h("div", { class: "zeile" }, h("a", { class: "knopf-link", href: "#/sicherung" }, "Zur Sicherung"))), quellenAbschnitt(ctx.rawgKey), meld,
    h("section", { class: "einst" }, h("h3", null, "Update"), version, matchMedia("(pointer: coarse)").matches ? h("p", { class: "hinweis" }, "Geht auch schneller: Zieh auf einer Seite ganz oben nach unten.") : null,
      h("div", { class: "zeile" }, h("button", { type: "button", class: "sekundaer", onclick: () => sucheJetzt() }, "Nach Update suchen"))));
  if (/zu=quellen/.test(location.hash)) setTimeout(() => root.querySelector("#quellen").scrollIntoView(), 0);
}
