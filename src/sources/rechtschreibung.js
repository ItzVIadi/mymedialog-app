// Rechtschreibhilfe ueber die Wikipedia-Suche (kostenlos, ohne Schluessel): "Deathnote" -> "death note", "Herr der Rigne" -> "herr der ringe".
// Antworten merken: Wikipedia drosselt, wenn man zu oft fragt
const gemerkt = new Map();
export async function vorschlag(text, { fetch: f = globalThis.fetch, signal } = {}) {
  let merk = gemerkt.get(f);
  if (!merk) gemerkt.set(f, (merk = new Map()));
  const k = text.toLowerCase();
  if (merk.has(k)) return merk.get(k);
  for (const sprache of ["de", "en"]) {
    try {
      const r = await f("https://" + sprache + ".wikipedia.org/w/api.php?action=query&list=search&srinfo=suggestion&srlimit=1&format=json&origin=*&srsearch=" + encodeURIComponent(text), { signal });
      if (!r.ok) return null; // gedrosselt oder gestoert: nicht nachbohren
      const s = (await r.json())?.query?.searchinfo?.suggestion;
      // Nur uebernehmen, wenn es ein schlichter Begriff ist (keine Suchoperatoren)
      if (s && /^[^:"*~]{3,80}$/.test(s) && s.toLowerCase() !== text.toLowerCase()) { merk.set(k, s); return s; }
    } catch (_) { return null; } // ohne Netz oder abgebrochen: keine Hilfe
  }
  merk.set(k, null);
  return null;
}
