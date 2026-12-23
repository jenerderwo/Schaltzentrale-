// Hält den letzten bekannten Stand und die Warteschlange der Änderungen, spricht mit dem Dienst.
// Alles Äußere wird hineingereicht, damit es ohne Browser testbar ist (tests/abgleich.test.js).
import { anwenden } from './befehle.js';

// Diese Felder übernimmt die App unverändert aus der Antwort, sofern sie da sind.
// Das Radio nutzt denselben Abgleich mit eigenen Feldern und Befehlen (radio.js).
const FELDER = ['fassung', 'aufgaben', 'routinen', 'termine', 'tage', 'standards', 'hinweise', 'hinweiseWeg', 'orte', 'startorte', 'kacheln', 'heuteSeite'];

/**
 * sende(befehle) → Antwort des Google-Skripts oder Error mit .art
 * speichere(stand), stand (Startwert), geaendert(), melde(text)
 * wirkung(stand, befehle) → Stand danach; kern: das Feld, das in jeder vollständigen Antwort steht
 */
export function erstelleAbgleich({ stand, speichere, sende, geaendert, melde, jetzt = Date.now, wirkung = anwenden, felder = FELDER, kern = 'aufgaben' }) {
  const s = { termineFehler: false, zeit: 0, dauer: 0, befehle: [], ...stand };
  if (!Array.isArray(s.befehle)) s.befehle = [];
  let laeuft = null, fehler = '';
  const fertig = () => { speichere(s); geaendert(); };

  async function lauf() {
    const senden = s.befehle.filter(b => b.ab <= jetzt());
    const beginn = jetzt();
    let r;
    try { r = await sende(senden.map(({ ab, ...b }) => b)); } catch (e) { r = { fehler: e.art || 'netz' }; }
    fehler = r.fehler || '';
    for (const b of senden) {
      const e = (r.ergebnisse || {})[b.uuid];
      if (e !== 'ok' && e !== 'abgelehnt') continue; // bleibt in der Warteschlange
      s.befehle = s.befehle.filter(x => x.uuid !== b.uuid);
      if (e === 'ok') Object.assign(s, wirkung(s, [b]));
      else melde(b.art === 'neu' ? `„${b.inhalt}“ wurde nicht angelegt. Bitte anders schreiben.` : 'Die Änderung wurde nicht angenommen und ist zurückgenommen.');
    }
    for (const f of felder) if (r[f]) s[f] = r[f];
    if (r.termine || r.kalenderFehler) s.termineFehler = !r.termine;
    if (r[kern]) { s.zeit = jetzt(); s.dauer = s.zeit - beginn; }
    fertig();
  }

  return {
    stand: s,
    fehler: () => fehler,
    laeuft: () => !!laeuft,
    /** Stand samt noch nicht bestätigter Änderungen */
    sicht: () => wirkung(s, s.befehle),
    /** Änderung vormerken. Gesendet wird sie erst nach der Frist, bis dahin lässt sie sich zurücknehmen. */
    befehl(b, frist) { s.befehle = [...s.befehle, { ...b, ab: jetzt() + frist }]; fertig(); },
    zurueck(uuid) { s.befehle = s.befehle.filter(b => b.uuid !== uuid); fertig(); },
    fristenBeenden() { s.befehle = s.befehle.map(b => ({ ...b, ab: 0 })); speichere(s); },
    /** Immer nur ein Abgleich gleichzeitig; ein Aufruf währenddessen hängt genau einen weiteren an. */
    async abgleichen() {
      if (laeuft) { laeuft.nochmal = true; return laeuft.p; }
      const l = laeuft = { nochmal: false };
      l.p = (async () => { do { l.nochmal = false; await lauf(); } while (l.nochmal); })();
      try { await l.p; } finally { laeuft = null; geaendert(); }
    }
  };
}
