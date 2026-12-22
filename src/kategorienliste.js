// Vorschlaege fuer Kategorien (was man benotet) zum Durchschauen und Antippen. Nie Genres aufnehmen (was ein Titel IST, src/genreliste.js):
// nur Animation, Humor und Musik gibt es bewusst in beiden Listen. Ein Name darf in mehreren Gruppen stehen, gezeigt wird er einmal.
export const KATEGORIE_GRUPPEN = [
  { name: "Inhalt", arten: null, kategorien: ["Story", "Charaktere", "Spannung", "Atmosphäre", "Humor", "Emotionen", "Anfang", "Ende", "Wendungen", "Tempo", "Dialoge", "Beziehungen", "Gegenspieler", "Hauptfigur", "Welt", "Ideen", "Logik", "Tiefgang", "Botschaft", "Romanze", "Unterhaltung"] },
  { name: "Bild und Ton", arten: ["anime", "serie", "film", "sonstiges"], kategorien: ["Optik", "Musik", "Ton", "Synchronisation", "Kampfszenen", "Regie", "Schnitt", "Länge"] },
  { name: "Film und Serie", arten: ["serie", "film"], kategorien: ["Schauspieler", "Kamera", "Effekte", "Kostüme", "Kulissen", "Actionszenen", "Besetzung", "Umsetzung der Vorlage"] },
  { name: "Anime und Manga", arten: ["anime", "manga"], kategorien: ["Zeichenstil", "Charakterdesign", "Kampfszenen", "Umsetzung der Vorlage", "Fanservice"] },
  { name: "Anime", arten: ["anime"], kategorien: ["Animation", "Opening", "Ending", "Synchronsprecher"] },
  { name: "Manga", arten: ["manga"], kategorien: ["Optik", "Seitenaufbau", "Lesefluss", "Cover", "Übersetzung"] },
  { name: "Buch", arten: ["buch"], kategorien: ["Schreibstil", "Lesefluss", "Beschreibungen", "Verständlichkeit", "Recherche", "Lerneffekt", "Übersetzung", "Cover", "Illustrationen", "Hörbuch-Stimme", "Länge"] },
  { name: "Spiel", arten: ["spiel"], kategorien: ["Spielspaß", "Steuerung", "Gameplay", "Optik", "Grafik", "Musik", "Sound", "Sprachausgabe", "Leveldesign", "Kampfsystem", "Schwierigkeit", "Rätseldesign", "Spielwelt-Größe", "Umfang", "Nebenaufgaben", "Mehrspielermodus", "Wiederspielwert", "Fortschrittssystem", "Bedienung", "Technik", "Preis-Leistung"] },
];
export const ALLE_KATEGORIEN = [...new Set(KATEGORIE_GRUPPEN.flatMap((g) => g.kategorien))];

const FESTE = ["anime", "serie", "film", "manga", "buch", "spiel", "sonstiges"];
// Passende Gruppen zuerst; der Rest folgt danach (zugeklappt). Selbst angelegte Arten wie "Sonstiges".
export function gruppenFuer(art) {
  const a = FESTE.includes(art) ? art : "sonstiges", passt = (g) => !g.arten || g.arten.includes(a);
  return { oben: KATEGORIE_GRUPPEN.filter(passt), rest: KATEGORIE_GRUPPEN.filter((g) => !passt(g)) };
}
