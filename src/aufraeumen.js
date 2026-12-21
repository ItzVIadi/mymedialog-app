// Alte Installationsdateien: Der Browser legt bei jedem Update eine weitere "MyMedialog (n).apk" in "Downloads" ab.
// Nur solche Namen duerfen geloescht werden (dieselbe Regel steht in AufraeumenPlugin.java).
const ALT = /^(mymedialog|watchlog)([ _-]*\(\d{1,3}\)|[ _-]\d{1,3})?\.apk$/i;
export const istAlteDatei = (name) => typeof name === "string" && ALT.test(name);
export const teileAuswahl = (dateien) => ({
  loeschen: dateien.filter((d) => istAlteDatei(d.name)),
  behalten: dateien.filter((d) => !istAlteDatei(d.name)),
});
