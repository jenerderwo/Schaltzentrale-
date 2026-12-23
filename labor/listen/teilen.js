// Aus einer anderen App Geteiltes deuten: Was ist es, wohin gehört es? Reine Rechnung.
import { leseEuro } from './geld.js';
import { schreibeWunsch, seite } from './wuensche.js';

const SPUR = /^(utm_\w+|fbclid|gclid|igsh|si|ref|ref_|tag|srsltid|mc_\w+|share\w*|pd_rd_\w+|psc|th)$/i;
/** Link ohne Verfolgungs-Anhänge; Amazon auf den Artikel gekürzt */
export function sauberer(link) {
  try {
    const u = new URL(link);
    if (!/^https?:$/.test(u.protocol)) return '';
    const artikel = /(^|\.)amazon\./.test(u.hostname) && /\/(?:dp|gp\/product)\/([A-Z0-9]{10})/.exec(u.pathname);
    if (artikel) return `${u.origin}/dp/${artikel[1]}`;
    for (const k of [...u.searchParams.keys()]) if (SPUR.test(k)) u.searchParams.delete(k);
    return u.href;
  } catch { return ''; }
}
const UNTERKUNFT = /(^|\.)(booking|airbnb|fewo-direkt|vrbo|hostelworld|hrs|holidaycheck|traum-ferienwohnungen|huetten|ferienhausmiete|campingcard|pincamp)\./;
const LADEN = /(^|\.)(amazon|ebay|kleinanzeigen|thomann|otto|etsy|idealo|geizhals|dictum|feinewerkzeuge|decathlon|bergfreunde|ikea|thalia|medimops|vinted|galaxus|manufactum|zalando)\./;
const LADENNAME = /\s*(?:[|–—»]|\s-|:)\s*(?:amazon\.\w+|ebay|kleinanzeigen|thomann|otto|etsy|booking\.com|airbnb|ikea|idealo|decathlon|thalia)\b.*$/i;

/**
 * { titel, text, link } aus „Teilen“ → { ziel: 'wunsch' | 'unterkunft' | 'aufgabe', name, link, preis }
 * Android legt den Link oft in den Text; Shops schreiben ihren Namen vorn oder hinten an den Titel.
 */
export function deuteGeteiltes({ titel = '', text = '', link = '' } = {}) {
  const roh = link || /https?:\/\/[^\s<>"]+/.exec(text)?.[0] || /https?:\/\/[^\s<>"]+/.exec(titel)?.[0] || '';
  const url = sauberer(roh.replace(/[.,;:!?)]+$/, '')), host = url ? new URL(url).hostname : '';
  const rest = String(text).replace(/https?:\/\/\S+/g, ' ').replace(/\s+/g, ' ').trim();
  const preis = leseEuro(titel) ?? leseEuro(rest);
  const name = (String(titel).replace(/https?:\/\/\S+/g, ' ').trim() || rest.split(/(?<=[.!?])\s/)[0] || seite(url))
    .replace(/^(?:amazon\.\w+|ebay|thomann)\s*[:|–-]\s*/i, '').replace(LADENNAME, '')
    .replace(/\s*(?:für|ab|nur|um)?\s*(?:\d[\d.,]*\s*(?:€|eur\b|euro\b)|€\s*\d[\d.,]*)\s*(?:VB)?/gi, ' ').replace(/\s+/g, ' ').replace(/^[\s|:–-]+|[\s|:–-]+$/g, '').slice(0, 120).trim();
  const ziel = UNTERKUNFT.test('.' + host) ? 'unterkunft' : LADEN.test('.' + host) || (url && preis !== null) ? 'wunsch' : 'aufgabe';
  return { ziel, name: name || seite(url) || 'Ohne Titel', link: url, preis };
}
/** Fertiger Eintrag für die Wunschliste: { liste: 'wunsch', inhalt: 'Name ~42 €', text: '- Händler: …' } */
export function wunschAus(geteilt) {
  const { name, preis, link } = deuteGeteiltes(geteilt);
  return { liste: 'wunsch', ...schreibeWunsch({ name, preis, link }) };
}
