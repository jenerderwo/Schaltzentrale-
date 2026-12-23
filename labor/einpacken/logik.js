// Was mitmuss: Regeln „steht X im Kalender, dann Y einpacken“. Tests: logik.test.js
// Regel: { wenn: Wort aus Titel oder Ort, '' = jeden Tag, dinge: ['Laptop', …] }, geschrieben als „Probe: Gitarre, Kabel“ oder „immer: Schlüssel“
import { tagPlus } from '../../logik/aufgaben.js';

const glatt = s => String(s || '').toLowerCase().trim();
/** Bis mittags zählt heute, danach morgen. */
export const tagJetzt = jetzt => tagPlus(jetzt.getHours() < 12 ? 0 : 1, jetzt);

/** Was an diesem Tag stattfindet, ohne Ausfälle. Ganztägiges zählt mit (z. B. „Klassenfahrt“). */
export function termineAm(termine, tag) {
  return (termine || []).filter(t => !/^fällt aus:/i.test(t.titel) && (t.ganztags ? t.beginn <= tag && tag < t.ende : t.beginn.slice(0, 10) === tag))
    .sort((a, b) => a.beginn.localeCompare(b.beginn));
}
/** → [{ ding, wofuer: ['Probe 19:30', …] }], jedes Ding einmal, in der Reihenfolge des Tages */
export function packliste(regeln, termine, tag) {
  const da = termineAm(termine, tag), r = new Map();
  const dazu = (ding, wofuer) => { const k = glatt(ding); if (!r.has(k)) r.set(k, { ding, wofuer: [] }); if (wofuer && !r.get(k).wofuer.includes(wofuer)) r.get(k).wofuer.push(wofuer); };
  for (const x of (regeln || []).filter(x => !glatt(x.wenn))) for (const d of x.dinge) dazu(d, '');
  for (const t of da) for (const x of regeln || []) {
    const w = glatt(x.wenn);
    if (w && glatt(t.titel + ' ' + t.ort).includes(w)) for (const d of x.dinge) dazu(d, t.titel + (t.ganztags ? '' : ' ' + t.beginn.slice(11, 16).replace(/^0/, '')));
  }
  return [...r.values()];
}
/** „Laptop, Ladekabel und Brotdose“ → drei Dinge */
export const dingeAus = text => [...new Set(String(text || '').split(/[,;\n]|\s+und\s+/).map(s => s.trim()).filter(Boolean))].slice(0, 30);
/** Abgehakt gilt nur für diesen Tag, Altes fällt weg. */
export const haken = (gemerkt, tag, ding) => {
  const alt = gemerkt?.tag === tag ? gemerkt.dinge : [], k = glatt(ding);
  return { tag, dinge: alt.includes(k) ? alt.filter(x => x !== k) : [...alt, k] };
};
export const istGepackt = (gemerkt, tag, ding) => gemerkt?.tag === tag && gemerkt.dinge.includes(glatt(ding));
/** Vorschläge für neue Regeln: was im Kalender steht und noch keine hat */
export const ohneRegel = (regeln, termine) => [...new Set((termine || []).filter(t => !t.ganztags && !/^fällt aus:/i.test(t.titel) && !/^fahrt von /i.test(t.titel)).map(t => t.titel.trim()))]
  .filter(titel => !(regeln || []).some(x => glatt(x.wenn) && glatt(titel).includes(glatt(x.wenn)))).slice(0, 5);
/** Der Regeltext ist zugleich Sicherung: kopieren und auf einem anderen Gerät einfügen genügt. */
export function regelnAus(text) {
  return String(text || '').split('\n').map(z => /^\s*([^:]+):(.*)$/.exec(z)).filter(Boolean)
    .map(([, wenn, dinge]) => ({ wenn: /^(immer|jeden tag)$/i.test(wenn.trim()) ? '' : wenn.trim(), dinge: dingeAus(dinge) })).filter(r => r.dinge.length);
}
