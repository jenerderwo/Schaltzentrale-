// „Wo liegt was, wer hat was“: ein Satz hinein, eine Frage heraus. Eintrag: { id, art, ding, wer?, wo?, text, seit }
// art: 'verliehen' | 'geliehen' | 'ort' | 'notiz'
import { tageZwischen } from './tage.js';

const gross = s => s.charAt(0).toUpperCase() + s.slice(1);
const ding = s => gross(s.trim().replace(/^(?:ich habe?|hab|habe)\s+/i, '').replace(/^(?:mein|meine|meinen|meinem|meiner|der|die|das|den|dem|ein|eine|einen)\s+/i, '').replace(/[.,!]+$/, ''));
const MUSTER = [
  [/^(.+?) hat (?:noch |jetzt )?(mein(?:e|en)? .+?)$/i, m => ({ art: 'verliehen', wer: gross(m[1].trim()), ding: ding(m[2]) })],
  [/^(.+?) (?:an|bei) (.+?) (?:verliehen|ausgeliehen|verborgt)$/i, m => ({ art: 'verliehen', ding: ding(m[1]), wer: gross(m[2]) })],
  [/^(.+?) (?:verliehen|verborgt) an (.+)$/i, m => ({ art: 'verliehen', ding: ding(m[1]), wer: gross(m[2]) })],
  [/^(?:ich habe? |habe? )?von (\S+) (.+?) (?:aus)?(?:geliehen|geborgt)$/i, m => ({ art: 'geliehen', wer: gross(m[1]), ding: ding(m[2]) })],
  [/^(.+?) von (.+?) (?:aus)?(?:geliehen|geborgt)$/i, m => ({ art: 'geliehen', ding: ding(m[1]), wer: gross(m[2]) })],
  [/^(.+?) (?:liegt|liegen|ist|sind|steht|stehen|hängt|hängen|steckt|stecken) ((?:in|im|ins|auf|unter|bei|beim|hinter|neben|an|am|zwischen|über|oben|unten|links|rechts|ganz|noch|vor|zuhause|zu hause)\b.+|zuhause|oben|unten)$/i, m => ({ art: 'ort', ding: ding(m[1]), wo: m[2].trim().replace(/[.!]+$/, '') })]
];
export function lese(text) {
  const t = String(text || '').replace(/\s+/g, ' ').trim().replace(/[.!]+$/, '');
  if (!t) return null;
  for (const [re, bau] of MUSTER) { const m = re.exec(t); if (m) return { ...bau(m), text: t }; }
  return { art: 'notiz', ding: gross(t), text: t };
}
export const satz = e => ({ verliehen: `${e.ding}: hat ${e.wer}`, geliehen: `${e.ding}: gehört ${e.wer}`, ort: `${e.ding}: ${e.wo}` })[e.art] || e.ding;

const FUELL = new Set('wo ist sind liegt liegen steht hängt der die das den dem mein meine meinen mir ich habe hab hat wer was an von im in noch gerade eigentlich denn und'.split(' '));
export const glatt = s => String(s || '').toLowerCase().replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/ß/g, 'ss').replace(/[^a-z0-9]+/g, ' ').trim();
/** Ein Tippfehler darf sein, ab 5 Buchstaben */
function fast(a, b) {
  if (Math.abs(a.length - b.length) > 1 || Math.min(a.length, b.length) < 5) return false;
  let i = 0; while (i < a.length && a[i] === b[i]) i++;
  const x = a.slice(i), y = b.slice(i);
  return x.slice(1) === y.slice(1) || x.slice(1) === y || x === y.slice(1) || (x[0] === y[1] && x[1] === y[0] && x.slice(2) === y.slice(2));
}
/** „Wo ist der Reisepass?“ → passende Einträge, beste zuerst; leere Frage → alle, neueste zuerst */
export function suche(eintraege, frage) {
  const roh = glatt(frage).split(' ').filter(Boolean), kern = roh.filter(w => !FUELL.has(w)), worte = kern.length ? kern : roh;
  const neu = (a, b) => b.seit.localeCompare(a.seit);
  if (!worte.length) return [...eintraege].sort(neu);
  return eintraege.map(e => {
    const d = glatt(e.ding).split(' '), rest = glatt(`${e.wer || ''} ${e.wo || ''} ${e.text}`).split(' ');
    const p = worte.map(w => d.includes(w) ? 4 : d.some(x => x.includes(w) || (x.length > 3 && w.includes(x))) ? 3 : d.some(x => fast(x, w)) ? 2 : rest.some(x => x.includes(w)) ? 1 : 0);
    return { e, p: p.includes(0) ? 0 : p.reduce((a, b) => a + b, 0) };
  }).filter(x => x.p).sort((a, b) => b.p - a.p || neu(a.e, b.e)).map(x => x.e);
}
/** Gleiches Ding, gleiche Sorte: Der alte Eintrag wird ersetzt statt verdoppelt. */
export const ersetzt = (eintraege, neu) => neu.art === 'notiz' ? null : eintraege.find(e => e.art === neu.art && glatt(e.ding) === glatt(neu.ding)) || null;
export const NACHFRAGEN = 30;
export const lange = (eintraege, heute) => eintraege.filter(e => ['verliehen', 'geliehen'].includes(e.art) && tageZwischen(e.seit, heute) >= NACHFRAGEN).sort((a, b) => a.seit.localeCompare(b.seit));
export const nachfrage = e => e.art === 'verliehen' ? `${e.wer} nach ${e.ding} fragen` : `${e.ding} an ${e.wer} zurückgeben`;
