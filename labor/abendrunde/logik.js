// Abendrunde: was steht noch an, und ein Satz zu morgen. Tests: logik.test.js
import { hm } from '../../logik/tag.js';

export const ABEND_AB = 18;
export const REIHE = [
  { id: 'aufraeumen', name: 'Aufräumen' },
  { id: 'einpacken', name: 'Einpacken' },
  { id: 'checkins', name: 'Check-in' }
];
/** Was noch zu tun ist. text(id) → '' heißt nichts. gut = { tag, ids }: heute mit „Reicht für heute“ beiseitegelegt. */
export function schritte(jetzt, tag, text, gut) {
  if (jetzt.getHours() < ABEND_AB) return [];
  const weg = gut?.tag === tag ? gut.ids : [];
  return REIHE.filter(s => !weg.includes(s.id)).map(s => ({ ...s, text: text(s.id) })).filter(s => s.text);
}
export const beiseite = (gut, tag, id) => ({ tag, ids: [...new Set([...gut?.tag === tag ? gut.ids : [], id])] });
/** Ein Satz zu morgen aus dem Tagesplan: wann los, was zuerst. */
export function morgenSatz(plan) {
  if (!plan) return '';
  const istWeg = z => z.art === 'weg' || z.art === 'abfahrt', erster = plan.zeilen.find(z => !istWeg(z)), los = plan.zeilen[0];
  if (!los) return plan.ganztags.length ? `Morgen: ${plan.ganztags[0]}.` : 'Morgen steht kein Termin im Kalender.';
  const beginn = erster && `um ${hm(erster.von)} beginnt „${erster.titel}“`;
  if (!istWeg(los)) return `Morgen ${beginn}.`;
  return `Morgen geht es ${los.vorlaeufig ? 'voraussichtlich ' : ''}um ${hm(los.von)} los${beginn ? `, ${beginn}` : ''}.`;
}
export const wegeSatz = plan => !plan?.offen.length ? '' : `${plan.offen.length === 1 ? 'Ein Weg ist' : `${plan.offen.length} Wege sind`} für morgen noch nicht geklärt. Das geht oben auf „Heute“.`;
