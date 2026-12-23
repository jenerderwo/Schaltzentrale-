// Übersicht: Lieblingskacheln, gelernte Vorschläge und die Lage in einem Satz. Tests: logik.test.js
// Nutzung: [{ u: Adresse, t: Zeitpunkt in ms }], bleibt auf dem Gerät.
import { tagPlus } from '../../logik/aufgaben.js';
import { dauer, hm } from '../../logik/tag.js';

export const MERKEN = 300;
const TAG = 864e5;
export const geoeffnet = (nutzung, u, t) => [...nutzung || [], { u, t }].slice(-MERKEN);

const wochenende = d => d.getDay() % 6 === 0;
/** Was David um diese Zeit meistens öffnet. Unter drei Malen wird nichts behauptet. */
export function passend(kacheln, nutzung, jetzt, max = 4) {
  const punkte = new Map(), male = new Map(), std = jetzt.getHours() + jetzt.getMinutes() / 60;
  for (const { u, t } of nutzung || []) {
    const d = new Date(t), h = Math.abs(d.getHours() + d.getMinutes() / 60 - std), abstand = Math.min(h, 24 - h);
    if (abstand > 3) continue;
    male.set(u, (male.get(u) || 0) + 1);
    punkte.set(u, (punkte.get(u) || 0) + Math.exp(-(jetzt - t) / (14 * TAG)) * (1 - abstand / 4) * (wochenende(d) === wochenende(jetzt) ? 1 : .4));
  }
  return kacheln.filter(k => male.get(k.url) >= 3).sort((a, b) => punkte.get(b.url) - punkte.get(a.url)).slice(0, max);
}

/** Erst Favoriten in Davids Reihenfolge, dann Vorschläge, nichts doppelt. */
export function vorneweg(gruppen, favoriten, nutzung, jetzt, max = 6) {
  const alle = (gruppen || []).flatMap(g => g.kacheln).filter(k => k.url.startsWith('https://'));
  const fav = (favoriten || []).map(u => alle.find(k => k.url === u)).filter(Boolean);
  const neu = passend(alle.filter(k => !fav.includes(k)), nutzung, jetzt, Math.max(0, max - fav.length));
  return [...fav.map(k => ({ ...k, fav: true })), ...neu];
}

/** Zwei Buchstaben als Erkennungszeichen: „Google Kalender“ → „GK“, „Todoist“ → „To“ */
export function kuerzel(name) {
  const w = name.replace(/[^\p{L}\p{N} ]/gu, ' ').trim().split(/\s+/);
  return w.length > 1 ? (w[0][0] + w[1][0]).toUpperCase() : (w[0] || '?').slice(0, 2).replace(/^./, c => c.toUpperCase());
}

/** Die Lage: was läuft, was kommt, was ist offen. plan = tagesplan von heute */
export function lage(stand, plan, jetzt) {
  const m = jetzt.getHours() * 60 + jetzt.getMinutes(), heute = tagPlus(0, jetzt);
  const laeuft = plan?.zeilen.filter(z => z.von <= m && m < z.bis).at(-1), naechste = plan?.zeilen.find(z => z.von > m);
  const offen = (stand.aufgaben || []).filter(t => t.faellig && t.faellig.slice(0, 10) <= heute), spaet = offen.filter(t => t.faellig.slice(0, 10) < heute).length;
  return {
    termin: !plan ? null : laeuft ? { titel: laeuft.titel, text: `noch ${dauer(laeuft.bis - m)}` } : naechste ? { titel: naechste.titel, text: naechste.von - m <= 90 ? `in ${dauer(naechste.von - m)}` : `um ${hm(naechste.von)}` } : { titel: 'Nichts mehr', text: 'heute keine Termine' },
    danach: laeuft && naechste ? `${hm(naechste.von)} ${naechste.titel}` : '',
    aufgaben: stand.aufgaben ? { zahl: offen.length, spaet } : null
  };
}
