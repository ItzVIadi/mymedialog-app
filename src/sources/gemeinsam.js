const sprachName = (code) => {
  try { return new Intl.DisplayNames(["de"], { type: "language" }).of(code); } catch (_) { return code; }
};
export function sprache(code) {
  if (!code) return [];
  const n = sprachName(String(code).toLowerCase());
  return n ? [n] : [];
}
const ENGLISCH_ZU_CODE = { English: "en", Japanese: "ja", German: "de", Korean: "ko", Chinese: "zh", French: "fr", Spanish: "es", Italian: "it", Russian: "ru", Portuguese: "pt", Turkish: "tr", Hindi: "hi", Thai: "th" };
export function spracheAusEnglisch(name) {
  if (!name) return [];
  return ENGLISCH_ZU_CODE[name] ? sprache(ENGLISCH_ZU_CODE[name]) : [name];
}
export async function holeJson(fetchFn, url, opt) {
  const r = await fetchFn(url, opt);
  if (!r.ok) throw new Error("HTTP " + r.status);
  return r.json();
}
// Browser melden fehlendes Netz als englischen TypeError ("Failed to fetch", Safari "Load failed").
export const netzText = (e) => (/failed to fetch|load failed|networkerror/i.test((e && e.message) || "") ? "keine Verbindung" : (e && e.message) || "Fehler");
export const jahrAus = (datum) => {
  const m = /^(\d{4})/.exec(datum || "");
  return m ? Number(m[1]) : null;
};
