// Deutsche Buecher ueber die Deutsche Nationalbibliothek (kostenlos, ohne Schluessel, ohne Cover). Hoerbuecher werden ausgelassen.
const entschluessle = (s) => s.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n))).replace(/&amp;/g, "&").replace(/[\u0098\u009C]/g, "");
const alle = (block, name) => [...block.matchAll(new RegExp("<dc:" + name + "[^>]*>([\\s\\S]*?)</dc:" + name + ">", "g"))].map((m) => entschluessle(m[1]).trim());
const umdrehen = (n) => { const [nach, vor] = n.replace(/\s*\[.*?\]/g, "").split(","); return vor ? vor.trim() + " " + nach.trim() : nach.trim(); };

export async function suche(text, { fetch: f = fetch, signal } = {}) {
  const frage = String(text).replace(/["=()<>]+/g, " ").trim().split(/\s+/).map((w) => "tit=" + w).join(" and ");
  const r = await f("https://services.dnb.de/sru/dnb?version=1.1&operation=searchRetrieve&recordSchema=oai_dc&maximumRecords=25&query=" + encodeURIComponent(frage), { signal });
  if (!r.ok) throw new Error("HTTP " + r.status);
  const xml = await r.text();
  const aus = [], da = new Set();
  for (const [, block] of xml.matchAll(/<recordData>([\s\S]*?)<\/recordData>/g)) {
    const id = (/dnb:IDN"[^>]*>([0-9X-]+)</.exec(block) || [])[1];
    const roh = alle(block, "title")[0];
    if (!id || !roh || /\bCDs?\b|audio|DVD|MP3|schallplatte/i.test(alle(block, "format").concat(alle(block, "type")).join(" "))) continue;
    const titel = roh.split(" / ")[0].replace(/^\s*\[.*?\]\s*;\s*/, "").trim();
    const autoren = alle(block, "creator").filter((c) => !/Sprecher|Übersetzer|Illustrator|Herausgeber/.test(c)).map(umdrehen).slice(0, 3);
    const doppelt = titel.toLowerCase() + "|" + (autoren[0] || "").toLowerCase(); // viele Ausgaben desselben Buchs
    if (da.has(doppelt)) continue;
    da.add(doppelt);
    const jahr = /\d{4}/.exec(alle(block, "date")[0] || "");
    aus.push({ quelle: "dnb", quelleId: id, titel, titelAlt: [], jahr: jahr ? Number(jahr[0]) : null, art: "buch", bild: null, genres: [], sprachen: alle(block, "language").includes("ger") ? ["Deutsch"] : [], autoren });
  }
  return aus;
}
