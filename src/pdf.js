// Kleiner PDF-Schreiber ohne Bibliothek: A4, Helvetica (normal/fett), Linien und Graustufen-Bilder fuer Zeichen, die Helvetica nicht kennt.
const HOCH = 842, BREIT = 595;
const NORMAL = [278,278,355,556,556,889,667,191,333,333,389,584,278,333,278,278,556,556,556,556,556,556,556,556,556,556,278,278,584,584,584,556,1015,667,667,722,722,667,611,778,722,278,500,667,556,833,722,778,667,778,722,667,611,722,667,944,667,667,611,278,278,278,469,556,333,556,556,500,556,556,278,556,556,222,222,500,222,833,556,556,556,556,333,500,278,556,500,722,500,500,500,334,260,334,584];
const FETT = [278,333,474,556,556,889,722,238,333,333,389,584,278,333,278,278,556,556,556,556,556,556,556,556,556,556,333,333,584,584,584,611,975,722,722,722,722,667,611,778,722,278,556,722,611,833,722,778,667,778,722,667,611,722,667,944,667,667,611,333,278,333,584,556,333,556,611,556,611,556,333,611,611,278,278,556,278,889,611,611,611,611,389,556,333,611,556,778,556,556,500,389,280,389,584];
// Windows-1252: Zeichen 0x80 bis 0x9F
const CP = { "€": 128, "‚": 130, "ƒ": 131, "„": 132, "…": 133, "†": 134, "‡": 135, "ˆ": 136, "‰": 137, "Š": 138, "‹": 139, "Œ": 140, "Ž": 142, "‘": 145, "’": 146, "“": 147, "”": 148, "•": 149, "–": 150, "—": 151, "˜": 152, "™": 153, "š": 154, "›": 155, "œ": 156, "ž": 158, "Ÿ": 159 };
const BREITEN = { "–": 556, "—": 1000, "…": 1000, "•": 350, "„": 333, "“": 333, "”": 333, "‚": 222, "‘": 222, "’": 222, "€": 556, "™": 1000, "ß": 611, "·": 278, "Æ": 1000, "æ": 889, "Ø": 778, "ø": 611, "Œ": 1000, "œ": 944, "«": 556, "»": 556, "×": 584, "°": 400 };
const code = (z) => { const c = z.codePointAt(0); return (c >= 32 && c < 127) || (c >= 160 && c < 256) ? c : CP[z] || 0; };
export const kannZeichen = (z) => code(z) > 0;
function zeichenBreite(z, fett) {
  const liste = fett ? FETT : NORMAL, c = z.charCodeAt(0);
  if (c < 127) return liste[c - 32];
  if (BREITEN[z]) return BREITEN[z];
  const g = z.normalize("NFD").charCodeAt(0); // ä ist so breit wie a
  return g >= 32 && g < 127 ? liste[g - 32] : 556;
}
// Text in Stuecke teilen: Helvetica kann es / muss als Bild gemalt werden
function stuecke(text) {
  const aus = [];
  for (const z of String(text)) { const ok = kannZeichen(z), l = aus.at(-1); if (l && l.ok === ok) l.t += z; else aus.push({ ok, t: z }); }
  return aus;
}
const bytes = (s) => Uint8Array.from(s, (c) => c.charCodeAt(0) & 255);
const zahl = (n) => String(Math.round(n * 100) / 100);
async function zlib(b) { return new Uint8Array(await new Response(new Blob([b]).stream().pipeThrough(new CompressionStream("deflate"))).arrayBuffer()); }

// `male(text, fett, groesse)` -> { b, h (Punkte), unter (Punkte unter der Grundlinie), px, py, grau } oder null
export function neuesPdf({ male = null, titel = "" } = {}) {
  const seiten = [], bilder = new Map();
  let s = null;
  const bild = (t, fett, g) => { const k = [t, fett, g].join("|"); if (!bilder.has(k)) { const b = male && male(t, fett, g); bilder.set(k, b ? { ...b, name: "B" + bilder.size } : null); } return bilder.get(k); };
  const teile = (t, fett, g) => stuecke(String(t).normalize("NFC").replace(/[\u0000-\u001f\u200b-\u200f\ufe0e\ufe0f]/g, " ")).map((x) => (x.ok ? x : bild(x.t, fett, g) ? { ...x, bild: bild(x.t, fett, g) } : { ok: true, t: "?".repeat([...x.t].length) }));
  const breite = (t, fett, g) => teile(t, fett, g).reduce((n, x) => n + (x.bild ? x.bild.b : [...x.t].reduce((m, z) => m + zeichenBreite(z, fett), 0) * g / 1000), 0);
  return {
    BREIT, HOCH, breite,
    seite() { s = { teile: [], bilder: new Set() }; seiten.push(s); },
    get seiten() { return seiten.length; },
    waehle(n) { s = seiten[n]; },
    text(t, x, y, { fett = false, g = 10, grau = 0 } = {}) {
      for (const k of teile(t, fett, g)) {
        if (k.bild) { s.bilder.add(k.bild); s.teile.push("q " + zahl(k.bild.b) + " 0 0 " + zahl(k.bild.h) + " " + zahl(x) + " " + zahl(HOCH - y - k.bild.unter) + " cm /" + k.bild.name + " Do Q"); x += k.bild.b; continue; }
        const hex = [...k.t].map((z) => code(z).toString(16).padStart(2, "0")).join("");
        s.teile.push("BT " + zahl(grau) + " g /" + (fett ? "F2" : "F1") + " " + zahl(g) + " Tf " + zahl(x) + " " + zahl(HOCH - y) + " Td <" + hex + "> Tj ET");
        x += [...k.t].reduce((m, z) => m + zeichenBreite(z, fett), 0) * g / 1000;
      }
    },
    linie(x1, x2, y, grau = 0.8) { s.teile.push(zahl(grau) + " G 0.6 w " + zahl(x1) + " " + zahl(HOCH - y) + " m " + zahl(x2) + " " + zahl(HOCH - y) + " l S"); },
    // Zeilenumbruch nach Woertern; ein Wort, das allein nicht passt, wird getrennt
    umbruch(text, platz, fett, g) {
      const zeilen = [];
      for (const absatz of String(text).split(/\r?\n/)) {
        let z = "";
        for (let w of absatz.split(/\s+/).filter(Boolean)) {
          if (breite(z ? z + " " + w : w, fett, g) <= platz) { z = z ? z + " " + w : w; continue; }
          if (z) { zeilen.push(z); z = ""; }
          let zeichen = [...w];
          while (breite(zeichen.join(""), fett, g) > platz) { let n = zeichen.length - 1; while (n > 1 && breite(zeichen.slice(0, n).join(""), fett, g) > platz) n = n > 40 ? Math.ceil(n * 0.8) : n - 1; zeilen.push(zeichen.slice(0, n).join("")); zeichen = zeichen.slice(n); if (n < 1) break; }
          z = zeichen.join("");
        }
        zeilen.push(z);
      }
      return zeilen;
    },
    async fertig() {
      const objekte = [], neu = (kopf, daten = null) => { objekte.push({ kopf, daten }); return objekte.length; };
      neu("<< /Type /Catalog /Pages 2 0 R /Lang (de-DE) >>"); neu("");
      neu("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>"); neu("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>");
      const info = neu("<< /Title <feff" + [...String(titel)].flatMap((z) => z.split("")).map((z) => z.charCodeAt(0).toString(16).padStart(4, "0")).join("") + "> /Producer (MyMedialog) >>");
      for (const b of bilder.values()) if (b) { const d = await zlib(b.grau); b.nr = neu("<< /Type /XObject /Subtype /Image /Width " + b.px + " /Height " + b.py + " /ColorSpace /DeviceGray /BitsPerComponent 8 /Filter /FlateDecode /Length " + d.length + " >>", d); }
      const kinder = [];
      for (const x of seiten) {
        const d = await zlib(bytes(x.teile.join("\n"))), inhalt = neu("<< /Filter /FlateDecode /Length " + d.length + " >>", d);
        kinder.push(neu("<< /Type /Page /Parent 2 0 R /MediaBox [0 0 " + BREIT + " " + HOCH + "] /Contents " + inhalt + " 0 R /Resources << /Font << /F1 3 0 R /F2 4 0 R >>" + (x.bilder.size ? " /XObject << " + [...x.bilder].map((b) => "/" + b.name + " " + b.nr + " 0 R").join(" ") + " >>" : "") + " >> >>"));
      }
      objekte[1].kopf = "<< /Type /Pages /Count " + kinder.length + " /Kids [" + kinder.map((k) => k + " 0 R").join(" ") + "] >>";
      const aus = [bytes("%PDF-1.4\n%\u00e2\u00e3\u00cf\u00d3\n")], stellen = []; let p = aus[0].length;
      const schreib = (b) => { aus.push(b); p += b.length; };
      objekte.forEach((o, i) => { stellen.push(p); schreib(bytes(i + 1 + " 0 obj\n" + o.kopf + "\n")); if (o.daten) { schreib(bytes("stream\n")); schreib(o.daten); schreib(bytes("\nendstream\n")); } schreib(bytes("endobj\n")); });
      const x = p;
      schreib(bytes("xref\n0 " + (objekte.length + 1) + "\n0000000000 65535 f \n" + stellen.map((n) => String(n).padStart(10, "0") + " 00000 n \n").join("") + "trailer\n<< /Size " + (objekte.length + 1) + " /Root 1 0 R /Info " + info + " 0 R >>\nstartxref\n" + x + "\n%%EOF\n"));
      const ganz = new Uint8Array(p); let q = 0; for (const b of aus) { ganz.set(b, q); q += b.length; }
      return ganz;
    },
  };
}
