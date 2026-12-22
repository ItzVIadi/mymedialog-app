// Woher die Daten kommen. TMDB verlangt den Hinweissatz im Wortlaut, TVmaze die Nennung mit Link (CC BY-SA 4.0). Stand der Bedingungen: 22.12.2026.
import { h } from "./dom.js";
const link = (href, text) => h("a", { href, target: "_blank", rel: "noopener noreferrer" }, text);

export function quellenAbschnitt(rawgKey) {
  return h("section", { class: "einst quellen", id: "quellen" }, h("h3", null, "Quellen"),
    h("p", null, "Titel, Bilder und Beschreibungen kommen von diesen Diensten. MyMedialog ist kostenlos und gehört zu keinem davon."),
    h("ul", null,
      h("li", null, link("https://www.themoviedb.org", "TMDB"), " (Filme, Serien): ", h("span", { lang: "en" }, "This application uses TMDB and the TMDB APIs but is not endorsed, certified, or otherwise approved by TMDB."),
        // Logo ist Pflicht, unveraendert und kleiner als das eigene (themoviedb.org/about/logos-attribution, "Alt short")
        h("a", { class: "tmdb-logo", href: "https://www.themoviedb.org", target: "_blank", rel: "noopener noreferrer" }, h("img", { src: "icons/tmdb-logo.svg", alt: "TMDB", width: 92, height: 12 }))),
      h("li", null, link("https://www.tvmaze.com", "TVmaze"), " (Serien, Folgen), Lizenz ", link("https://creativecommons.org/licenses/by-sa/4.0/deed.de", "CC BY-SA 4.0")),
      h("li", null, link("https://anilist.co", "AniList"), " (Anime, Manga)"),
      h("li", null, link("https://openlibrary.org", "Open Library"), " und ", link("https://www.dnb.de", "Deutsche Nationalbibliothek"), " (Bücher)"),
      h("li", null, rawgKey ? [link("https://rawg.io", "RAWG"), ", "] : null, link("https://www.wikidata.org", "Wikidata"), " und ", link("https://de.wikipedia.org", "Wikipedia"), " (Spiele, Rechtschreibhilfe), Texte unter ", link("https://creativecommons.org/licenses/by-sa/4.0/deed.de", "CC BY-SA 4.0"))),
    h("p", { class: "hinweis" }, "Bilder und Poster gehören ihren jeweiligen Rechteinhabern."));
}
export const quellenZeile = () => h("p", { class: "hinweis" }, "Daten von TMDB, TVmaze, AniList, Open Library, der Deutschen Nationalbibliothek und Wikidata. ", h("a", { href: "#/einstellungen?zu=quellen" }, "Mehr dazu"));
