// Spracheingabe (Text, kein Audio-Speichern) ueber die Browser-Erkennung.
export function diktatMoeglich(win = globalThis) {
  return !!(win.SpeechRecognition || win.webkitSpeechRecognition);
}

export function startDiktat({ onText, onEnde, onFehler }, win = globalThis) {
  const R = win.SpeechRecognition || win.webkitSpeechRecognition;
  if (!R) { onFehler && onFehler("Spracheingabe wird von diesem Browser nicht unterstützt (Chrome oder Edge nutzen)."); return { stopp() {} }; }
  const r = new R();
  r.lang = "de-DE"; r.continuous = true; r.interimResults = false;
  r.onresult = (e) => { for (let i = e.resultIndex; i < e.results.length; i++) if (e.results[i].isFinal) onText && onText(e.results[i][0].transcript.trim()); };
  r.onerror = (e) => { onFehler && onFehler(e.error === "not-allowed" ? "Mikrofon nicht erlaubt. Bitte in der Adresszeile freigeben." : "Spracheingabe gestoppt (" + e.error + ")."); };
  r.onend = () => onEnde && onEnde();
  try { r.start(); } catch (err) { onFehler && onFehler(err.message); }
  return { stopp() { try { r.stop(); } catch { /* schon beendet */ } } };
}

// Haengt Text an die Stelle des Cursors bzw. ans Ende, statt zu ueberschreiben.
export function textEinfuegen(feld, text) {
  if (!text) return;
  const v = feld.value;
  const a = feld.selectionStart ?? v.length, b = feld.selectionEnd ?? v.length;
  const vor = v.slice(0, a), nach = v.slice(b);
  let mitLeer = (vor && !/\s$/.test(vor) ? " " : "") + text + (nach && !/^\s/.test(nach) ? " " : "");
  if (feld.maxLength > 0) mitLeer = mitLeer.slice(0, Math.max(0, feld.maxLength - vor.length - nach.length)); // die Grenze des Felds gilt sonst nur beim Tippen
  feld.value = vor + mitLeer + nach;
  const pos = (vor + mitLeer).length;
  feld.setSelectionRange && feld.setSelectionRange(pos, pos);
  feld.dispatchEvent(new Event("input", { bubbles: true }));
}
