const STANDARD = [
  ["anime", "Anime", "Anime"], ["serie", "Serie", "Serien"], ["film", "Film", "Filme"], ["manga", "Manga", "Manga"],
  ["buch", "Buch", "Bücher"], ["spiel", "Spiel", "Spiele"], ["sonstiges", "Sonstiges", "Sonstiges"],
];

export const standardArten = () => STANDARD.map(([id, name, plural]) => ({ id, name, plural }));

const slug = (n) => n.toLowerCase().replace(/ä/g, "ae").replace(/ö/g, "oe").replace(/ü/g, "ue").replace(/ß/g, "ss").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

export function artHinzufuegen(liste, name) {
  const n = String(name || "").trim();
  if (!n || n.length > 30) throw new Error("Bitte einen Namen mit 1 bis 30 Zeichen eingeben.");
  if (liste.some((a) => a.name.toLowerCase() === n.toLowerCase() || a.plural.toLowerCase() === n.toLowerCase())) throw new Error("„" + n + "“ gibt es schon.");
  let id = slug(n).slice(0, 30).replace(/-$/, "") || "art-" + Math.random().toString(36).slice(2, 7);
  const basis = id;
  for (let i = 2; liste.some((a) => a.id === id); i++) id = basis.slice(0, 26) + "-" + i;
  return liste.concat([{ id, name: n, plural: n }]);
}

export function artName(liste, id) {
  const a = liste.find((x) => x.id === id);
  return a ? a.name : id;
}

// Die n Arten mit den meisten Titeln stehen oben (bei Gleichstand gilt die bestehende Reihenfolge), der Rest unter "mehr".
export function chipAufteilung(arten, titel, n = 3) {
  const zahl = new Map(arten.map((a) => [a.id, 0]));
  for (const t of titel) if (zahl.has(t.art)) zahl.set(t.art, zahl.get(t.art) + 1);
  const rang = arten.map((a, i) => ({ a, i, z: zahl.get(a.id) })).sort((x, y) => y.z - x.z || x.i - y.i);
  const oben = rang.slice(0, n).map((x) => x.a);
  const mehr = rang.slice(n).sort((x, y) => x.i - y.i).map((x) => x.a);
  return { oben, mehr };
}
