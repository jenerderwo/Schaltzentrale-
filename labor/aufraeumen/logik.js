// Aufräum-Durchlauf: eine Aufgabe nach der anderen, wie bei „Wege klären“. Tests: logik.test.js
import { gruppieren, kurzDatum, tagPlus } from '../../logik/aufgaben.js';

export const ABEND_AB = 18;
/** Was liegen geblieben ist: Überfälliges (ältestes zuerst), abends auch Heutiges (außer es hat noch eine spätere Uhrzeit), dann ohne Datum. */
export function liegtAn(aufgaben, jetzt) {
  const uhr = String(jetzt.getHours()).padStart(2, '0') + ':' + String(jetzt.getMinutes()).padStart(2, '0');
  const g = gruppieren((aufgaben || []).filter(t => !t.wartet), jetzt);
  return [...g.ueber, ...(jetzt.getHours() >= ABEND_AB ? g.heute.filter(t => !(t.faellig.length > 10 && t.faellig.slice(11, 16) > uhr)) : []), ...g.ohne];
}

const bisWochentag = (ziel, jetzt) => (ziel - jetzt.getDay() + 7) % 7 || 7;
/** Der Tag mit den wenigsten Aufgaben unter den nächsten sieben, bei Gleichstand der frühere */
export function ruhigsterTag(aufgaben, jetzt) {
  const zahl = d => (aufgaben || []).filter(t => t.faellig.slice(0, 10) === d).length;
  return Array.from({ length: 7 }, (_, i) => tagPlus(i + 1, jetzt)).map(datum => ({ datum, zahl: zahl(datum) })).reduce((a, b) => b.zahl < a.zahl ? b : a);
}
/** Vier Ziele ohne Doppelte. grund steht klein darunter. */
export function ziele(t, aufgaben, jetzt) {
  const r = [], ruhig = ruhigsterTag((aufgaben || []).filter(a => a.id !== t.id), jetzt);
  const dazu = (text, datum, grund = '') => { if (!r.some(z => z.datum === datum) && t.faellig.slice(0, 10) !== datum) r.push({ text, datum, grund: grund || kurzDatum(datum) }); };
  if (jetzt.getHours() < ABEND_AB) dazu('Heute', tagPlus(0, jetzt));
  dazu('Morgen', tagPlus(1, jetzt));
  dazu(kurzDatum(ruhig.datum), ruhig.datum, ruhig.zahl ? `erst ${ruhig.zahl} geplant` : 'noch nichts geplant');
  dazu('Samstag', tagPlus(bisWochentag(6, jetzt), jetzt));
  dazu('Montag', tagPlus(bisWochentag(1, jetzt), jetzt));
  dazu('In 1 Woche', tagPlus(7, jetzt));
  dazu('In 2 Wochen', tagPlus(14, jetzt));
  return r.slice(0, 4);
}
/** Seit wann liegt sie? */
export function alter(t, jetzt) {
  if (!t.faellig) return 'ohne Datum';
  const [j, m, d] = t.faellig.slice(0, 10).split('-').map(Number), tage = Math.round((new Date(jetzt.getFullYear(), jetzt.getMonth(), jetzt.getDate()) - new Date(j, m - 1, d)) / 864e5);
  return tage <= 0 ? 'für heute geplant' : tage === 1 ? 'seit gestern offen' : `seit ${tage} Tagen offen`;
}
