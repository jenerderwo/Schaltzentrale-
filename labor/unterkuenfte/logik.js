// Bewährte Unterkünfte. { id, name, ort, link, von, bis, preis: gesamt oder null, wieder: 'ja'|'vielleicht'|'nein', gut, schlecht, kurz: Beschreibung, fehlt bei älteren Einträgen }
import { euro, leseBetrag } from './geld.js';
import { tageZwischen } from './tage.js';

export const naechte = u => u.von && u.bis ? Math.max(0, tageZwischen(u.von, u.bis)) : 0;
export const jeNacht = u => u.preis !== null && naechte(u) ? Math.round(u.preis / naechte(u)) : null;
/** Zeile unter dem Preisfeld, während David tippt: der Preis je Nacht oder was dafür noch fehlt. */
export function nachtHinweis({ preis, von, bis }) {
  const p = preis.trim() ? leseBetrag(preis) : null, u = { preis: p, von, bis };
  if (p === null) return '';
  return jeNacht(u) !== null ? `Das sind ${euro(jeNacht(u))} pro Nacht bei ${naechte(u)} ${naechte(u) === 1 ? 'Nacht' : 'Nächten'}.` : 'Trag An- und Abreise ein, dann rechne ich den Preis pro Nacht aus.';
}
const RANG = { ja: 0, vielleicht: 1, nein: 2 };
const glatt = s => String(s || '').toLowerCase();
/** Alle Wörter müssen vorkommen. „Nie wieder“ steht unten, sonst das Neueste zuerst. */
export function suche(liste, text = '') {
  const w = glatt(text).split(/\s+/).filter(Boolean);
  return liste.filter(u => { const t = glatt([u.name, u.ort, u.kurz, u.gut, u.schlecht].join(' ')); return w.every(x => t.includes(x)); })
    .sort((a, b) => RANG[a.wieder] - RANG[b.wieder] || (b.von || '').localeCompare(a.von || '') || a.name.localeCompare(b.name));
}
export const sichererLink = s => { try { const u = new URL(String(s).trim()); return /^https?:$/.test(u.protocol) ? u.href : ''; } catch { return ''; } };
/** Eingaben prüfen → { u } oder { fehler } */
export function pruefe(f) {
  const u = { name: f.name.trim(), kurz: (f.kurz || '').trim(), ort: f.ort.trim(), link: sichererLink(f.link), von: f.von, bis: f.bis, preis: f.preis.trim() ? leseBetrag(f.preis) : null, wieder: f.wieder || 'vielleicht', gut: f.gut.trim(), schlecht: f.schlecht.trim() };
  if (!u.name) return { fehler: 'Wie heißt die Unterkunft?' };
  if (f.link.trim() && !u.link) return { fehler: 'Der Link muss mit https:// beginnen.' };
  if (f.preis.trim() && u.preis === null) return { fehler: 'Beim Preis bitte nur eine Zahl, zum Beispiel 320.' };
  if (u.von && u.bis && u.bis < u.von) return { fehler: 'Die Abreise liegt vor der Anreise.' };
  return { u };
}
export const karte = u => 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent([u.name, u.ort].filter(Boolean).join(', '));
export const alsText = u => [u.name + (u.ort ? ', ' + u.ort : ''), u.kurz, u.link, u.gut && 'Gut: ' + u.gut, u.schlecht && 'Nicht so gut: ' + u.schlecht].filter(Boolean).join('\n');
