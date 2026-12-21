// Zwei offene Fenster: Aenderungen beider zusammenfuehren. Verglichen wird mit dem letzten gemeinsamen Stand ("Basis"):
// Was hier unveraendert ist, wird vom anderen Fenster uebernommen (auch Geloeschtes); was nur hier geaendert ist, bleibt.
// Haben beide dasselbe geaendert, gilt der eigene Wert; geloescht hier und geaendert dort: die Aenderung bleibt.
const text = (x) => (x === undefined ? undefined : JSON.stringify(x));
const nachId = (liste) => new Map((liste || []).map((x) => [x.id, x]));
const texte = (paare) => new Map([...paare].map(([k, v]) => [k, text(v)]));
// Titel ohne Bewertungen; das Bild getrennt, damit grosse Bilder nicht jedes Mal kopiert werden
const rumpf = (t) => text({ ...t, sichtungen: undefined, bild: undefined });
const titelBasis = (t) => ({ rumpf: rumpf(t), bild: t.bild, s: texte(nachId(t.sichtungen)) });
const kopf = (z) => ({ name: z.name, profilId: z.profilId });

export function basisVon(z) {
  return {
    titel: new Map(Object.entries(z.titel).map(([id, t]) => [id, titelBasis(t)])),
    kategorien: texte(nachId(z.kategorien)), arten: texte(nachId(z.arten)), kopf: texte(Object.entries(kopf(z))),
    gruppen: texte(Object.entries(z.gruppen || {})), fremde: texte(Object.entries(z.fremde || {})), einstellungen: texte(Object.entries(z.einstellungen || {})),
  };
}

// Entscheidet je Schluessel; setze(k, wert) mit undefined = loeschen.
function mische(hier, basis, dort, setze) {
  for (const k of new Set([...hier.keys(), ...dort.keys()])) {
    const h = text(hier.get(k)), d = text(dort.get(k)), b = basis.get(k);
    if (h === d) continue;
    if (h === b || (h === undefined && d !== b)) setze(k, dort.get(k));
  }
}
const inObjekt = (o) => (k, v) => { if (v === undefined) delete o[k]; else Object.defineProperty(o, k, { value: v, enumerable: true, writable: true, configurable: true }); };
function mischeListe(liste, basis, dort) {
  const m = nachId(liste);
  mische(new Map(m), basis, nachId(dort), (k, v) => { if (v === undefined) m.delete(k); else m.set(k, v); });
  return [...m.values()];
}
// Inhalt ersetzen, Objekt behalten: offene Ansichten und Formulare zeigen auf dasselbe Objekt.
function ersetze(ziel, quelle) { for (const k of Object.keys(ziel)) delete ziel[k]; Object.assign(ziel, quelle); }

function mischeTitel(t, b, d) {
  const sichtungen = t.sichtungen, bild = t.bild === b.bild ? d.bild : t.bild;
  if (rumpf(t) === b.rumpf) ersetze(t, d);
  t.bild = bild;
  const m = nachId(sichtungen);
  mische(new Map(m), b.s, nachId(d.sichtungen), (k, v) => { if (v === undefined) m.delete(k); else if (m.has(k)) ersetze(m.get(k), v); else m.set(k, v); });
  t.sichtungen = [...m.values()];
}
const LEER = { rumpf: undefined, bild: undefined, s: new Map() };
const titelGleich = (t, b) => { const x = titelBasis(t); return x.rumpf === b.rumpf && x.bild === b.bild && x.s.size === b.s.size && [...x.s].every(([k, v]) => b.s.get(k) === v); };

// Aendert z (eigener Stand) und uebernimmt Neues aus dort (Stand des anderen Fensters).
export function fuehreZusammen(z, basis, dort) {
  for (const id of new Set([...Object.keys(z.titel), ...Object.keys(dort.titel)])) {
    const h = Object.hasOwn(z.titel, id) ? z.titel[id] : null, d = Object.hasOwn(dort.titel, id) ? dort.titel[id] : null, b = basis.titel.get(id);
    if (h && d) mischeTitel(h, b || LEER, d);
    else if (h) { if (b && titelGleich(h, b)) delete z.titel[id]; }
    else if (!b || !titelGleich(d, b)) inObjekt(z.titel)(id, d);
  }
  z.kategorien = mischeListe(z.kategorien, basis.kategorien, dort.kategorien);
  z.arten = mischeListe(z.arten, basis.arten, dort.arten);
  for (const f of ["gruppen", "fremde", "einstellungen"]) {
    if (!z[f] && !dort[f]) continue;
    z[f] = z[f] || {};
    const eigene = f === "gruppen" ? { ...z.gruppen } : null;
    mische(new Map(Object.entries(z[f])), basis[f], new Map(Object.entries(dort[f] || {})), inObjekt(z[f]));
    // Ordner in beiden Fenstern geaendert: Teile, die nur dort dazugekommen sind, ergaenzen
    if (eigene) for (const [id, g] of Object.entries(z.gruppen)) {
      const d = (dort.gruppen || {})[id], b = basis.gruppen.get(id);
      if (!d || eigene[id] !== g || text(d) === b || text(d) === text(g)) continue;
      const kennung = (x) => x.quelle + ":" + x.quelleId, bekannt = new Set((b ? JSON.parse(b).teile : []).concat(g.teile).map(kennung));
      g.teile.push(...d.teile.filter((x) => !bekannt.has(kennung(x))));
    }
  }
  mische(new Map(Object.entries(kopf(z))), basis.kopf, new Map(Object.entries(kopf(dort))), (k, v) => { z[k] = v ?? null; });
}
