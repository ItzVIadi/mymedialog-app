import { holeJson } from "./gemeinsam.js";

// Buecher ueber Open Library (kostenlos, ohne Schluessel). Ein Treffer ist ein Werk (nicht jede Ausgabe).
export async function suche(text, { fetch: f = fetch, signal } = {}) {
  const url = "https://openlibrary.org/search.json?limit=25&fields=key,title,first_publish_year,cover_i,author_name&q=" + encodeURIComponent(text);
  const j = await holeJson(f, url, { signal });
  return (Array.isArray(j && j.docs) ? j.docs : []).filter((d) => d && typeof d.title === "string" && /^\/works\/OL\d+W$/.test(d.key || "")).map((d) => ({
    quelle: "openlibrary", quelleId: d.key.slice("/works/".length), titel: d.title, titelAlt: [],
    jahr: Number.isInteger(d.first_publish_year) ? d.first_publish_year : null, art: "buch",
    bild: Number.isInteger(d.cover_i) ? "https://covers.openlibrary.org/b/id/" + d.cover_i + "-M.jpg" : null,
    genres: [], sprachen: [], autoren: Array.isArray(d.author_name) ? d.author_name.filter((a) => typeof a === "string").slice(0, 3) : [],
  }));
}

const bild = (n) => (Number.isInteger(n) ? "https://covers.openlibrary.org/b/id/" + n + "-M.jpg" : null);
// Werk aus einer Liste, bei der Open Library die deutsche Ausgabe mitliefert
export function ausWerk(d) {
  if (!d || typeof d.title !== "string" || !/^\/works\/OL\d+W$/.test(d.key || "")) return null;
  const e = d.editions && Array.isArray(d.editions.docs) ? d.editions.docs[0] : null, deutsch = e && (e.language || []).includes("ger") && typeof e.title === "string" ? e.title.replace(/\s*\.+\s*$/, "").trim() : "";
  const titel = deutsch || d.title;
  return { quelle: "openlibrary", quelleId: d.key.slice("/works/".length), titel, titelAlt: titel === d.title ? [] : [d.title], jahr: Number.isInteger(d.first_publish_year) ? d.first_publish_year : null, art: "buch",
    bild: bild(e && e.cover_i > 0 ? e.cover_i : d.cover_i), genres: [], sprachen: [], autoren: Array.isArray(d.author_name) ? d.author_name.filter((a) => typeof a === "string").slice(0, 3) : [] };
}
