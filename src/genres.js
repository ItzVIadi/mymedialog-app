// Genres aus allen Quellen auf deutsche Namen vereinheitlichen, damit der Filter sie als dasselbe erkennt.
const ABBILDUNG = {
  "action": ["Action"], "adventure": ["Abenteuer"], "abenteuer": ["Abenteuer"], "animation": ["Animation"],
  "comedy": ["Komödie"], "komödie": ["Komödie"], "komoedie": ["Komödie"], "crime": ["Krimi"], "krimi": ["Krimi"],
  "documentary": ["Dokumentarfilm"], "dokumentarfilm": ["Dokumentarfilm"], "dokumentation": ["Dokumentarfilm"],
  "drama": ["Drama"], "family": ["Familie"], "familie": ["Familie"], "fantasy": ["Fantasy"],
  "history": ["Historie"], "historie": ["Historie"], "historical": ["Historie"], "horror": ["Horror"],
  "music": ["Musik"], "musik": ["Musik"], "musical": ["Musik"], "mystery": ["Mystery"],
  "romance": ["Romantik"], "romantik": ["Romantik"], "liebesfilm": ["Romantik"],
  "science fiction": ["Science Fiction"], "sci-fi": ["Science Fiction"],
  "action & abenteuer": ["Action", "Abenteuer"], "action & adventure": ["Action", "Abenteuer"],
  "sci-fi & fantasy": ["Science Fiction", "Fantasy"], "kinder": ["Kinder"], "kids": ["Kinder"],
  "thriller": ["Thriller"], "war": ["Krieg"], "krieg": ["Krieg"], "kriegsfilm": ["Krieg"], "krieg & politik": ["Krieg", "Politik"],
  "western": ["Western"], "slice of life": ["Slice of Life"], "sports": ["Sport"], "sport": ["Sport"],
  "supernatural": ["Übernatürlich"], "übernatürlich": ["Übernatürlich"], "psychological": ["Psychologisch"],
  "mahou shoujo": ["Magical Girl"], "mecha": ["Mecha"], "reality": ["Reality"], "soap": ["Soap"], "talk": ["Talk"], "news": ["Nachrichten"], "nachrichten": ["Nachrichten"],
  "rpg": ["Rollenspiel"], "shooter": ["Shooter"], "strategy": ["Strategie"], "puzzle": ["Rätsel"], "racing": ["Rennspiel"], "simulation": ["Simulation"],
  "platformer": ["Jump 'n' Run"], "arcade": ["Arcade"], "fighting": ["Prügelspiel"], "indie": ["Indie"], "casual": ["Gelegenheitsspiel"],
  "massively multiplayer": ["Mehrspieler-Online"], "educational": ["Lernspiel"], "card": ["Kartenspiel"], "board games": ["Brettspiel"],
  "tv-film": [], "tv movie": [],
};

// Kennt eine der Quellen (oder die deutsche Schreibweise) das Wort als Genre?
export const istBekanntesGenre = (name) => Object.hasOwn(ABBILDUNG, name.trim().toLowerCase());

export function normalisiereGenres(liste) {
  const aus = [];
  const gesehen = new Set();
  for (const roh of Array.isArray(liste) ? liste : []) {
    if (typeof roh !== "string") continue;
    const s = roh.trim();
    if (!s) continue;
    const treffer = Object.hasOwn(ABBILDUNG, s.toLowerCase()) ? ABBILDUNG[s.toLowerCase()] : undefined;
    const namen = treffer !== undefined ? treffer : [s.charAt(0).toUpperCase() + s.slice(1)];
    for (const n of namen) if (!gesehen.has(n.toLowerCase())) { gesehen.add(n.toLowerCase()); aus.push(n); }
  }
  return aus;
}

export const genresVon = (titel) => normalisiereGenres([].concat(titel.genres || [], titel.eigeneGenres || []));

export function alleGenres(liste) {
  const zahl = new Map();
  for (const t of liste) for (const g of genresVon(t)) zahl.set(g, (zahl.get(g) || 0) + 1);
  return [...zahl.entries()].map(([name, anzahl]) => ({ name, anzahl })).sort((a, b) => b.anzahl - a.anzahl || a.name.localeCompare(b.name, "de"));
}

export function filtereNachGenres(liste, auswahl, modus = "alle") {
  const wunsch = normalisiereGenres(auswahl);
  if (!wunsch.length) return liste.slice();
  return liste.filter((t) => {
    const hat = new Set(genresVon(t).map((g) => g.toLowerCase()));
    const treffer = wunsch.map((g) => hat.has(g.toLowerCase()));
    return modus === "eines" ? treffer.some(Boolean) : treffer.every(Boolean);
  });
}

export function eigenesGenreHinzufuegen(titel, name) {
  const n = String(name || "").trim();
  if (!n || n.length > 30) throw new Error("Bitte ein Genre mit 1 bis 30 Zeichen eingeben.");
  const neu = normalisiereGenres([n])[0] || n;
  if (genresVon(titel).some((g) => g.toLowerCase() === neu.toLowerCase())) throw new Error("„" + neu + "“ hat dieser Titel schon.");
  return Object.assign({}, titel, { eigeneGenres: (titel.eigeneGenres || []).concat([neu]) });
}

export function eigenesGenreEntfernen(titel, name) {
  return Object.assign({}, titel, { eigeneGenres: (titel.eigeneGenres || []).filter((g) => g.toLowerCase() !== String(name).toLowerCase()) });
}
