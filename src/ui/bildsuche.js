// Titel ohne Bild bekommen ihres von selbst nachgeladen (Nutzerwunsch 2026-12-26), z. B. nach dem Uebernehmen aus einem anderen Profil.
import { holeTitelbilder, bildMoeglich } from "../sources/titelbilder.js";
import { titelBild } from "./titelbild.js";

const ABLAGE = "bildsuche", ERNEUT = 14 * 864e5, PORTION = 40; // Ablage: {Kennung: Zeit der letzten Suche ohne Fund | "nie" = Bild selbst entfernt}
let laeuft = false, nochmal = false, uhr = null, merker = null;
const lade = async (ctx) => (merker = merker || (await ctx.adapter.get(ABLAGE).catch(() => null)) || {});

// Setzt das gefundene Bild an allen Stellen der offenen Seite ein, ohne sie neu zu zeichnen (eine Eingabe bleibt also stehen).
function setzeEin(t) { for (const el of document.querySelectorAll(".ohnebild[data-titel]")) if (el.dataset.titel === t.id) el.replaceWith(titelBild(t)); }

async function suche(ctx) {
  if (laeuft) { nochmal = true; return; }
  if (navigator.onLine === false) return;
  laeuft = true;
  try {
    const m = await lade(ctx), z = () => ctx.bib.zustand.titel, schluessel = { tmdbKey: ctx.tmdbKey, rawgKey: ctx.rawgKey };
    const offen = Object.values(z()).filter((t) => !t.bild && bildMoeglich(t, schluessel) && m[t.id] !== "nie" && !(Date.now() - m[t.id] < ERNEUT));
    for (let i = 0; i < offen.length; i += PORTION) {
      const teil = offen.slice(i, i + PORTION), gefunden = await holeTitelbilder(teil, schluessel), neu = [];
      for (const [id, bild] of gefunden) {
        const t = Object.hasOwn(z(), id) ? z()[id] : null; // inzwischen geloescht?
        if (!bild) m[id] = Date.now(); else if (t && !t.bild && m[id] !== "nie") neu.push([t, bild]);
      }
      if (neu.length) {
        ctx.verlauf.halteFest(); // was der Nutzer gerade getan hat, bleibt ein eigener Schritt
        for (const [t, bild] of neu) t.bild = bild;
        ctx.verlauf.halteFest(true); // das Nachladen selbst ist keiner
        await ctx.speichern(); for (const [t] of neu) setzeEin(t);
      }
      if (!gefunden.size) break; // kein Netz
    }
    for (const id of Object.keys(m)) if (!Object.hasOwn(z(), id)) delete m[id];
    await ctx.adapter.set(ABLAGE, m);
  } catch (_) { /* beim naechsten Speichern oder Start noch einmal */ } finally { laeuft = false; }
  if (nochmal) { nochmal = false; planeBildsuche(ctx); }
}
export function planeBildsuche(ctx) { clearTimeout(uhr); uhr = setTimeout(() => suche(ctx), 400); }
// Selbst entfernt: nicht wieder von allein holen. Selbst gewaehlt: Merker vergessen.
export async function merkeEigeneWahl(ctx, id, bild) { const m = await lade(ctx); if (bild) delete m[id]; else m[id] = "nie"; await ctx.adapter.set(ABLAGE, m).catch(() => {}); }
