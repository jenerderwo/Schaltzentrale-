// Einzige Stelle, an der die App mit dem Google-Skript spricht und auf dem Gerät speichert.
const VERBINDUNG = 'zentrale-verbindung', STAND = 'zentrale-stand';
const lies = k => { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } };
const schreib = (k, v) => localStorage.setItem(k, JSON.stringify(v));

export const gueltigeAdresse = a => /^https:\/\/script\.google\.com\/macros\/s\/[\w-]+\/exec$/.test(a);
export const verbindung = () => lies(VERBINDUNG);
export const verbindungSpeichern = v => schreib(VERBINDUNG, v);
export const standLesen = () => lies(STAND) || {};
export const standSpeichern = s => { try { schreib(STAND, s); } catch (e) { console.error(e); } };

/** Schickt Befehle und holt den frischen Stand. Fehler tragen .art: 'unverbunden' | 'netz' | 'skript'. */
export async function sende(befehle, v = verbindung()) {
  const fehler = art => Object.assign(new Error(art), { art });
  if (!v) throw fehler('unverbunden');
  let r;
  try {
    // Text statt JSON-Typ: so fragt der Browser nicht vorab nach Erlaubnis, was Google-Skripte nicht beantworten.
    r = await fetch(v.adresse, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ schluessel: v.schluessel, befehle }), credentials: 'omit', signal: AbortSignal.timeout(40000) });
  } catch { throw fehler(navigator.onLine ? 'skript' : 'netz'); }
  try { return await r.json(); } catch { throw fehler('skript'); }
}

/** Verbindungsdaten als Link-Anhang (hinter #, geht nie an einen Server) und zurück. */
export const alsAnhang = v => '#verbinden=' + encodeURIComponent(v.adresse.split('/')[5] + '.' + v.schluessel);
export function ausAnhang(hash) {
  const m = /^#verbinden=([\w-]+)\.(\w+)$/.exec(decodeURIComponent(hash));
  return m && { adresse: `https://script.google.com/macros/s/${m[1]}/exec`, schluessel: m[2] };
}
