// Einzige Stelle, an der die App mit dem Google-Skript spricht und auf dem Gerät speichert.
const VERBINDUNG = 'zentrale-verbindung', STAND = 'zentrale-stand', RADIO = 'zentrale-radio', RADIO_LAUF = 'zentrale-radio-lauf', RADIO_AN = 'zentrale-radio-an';
export const lies = k => { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } };
export const schreib = (k, v) => localStorage.setItem(k, JSON.stringify(v));

export const gueltigeAdresse = a => /^https:\/\/script\.google\.com\/macros\/s\/[\w-]+\/exec$/.test(a);
export const verbindung = () => lies(VERBINDUNG);
export const verbindungSpeichern = v => schreib(VERBINDUNG, v);
export const standLesen = () => lies(STAND) || {};
/** Meldet, ob es geklappt hat. Ist der Speicher voll, weichen zuerst die Zwischenspeicher der Experimente. */
export function standSpeichern(s) {
  try { schreib(STAND, s); return true; } catch { /* voll */ }
  for (const k of Object.keys(localStorage)) if (/^labor:[^:]+:_/.test(k)) localStorage.removeItem(k);
  try { schreib(STAND, s); return true; } catch (e) { console.error(e); return false; }
}
// Radio: Hörkatalog-Stand, was gerade läuft, und Davids Schalter. Alles nur auf diesem Gerät.
export const radioStand = () => lies(RADIO) || {};
export const radioSpeichern = s => { try { schreib(RADIO, s); } catch (e) { console.error(e); } };
export const radioLauf = () => lies(RADIO_LAUF);
export const radioLaufSpeichern = l => schreib(RADIO_LAUF, l);
export const radioAn = () => lies(RADIO_AN) === true;
export const radioSchalten = an => schreib(RADIO_AN, an);

/** Schickt Befehle und holt den frischen Stand. Fehler tragen .art: 'unverbunden' | 'netz' | 'skript'. radio: 'lesen' | 'schreiben' spricht nur den Hörkatalog an. */
export async function sende(befehle, v = verbindung(), radio) {
  const fehler = art => Object.assign(new Error(art), { art });
  if (!v) throw fehler('unverbunden');
  let r;
  try {
    // Text statt JSON-Typ: so fragt der Browser nicht vorab nach Erlaubnis, was Google-Skripte nicht beantworten.
    r = await fetch(v.adresse, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ schluessel: v.schluessel, befehle, radio }), credentials: 'omit', signal: AbortSignal.timeout(40000) });
  } catch { throw fehler(navigator.onLine ? 'skript' : 'netz'); }
  try { return await r.json(); } catch { throw fehler('skript'); }
}

/** Fragt den eigenen Teil eines Experiments im Google-Skript (Funktion labor_<id>). */
export async function laborFrage(id, anfrage, v = verbindung()) {
  if (!v) throw new Error('Die App ist noch nicht mit dem Google-Skript verbunden.');
  const r = await fetch(v.adresse, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ schluessel: v.schluessel, labor: id, anfrage }), credentials: 'omit', signal: AbortSignal.timeout(60000) })
    .then(r => r.json()).catch(() => { throw new Error(navigator.onLine ? 'Das Google-Skript antwortet gerade nicht.' : 'Kein Netz.'); });
  if (r.fehler === 'labor') throw new Error(r.text);
  if (!('labor' in r)) throw new Error('Das Google-Skript kennt dieses Experiment noch nicht.');
  return r.labor;
}

/** Verbindungsdaten als Link-Anhang (hinter #, geht nie an einen Server) und zurück. */
export const alsAnhang = v => '#verbinden=' + encodeURIComponent(v.adresse.split('/')[5] + '.' + v.schluessel);
export function ausAnhang(hash) {
  let text = '';
  try { text = decodeURIComponent(hash); } catch { return null; } // beschädigter Link
  const m = /^#verbinden=([\w-]+)\.(\w+)$/.exec(text);
  return m && { adresse: `https://script.google.com/macros/s/${m[1]}/exec`, schluessel: m[2] };
}
