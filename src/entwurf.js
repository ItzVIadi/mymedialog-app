// Entwuerfe: halb ausgefuellte Formulare, damit beim Schliessen nichts verloren geht. Liegen getrennt von der Bibliothek.
const SCHLUESSEL = "entwuerfe";
const MAX_ALTER = 30 * 86400000;
const ketten = new WeakMap();

async function lies(adapter) {
  try { const o = await adapter.get(SCHLUESSEL); return o && typeof o === "object" && !Array.isArray(o) ? o : {}; } catch (_) { return {}; }
}
// Lesen-Aendern-Schreiben immer nacheinander, sonst ueberschreiben sich schnelle Eingaben gegenseitig.
function seriell(adapter, fn) {
  const davor = ketten.get(adapter) || Promise.resolve();
  const p = davor.catch(() => {}).then(fn);
  ketten.set(adapter, p);
  return p;
}

export function speichereEntwurf(adapter, key, wert, zeit = Date.now()) {
  return seriell(adapter, async () => { const o = await lies(adapter); o[key] = { wert, zeit }; await adapter.set(SCHLUESSEL, o); });
}
export function loescheEntwurf(adapter, key) {
  return seriell(adapter, async () => { const o = await lies(adapter); if (key in o) { delete o[key]; await adapter.set(SCHLUESSEL, o); } });
}
export async function holeEntwurf(adapter, key) {
  await (ketten.get(adapter) || Promise.resolve()).catch(() => {});
  const e = (await lies(adapter))[key];
  if (!e || typeof e.zeit !== "number" || Date.now() - e.zeit > MAX_ALTER) return null;
  return e;
}

export async function findeEntwurf(adapter, anfang) {
  await (ketten.get(adapter) || Promise.resolve()).catch(() => {});
  const o = await lies(adapter);
  for (const [key, e] of Object.entries(o)) {
    if (key.startsWith(anfang) && e && typeof e.zeit === "number" && Date.now() - e.zeit <= MAX_ALTER) return { key, wert: e.wert, zeit: e.zeit };
  }
  return null;
}
