// Loeschen mit Ruecknahme: jede Funktion loescht und liefert zurueck(zustand), das genau das Geloeschte wiederherstellt.
import { ausOrdner, loeseOrdner } from "./gruppen.js";

export function loescheTitel(zustand, id) {
  const t = structuredClone(zustand.titel[id]);
  const gid = t.gruppe;
  const g = gid && (zustand.gruppen || {})[gid] ? structuredClone(zustand.gruppen[gid]) : null;
  ausOrdner(zustand, id);
  delete zustand.titel[id];
  return (z) => {
    if (Object.hasOwn(z.titel, id)) return;
    z.titel[id] = t;
    if (!g) return;
    z.gruppen = z.gruppen || {};
    const jetzt = z.gruppen[gid];
    if (!jetzt) { z.gruppen[gid] = g; return; }
    const stelle = g.teile.findIndex((x) => x.quelle + ":" + x.quelleId === id);
    if (stelle >= 0 && !jetzt.teile.some((x) => x.quelle + ":" + x.quelleId === id)) jetzt.teile.splice(stelle, 0, g.teile[stelle]);
  };
}

export function loescheSichtung(zustand, titelId, sichtungId) {
  const liste = zustand.titel[titelId].sichtungen;
  const stelle = liste.findIndex((s) => s.id === sichtungId);
  const s = liste[stelle];
  zustand.titel[titelId].sichtungen = liste.filter((x) => x !== s);
  return (z) => {
    const t = z.titel[titelId];
    if (t && !t.sichtungen.some((x) => x.id === sichtungId)) t.sichtungen.splice(stelle, 0, s);
  };
}

export function loeseOrdnerMitZurueck(zustand, gid) {
  const g = structuredClone(zustand.gruppen[gid]);
  const drin = Object.values(zustand.titel).filter((t) => t.gruppe === gid).map((t) => t.id);
  loeseOrdner(zustand, gid);
  return (z) => {
    z.gruppen = z.gruppen || {};
    if (!z.gruppen[gid]) z.gruppen[gid] = g;
    for (const id of drin) if (z.titel[id] && !z.titel[id].gruppe) z.titel[id].gruppe = gid;
  };
}
