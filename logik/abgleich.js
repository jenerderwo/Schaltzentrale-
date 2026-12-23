// Hält den letzten bekannten Stand und die Warteschlange der Änderungen, spricht mit dem Dienst.
// Alles Äußere wird hineingereicht, damit es ohne Browser testbar ist (tests/abgleich.test.js).
import { anwenden } from './aufgaben.js';

/**
 * sende(befehle) → Antwort des Google-Skripts oder Error mit .art
 * speichere(stand), stand (Startwert), geaendert(), melde(text)
 */
export function erstelleAbgleich({ stand, speichere, sende, geaendert, melde, jetzt = Date.now }) {
  const s = { aufgaben: null, termine: null, termineFehler: false, kacheln: null, heuteSeite: '', zeit: 0, dauer: 0, befehle: [], ...stand };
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
      if (e === 'ok') s.aufgaben = anwenden(s.aufgaben || [], [b]);
      else melde(b.art === 'neu' ? `„${b.inhalt}“ wurde nicht angelegt. Bitte anders schreiben.` : 'Todoist hat die Änderung nicht angenommen. Sie ist zurückgenommen.');
    }
    if (r.kacheln) { s.kacheln = r.kacheln; s.heuteSeite = r.heuteSeite; }
    if (r.termine) s.termine = r.termine;
    if (r.termine || r.kalenderFehler) s.termineFehler = !r.termine;
    if (r.aufgaben) { s.aufgaben = r.aufgaben; s.zeit = jetzt(); s.dauer = s.zeit - beginn; }
    fertig();
  }

  return {
    stand: s,
    fehler: () => fehler,
    laeuft: () => !!laeuft,
    aufgaben: () => s.aufgaben || s.befehle.length ? anwenden(s.aufgaben || [], s.befehle) : null,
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
