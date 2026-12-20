// Erinnerung an die Sicherungsdatei: Die Bibliothek liegt nur auf dem Geraet. Fragt nach, wenn viel Neues dazugekommen ist.
// letzte = { zeit: ISO, titel, sichtungen } (Stand bei der letzten Sicherung) oder null; spaeterBis = ISO-Zeit oder null.
export function zaehleStand(zustand) {
  const liste = Object.values((zustand && zustand.titel) || {});
  return { titel: liste.length, sichtungen: liste.reduce((n, t) => n + ((t.sichtungen || []).length), 0) };
}

const AB_TITELN_NIE_GESICHERT = 5;
const AB_AENDERUNGEN = 10;
const AB_TAGEN = 7;

export function sicherungFaellig(zustand, letzte, spaeterBis = null, jetzt = Date.now()) {
  const stand = zaehleStand(zustand);
  if (!stand.titel) return { faellig: false, aenderungen: 0 };
  if (spaeterBis && Date.parse(spaeterBis) > jetzt) return { faellig: false, aenderungen: 0 };
  if (!letzte) return { faellig: stand.titel >= AB_TITELN_NIE_GESICHERT, aenderungen: stand.titel, nieGesichert: true };
  const aenderungen = Math.abs(stand.titel - letzte.titel) + Math.abs(stand.sichtungen - letzte.sichtungen);
  const t = Date.parse(letzte.zeit);
  const tage = Number.isFinite(t) ? (jetzt - t) / 864e5 : Infinity;
  return { faellig: aenderungen >= AB_AENDERUNGEN || (aenderungen > 0 && tage >= AB_TAGEN), aenderungen, tage };
}
