// Reine Logik der automatischen Sicherung (Ordner auf dem Geraet und Verlauf in der App).

// Hoechstens zwei Dateien (Nutzerwunsch): der neueste Stand und einer, der etwa eine Woche alt ist. Beide werden immer ersetzt.
// Der Profilname steht im Dateinamen (Nutzerwunsch 2026-12-26): MyMedialog-Vladi.json und MyMedialog-Vladi-vorher.json. ALT_BASIS: so hiessen sie bis 0.16.0, und so heissen sie ohne brauchbaren Namen.
export const ALT_BASIS = "MyMedialog-Sicherung", DATEI_ENDE = ".json", VORHER_ENDE = "-vorher.json";
export function basisName(name) {
  const teil = [...String(name || "").normalize("NFC").replace(/[^\p{L}\p{M}\p{N}]+/gu, "-").replace(/^-+/, "")].slice(0, 40).join("").replace(/-+$/, "");
  return teil ? "MyMedialog-" + teil : ALT_BASIS;
}
// Hat die App dieser Datei den Namen gegeben (auch mit "(1)" von Android)? Selbst benannte Dateien werden nie umbenannt.
export const heisstNach = (datei, basis) => datei.startsWith(basis) && /^( ?\(\d+\))?\.json$/.test(datei.slice(basis.length));
export const istTagesdatei = (name) => /^mymedialog-auto-[1-7]\.json$/.test(name); // so hiessen sie bis 0.15.10
export const VORHER_TAGE = 7;
// Ist die aeltere Datei wieder dran? `zuletzt` = ISO-Zeit, wann sie geschrieben wurde
export const vorherFaellig = (zuletzt, jetzt = Date.now()) => !(jetzt - Date.parse(zuletzt || "") < VORHER_TAGE * 864e5);

export const lohntSich = (zustand) => Object.keys((zustand && zustand.titel) || {}).length > 0;

export function buendler(schreibe, ms) {
  let uhr = null;
  const los = () => { uhr = null; return schreibe(); };
  return {
    plane() { clearTimeout(uhr); uhr = setTimeout(los, ms); },
    sofort() { if (uhr === null) return Promise.resolve(); clearTimeout(uhr); return Promise.resolve(los()); },
  };
}
