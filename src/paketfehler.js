// Macht aus einem technischen Paketfehler einen Satz, den man versteht. Andere Meldungen bleiben unveraendert.
export function paketFehlerText(e) {
  const m = String((e && e.message) || e || "");
  if (/Paket ist beschädigt|Paket ist besch/.test(m)) return "Dieser Link oder diese Datei ist unvollständig oder kaputt, MyMedialog kann sie nicht lesen. Bitte lass sie dir noch einmal schicken.";
  return m;
}
