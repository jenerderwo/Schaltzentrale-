// Preise lesen und schreiben. Ohne Darstellung, ohne Netz.
const ZAHL = '(\\d{1,3}(?:[.\\s]\\d{3})+|\\d+)(?:[.,](\\d{1,2}|-))?(?!\\d)';
const wert = (ganz, rest) => +ganz.replace(/[.\s]/g, '') + (/^\d+$/.test(rest || '') ? +rest.padEnd(2, '0') / 100 : 0);

/** Erster Preis im Text als Zahl, sonst null. „~180 €“, „1.250,50 €“, „€ 12,99“, „12.99 EUR“ */
export function leseEuro(text) {
  const s = String(text || '').replace(/[\u00a0\u202f]/g, ' ');
  const m = new RegExp('(?<![\\d.,])' + ZAHL + '\\s*(?:€|eur\\b|euro\\b)', 'i').exec(s) || new RegExp('(?:€|\\beur)\\s*' + ZAHL, 'i').exec(s);
  return m ? wert(m[1], m[2]) : null;
}
export const euro = n => n.toLocaleString('de-DE', { minimumFractionDigits: Number.isInteger(n) ? 0 : 2, maximumFractionDigits: 2 }) + ' €';
/** Eingabefeld: „45“, „45,50“ oder „45 €“ */
export function leseBetrag(text) {
  const m = new RegExp('^\\s*~?\\s*' + ZAHL + '\\s*(?:€|eur|euro)?\\s*$', 'i').exec(String(text || ''));
  return m ? wert(m[1], m[2]) : null;
}
