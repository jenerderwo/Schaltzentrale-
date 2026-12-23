// Gleicht den Speicher der Experimente zwischen Davids Geräten ab. Je Eintrag gewinnt der jüngere Stand.
// Das Gegenstück ist laborSpeicherAbgleich in skript/Code.gs.
import { zeiten, zeitenSchreiben } from './werkzeug.js';

const WARTEN = 8000, GESENDET = 'labor-gesendet', GROESSTES = 60000;

export function erstelleGeraeteabgleich({ frage, geaendert, speicher = localStorage }) {
  let laeuft = null, wecker = null, nochmal = false;
  const gesendet = () => JSON.parse(speicher.getItem(GESENDET) || '{}');

  async function lauf() {
    const z = zeiten(), g = gesendet(), neu = {}, stand = {};
    for (const [e, t] of Object.entries(z)) if (g[e] !== t) {
      const w = speicher.getItem('labor:' + e);
      if (w === null || w.length <= GROESSTES) { neu[e] = { t, w }; stand[e] = t; }
    }
    const { neuer = {}, zuViel = [] } = await frage({ neu, zeiten: z });
    // Was sich während der Anfrage hier geändert hat, bleibt stehen und geht beim nächsten Mal hinaus.
    const jetzt = zeiten(), g2 = gesendet(), ids = new Set();
    for (const [e, t] of Object.entries(stand)) if (!zuViel.includes(e)) g2[e] = t;
    for (const [e, { t, w }] of Object.entries(neuer)) {
      if (jetzt[e] >= t) continue;
      if (w === null) speicher.removeItem('labor:' + e); else speicher.setItem('labor:' + e, w);
      jetzt[e] = g2[e] = t;
      ids.add(e.split(':')[0]);
    }
    zeitenSchreiben(jetzt);
    speicher.setItem(GESENDET, JSON.stringify(g2));
    if (ids.size) geaendert(ids);
  }
  /** Immer nur ein Abgleich gleichzeitig. Kennt das Skript ihn noch nicht oder fehlt das Netz, bleibt alles auf dem Gerät. */
  function jetzt() {
    clearTimeout(wecker); wecker = null;
    if (laeuft) { nochmal = true; return laeuft; }
    return laeuft = lauf().catch(e => console.info('Labor-Abgleich:', e.message)).finally(() => { laeuft = null; if (nochmal) { nochmal = false; bald(); } });
  }
  function bald() { clearTimeout(wecker); wecker = setTimeout(jetzt, WARTEN); }
  return { jetzt, bald, sofortSenden() { if (wecker) jetzt(); } };
}
