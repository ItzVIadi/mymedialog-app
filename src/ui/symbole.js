// Einheitliche Linien-Symbole (eigene Zeichnungen, 24 x 24, Farbe = Schriftfarbe). Als SVG statt Emoji, weil Emojis je Geraet anders aussehen.
const FORMEN = {
  bibliothek: "M4 4h4v16H4zM8 6h4v14H8zM13 6.5l3.8-1 3.7 13.6-3.9 1z",
  neu: "M12 5v14M5 12h14",
  haken: "M5 12.500l4.500 4.500L19 7.500",
  statistik: "M4 20h16M7 16v-5M12 16V5M17 16v-8",
  zurueck: "M8.5 4.5L4 9l4.5 4.5M4 9h10a5.5 5.5 0 0 1 0 11H9",
  neuladen: "M19 12a7 7 0 1 1-2.1-5M19 3.500V7.500H15",
  teilen: "M8.6 10.7l6.8-3.9M8.6 13.3l6.8 3.9M3.5 12a2.7 2.7 0 1 0 5.4 0 2.7 2.7 0 1 0-5.4 0M15 5.5a2.7 2.7 0 1 0 5.4 0 2.7 2.7 0 1 0-5.4 0M15 18.5a2.7 2.7 0 1 0 5.4 0 2.7 2.7 0 1 0-5.4 0",
  profile: "M5.5 8a3.5 3.5 0 1 0 7 0 3.5 3.5 0 1 0-7 0M2.5 20c0-3.6 2.9-6 6.5-6s6.5 2.4 6.5 6M15.5 4.8a3.5 3.5 0 0 1 0 6.4M18 14.6c2.2.8 3.5 2.8 3.5 5.4",
  sicherung: "M12 3v11M8 10.5l4 4 4-4M4 15v5h16v-5",
  einstellungen: "M9 12a3 3 0 1 0 6 0 3 3 0 1 0-6 0M12 2.8v3M12 18.2v3M2.8 12h3M18.2 12h3M5.5 5.5l2.1 2.1M16.4 16.4l2.1 2.1M18.5 5.5l-2.1 2.1M7.6 16.4l-2.1 2.1",
  hilfe: "M3.5 12a8.5 8.5 0 1 0 17 0 8.5 8.5 0 1 0-17 0M9.500 9.700a2.500 2.500 0 1 1 3.800 2.200c-.9.5-1.300 1-1.300 1.900M12 16.700v.1",
  menue: "M4 7h16M4 12h16M4 17h16",
  status: "M3.5 7.5l2.500 2.500 4-4.500M13 8h7.500M3.500 16.500l2.500 2.500 4-4.500M13 17h7.500",
  genres: "M3.500 4h8l9 9-7.500 7.500-9.500-9zM7 8a.6.6 0 1 0 1.200 0A.6.6 0 1 0 7 8",
  kamera: "M3.5 7.5H7l1.500-2.500h7L17 7.500h3.500v11.500h-17zM8.500 13a3.500 3.500 0 1 0 7 0 3.500 3.500 0 1 0-7 0",
  mikro: "M9 6a3 3 0 0 1 6 0v5a3 3 0 0 1-6 0zM5.500 11a6.500 6.500 0 0 0 13 0M12 17.500V21M8.500 21h7",
  weg: "M4 7h16M9.5 7V4h5v3M6 7l1 13.5h10L18 7M10 11v6M14 11v6",
  ordner: "M3 6.5h6.5l2 2.5H21v10.5H3z",
  herz: "M12 20S3.5 14.8 3.5 8.9A4.6 4.6 0 0 1 12 6.6a4.6 4.6 0 0 1 8.5 2.3C20.5 14.8 12 20 12 20z",
  anime: "M12 3l2.3 6.2L20.5 12l-6.2 2.8L12 21l-2.3-6.2L3.5 12l6.2-2.8z",
  serie: "M3.5 7.5h17v11.5h-17zM8 3.5l4 4 4-4M8 22h8",
  film: "M3.5 5h17v14h-17zM7.5 5v14M16.5 5v14M3.5 9.7h4M3.5 14.3h4M16.5 9.7h4M16.5 14.3h4",
  manga: "M4 4h16v16H4zM12 4v16M4 11h8M12 14h8",
  buch: "M12 6.5C10 5 7 4.5 3.5 4.7v13.6C7 18.100 10 18.600 12 20c2-1.400 5-1.900 8.500-1.700V4.700C17 4.500 14 5 12 6.500zM12 6.500V20",
  spiel: "M7.500 7h9a5 5 0 0 1 5 5.500c-.2 3-1.200 5.500-3 5.500-1.700 0-2.300-2.500-4-2.500h-5C7.800 15.500 7.200 18 5.500 18c-1.800 0-2.800-2.500-3-5.500a5 5 0 0 1 5-5.500zM8 9.800v3.400M6.300 11.500h3.400M15.500 10.500h.1M17.500 12.500h.1",
  sonstiges: "M4 8l8-4.500L20 8v8.500L12 21l-8-4.500zM4 8l8 4.500L20 8M12 12.500V21",
};

export function symbol(name, klasse = "") {
  const NS = "http://www.w3.org/2000/svg", svg = document.createElementNS(NS, "svg"), p = document.createElementNS(NS, "path");
  svg.setAttribute("viewBox", "0 0 24 24"); svg.setAttribute("aria-hidden", "true"); svg.setAttribute("class", "sym" + (klasse ? " " + klasse : ""));
  p.setAttribute("d", FORMEN[name] || FORMEN.sonstiges);
  svg.append(p);
  return svg;
}
