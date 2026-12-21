// Update-Pruefung fuer die Android-App: vergleicht die eingebaute Version mit dem neuesten GitHub-Release.
export const RELEASES_API = "https://api.github.com/repos/ItzVIadi/mymedialog-app/releases/latest";

export function versionZahlen(text) {
  const m = /^v?(\d+)(?:\.(\d+))?(?:\.(\d+))?$/.exec(String(text == null ? "" : text).trim());
  return m ? [Number(m[1]), Number(m[2] || 0), Number(m[3] || 0)] : null;
}

export function istNeuer(neu, aktuell) {
  const a = versionZahlen(neu), b = versionZahlen(aktuell);
  if (!a || !b) return false;
  for (let i = 0; i < 3; i++) if (a[i] !== b[i]) return a[i] > b[i];
  return false;
}

const githubLink = (u) => typeof u === "string" && /^https:\/\/github\.com\//.test(u);

// release = Antwort von GitHub (/releases/latest). Gibt { version, link } zurueck, wenn es etwas Neueres gibt, sonst null.
export function neuereVersion(aktuell, release) {
  if (!release || typeof release.tag_name !== "string" || release.draft || release.prerelease) return null;
  if (!istNeuer(release.tag_name, aktuell)) return null;
  const apk = Array.isArray(release.assets) ? release.assets.find((a) => a && /\.apk$/i.test(a.name || "") && githubLink(a.browser_download_url)) : null;
  const link = apk ? apk.browser_download_url : (githubLink(release.html_url) ? release.html_url : null);
  return link ? { version: release.tag_name.replace(/^v/, ""), link } : null;
}

// Zuletzt gefundenes Update (aus localStorage) wieder anzeigen, solange es neuer als die eingebaute Version und der Link von GitHub ist.
export function gemerktesUpdate(aktuell, gespeichert) {
  if (!gespeichert || !istNeuer(gespeichert.version, aktuell) || !githubLink(gespeichert.link)) return null;
  return { version: gespeichert.version, link: gespeichert.link };
}

// Nachsehen beim App-Start und beim Zurueckkehren; die Minute Abstand haelt das GitHub-Limit ohne Anmeldung (60/h) sicher ein.
export function pruefungFaellig(jetzt, zuletzt) {
  return jetzt < zuletzt || jetzt - zuletzt >= 6e4;
}
