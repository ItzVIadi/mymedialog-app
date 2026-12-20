// QR-Code als Matrix (true = dunkles Feld). Die eigentliche Berechnung macht die mitgelieferte Bibliothek (src/vendor, MIT).
import { qrcode } from "./vendor/qrcode.mjs";

// Fehlerkorrektur "L" (niedrigste): bringt die meisten Daten unter, der Code bleibt so grob wie moeglich und ist leichter zu scannen.
export function qrMatrix(text) {
  const q = qrcode(0, "L");
  q.addData(String(text), "Byte");
  q.make();
  const n = q.getModuleCount();
  return Array.from({ length: n }, (_, y) => Array.from({ length: n }, (_, x) => q.isDark(y, x)));
}
