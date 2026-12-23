// Was mitmuss: Regeln „steht X im Kalender, dann Y einpacken“. Tests: logik.test.js
// Regel: { wenn: Wort aus Titel oder Ort, '' = jeden Tag, dinge: ['Laptop', …] }, geschrieben als „Probe: Gitarre, Kabel“ oder „immer: Schlüssel“
import { tagPlus } from '../../logik/aufgaben.js';

const glatt = s => String(s || '').toLowerCase().trim();
/** Bis mittags zählt heute, danach morgen. */
export const tagJetzt = jetzt => tagPlus(jetzt.getHours() < 12 ? 0 : 1, jetzt);

/** Was an diesem Tag stattfindet, ohne Ausfälle. Ganztägiges („Klassenfahrt“) zählt am ersten Tag, danach ist gepackt. */
export function termineAm(termine, tag) {
  return (termine || []).filter(t => !/^fällt aus:/i.test(t.titel) && (t.beginn.slice(0, 10) === tag))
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
export const ABEND_AB = 18, VORLAUF = 180; // Minuten vor dem Aufbruch
const uhr = m => String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0');
/**
 * Was jetzt dran ist: vor dem nächsten Aufbruch von zuhause das für diesen Weg, abends das für morgen, sonst nichts.
 * zeilen = Zeilen des heutigen Tages aus tagesplan. „immer“ allein ist kein Anlass. offen(tag, ding) → noch nicht gepackt?
 */
export function geradeDran(regeln, termine, zeilen, jetzt, offen = () => true) {
  const heute = tagPlus(0, jetzt), minute = jetzt.getHours() * 60 + jetzt.getMinutes();
  const mitAnlass = (liste, tag) => { const l = packliste(regeln, liste, tag); return l.some(x => x.wofuer.length) ? l.filter(x => offen(tag, x.ding)) : []; };
  for (const [i, z] of (zeilen || []).entries()) {
    if (z.von <= minute || z.von - minute > VORLAUF || (i && !z.titel.startsWith('Zuhause → '))) continue;
    const heim = zeilen.slice(i + 1).find(x => x.titel.endsWith(' → Zuhause')), bis = heim ? uhr(heim.von) : '24';
    const dinge = mitAnlass(termineAm(termine, heute).filter(t => t.ganztags ? !i : t.beginn.slice(11, 16) >= uhr(z.von) && t.beginn.slice(11, 16) < bis), heute);
    if (dinge.length) return { tag: heute, dinge };
  }
  const morgen = tagPlus(1, jetzt), dinge = jetzt.getHours() >= ABEND_AB ? mitAnlass(termine, morgen) : [];
  return dinge.length ? { tag: morgen, dinge } : null;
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
