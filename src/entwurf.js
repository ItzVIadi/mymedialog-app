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
  const p = davor.catch(() => {}).then(() => (adapter.sperre ? adapter.sperre(fn) : fn())); // sperre: auch zwischen zwei Fenstern
  ketten.set(adapter, p);
  return p;
}

// Beim Neuladen oder Schliessen wartet der Browser nicht auf die Datenbank. Der letzte Stand wird deshalb zusaetzlich sofort
// in localStorage notiert und beim naechsten Start uebernommen; sobald die Datenbank ihn hat, verschwindet die Notiz.
const NOTIZ = "mymedialog.entwurf-notiz";
const ablage = () => { try { return globalThis.localStorage || null; } catch (_) { return null; } };
export function notiereEntwurf(key, wert, zeit = Date.now(), ort = ablage()) { try { ort.setItem(NOTIZ, JSON.stringify({ key, wert, zeit })); } catch (_) { /* voll (grosses Bild) oder gesperrt */ } }
function liesNotiz(ort) { try { const n = JSON.parse(ort.getItem(NOTIZ)); return n && typeof n.key === "string" && typeof n.zeit === "number" && n.wert && typeof n.wert === "object" ? n : null; } catch (_) { return null; } }
export function vergissNotiz(key, bis = Infinity, ort = ablage()) { const n = liesNotiz(ort); if (n && n.key === key && n.zeit <= bis) { try { ort.removeItem(NOTIZ); } catch (_) {} } }
export async function uebernehmeNotiz(adapter, ort = ablage()) {
  const n = liesNotiz(ort);
  if (!n) return;
  const da = (await lies(adapter))[n.key];
  if (!da || !(da.zeit >= n.zeit)) await speichereEntwurf(adapter, n.key, n.wert, n.zeit);
  vergissNotiz(n.key, n.zeit, ort);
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
