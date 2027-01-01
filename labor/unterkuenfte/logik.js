// Bewährte Unterkünfte. { id, name, ort, link, von, bis, preis: gesamt oder null, wieder: 'ja'|'vielleicht'|'nein'|'wunsch' (noch nicht dort gewesen), merkmale: ['Küche', …], fehlt bei älteren Einträgen, gut, schlecht, kurz: Beschreibung, fehlt bei älteren Einträgen }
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
const RANG = { ja: 0, wunsch: 1, vielleicht: 2, nein: 3 };
export const MERKMALE = ['Ruhig', 'Küche', 'Am Wasser', 'Schöne Aussicht', 'Sauna', 'Frühstück', 'Parkplatz', 'Waschmaschine'];
const glatt = s => String(s || '').toLowerCase();
/** Alle Wörter müssen vorkommen. „Nie wieder“ steht unten, sonst das Neueste zuerst. */
export function suche(liste, text = '') {
  const w = glatt(text).split(/\s+/).filter(Boolean);
  return liste.filter(u => { const t = glatt([u.name, u.ort, u.kurz, u.gut, u.schlecht, ...(u.merkmale || [])].join(' ')); return w.every(x => t.includes(x)); })
    .sort((a, b) => RANG[a.wieder] - RANG[b.wieder] || (b.von || '').localeCompare(a.von || '') || a.name.localeCompare(b.name));
}
/**
 * f: { wieder: [], merkmale: [], preis: Grenze je Nacht oder 0 }. Nichts angehakt heißt: alles zeigen.
 * Bewertungen: eine davon genügt. Merkmale: alle müssen stimmen. Mit Preisgrenze fällt weg, was keinen Preis je Nacht hat.
 */
export const filtere = (liste, f) => liste.filter(u => (!f.wieder.length || f.wieder.includes(u.wieder)) && f.merkmale.every(m => u.merkmale?.includes(m)) && (!f.preis || (jeNacht(u) !== null && jeNacht(u) <= f.preis)));
/** Was es zu filtern gibt: Anzahl je Bewertung, benutzte Merkmale, sinnvolle Preisgrenzen. */
export function auswahl(liste) {
  const wieder = { ja: 0, vielleicht: 0, nein: 0, wunsch: 0 }, preise = liste.map(jeNacht).filter(p => p !== null);
  for (const u of liste) wieder[u.wieder]++;
  return { wieder, merkmale: MERKMALE.filter(m => liste.some(u => u.merkmale?.includes(m))), grenzen: [40, 60, 80, 100, 130, 160, 200, 300].filter(g => preise.some(p => p <= g) && preise.some(p => p > g)) };
}
export const sichererLink = s => { try { const u = new URL(String(s).trim()); return /^https?:$/.test(u.protocol) ? u.href : ''; } catch { return ''; } };
/** Eingaben prüfen → { u } oder { fehler } */
export function pruefe(f) {
  const u = { name: f.name.trim(), kurz: (f.kurz || '').trim(), ort: f.ort.trim(), link: sichererLink(f.link), von: f.von, bis: f.bis, preis: f.preis.trim() ? leseBetrag(f.preis) : null, wieder: f.wieder || 'vielleicht', gut: f.gut.trim(), schlecht: f.schlecht.trim(), merkmale: MERKMALE.filter(m => f.merkmale?.includes(m)) };
  if (!u.name) return { fehler: 'Wie heißt die Unterkunft?' };
  if (f.link.trim() && !u.link) return { fehler: 'Der Link muss mit https:// beginnen.' };
  if (f.preis.trim() && u.preis === null) return { fehler: 'Beim Preis bitte nur eine Zahl, zum Beispiel 320.' };
  if (u.von && u.bis && u.bis < u.von) return { fehler: 'Die Abreise liegt vor der Anreise.' };
  return { u };
}
export const karte = u => 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent([u.name, u.ort].filter(Boolean).join(', '));
export const alsText = u => [u.name + (u.ort ? ', ' + u.ort : ''), u.kurz, u.merkmale?.join(', '), u.link, u.gut && 'Gut: ' + u.gut, u.schlecht && 'Nicht so gut: ' + u.schlecht].filter(Boolean).join('\n');
