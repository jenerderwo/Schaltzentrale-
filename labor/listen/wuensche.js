// Wunschliste. Speicher bleibt Todoist, Projekt „Listen“, Abschnitt „Wunschliste“ (Spezifikation I2).
// Eintrag vom Skript: { id, inhalt: 'Name ~180 €', text: Beschreibung, seit: 'JJJJ-MM-TT' }
import { leseEuro, euro } from './geld.js';
import { tageZwischen } from './tage.js';

export const istBeispiel = e => /^Beispiel:/i.test(e.inhalt);
export const linksIn = text => [...new Set(String(text || '').match(/https?:\/\/[^\s<>)\]]+/g) || [])];
export const seite = url => { try { return new URL(url).hostname.replace(/^www\./, ''); } catch { return ''; } };

export function leseWunsch(e) {
  const m = /^(.*?)\s*~\s*([\d.,\s]+(?:€|eur|euro)?)\s*$/i.exec(e.inhalt);
  const preis = m ? leseEuro(m[2].replace(/(€|eur|euro)?\s*$/i, ' €')) : leseEuro(e.inhalt);
  // Kommt der Eintrag direkt aus „Teilen → Todoist“, steht der Titel als Markdown-Link da.
  const link = /^\[([^\]]+)\]\((https?:[^)]+)\)$/.exec((m ? m[1] : e.inhalt).trim());
  return { id: e.id, name: link ? link[1] : (m ? m[1] : e.inhalt).trim(), preis, links: [...new Set([...(link ? [link[2]] : []), ...linksIn(e.text)])], text: e.text || '', seit: e.seit || '', wartet: !!e.wartet };
}
export function schreibeWunsch({ name, preis, link, notiz }) {
  return { inhalt: name.trim().replace(/\s*~\s*[\d.,\s]+€?\s*$/, '') + (preis === null || preis === undefined ? '' : ' ~' + euro(preis)), text: [link ? '- Händler: ' + link : '', notiz ? '- Details: ' + notiz.trim() : ''].filter(Boolean).join('\n') };
}
/** Neuer Preis für einen Eintrag, sonst bleibt alles. Ein Link im Titel („Teilen“ nach Todoist) wandert in die Beschreibung. */
export function mitPreis(e, preis) {
  const w = leseWunsch(e), fehlend = w.links.filter(l => !linksIn(e.text).includes(l));
  return { inhalt: schreibeWunsch({ name: w.name, preis }).inhalt, text: [...fehlend.map(l => '- Händler: ' + l), e.text].filter(Boolean).join('\n') };
}

const STUFEN = [[25, 'bis 25 €'], [50, 'bis 50 €'], [100, 'bis 100 €'], [250, 'bis 250 €'], [Infinity, 'über 250 €']];
/** Nach Preisstufen gruppiert, innerhalb der Stufe günstigste zuerst. Ohne Preis steht am Ende. */
export function nachPreis(wuensche) {
  const mit = wuensche.filter(w => w.preis !== null).sort((a, b) => a.preis - b.preis);
  let ab = -1;
  const g = STUFEN.map(([bis, titel]) => { const l = mit.filter(w => w.preis > ab && w.preis <= bis); ab = bis; return { titel, liste: l }; });
  g.push({ titel: 'noch ohne Preis', liste: wuensche.filter(w => w.preis === null) });
  return g.filter(x => x.liste.length);
}

/** Bedenkzeit in Tagen: je teurer, desto länger (Annahme, hier änderbar). */
export const BEDENKZEIT = [[30, 0], [100, 14], [300, 30], [Infinity, 60]];
export function bedenkzeit(w, heute) {
  if (w.preis === null || !w.seit) return null;
  const tage = BEDENKZEIT.find(([bis]) => w.preis <= bis)[1], rest = tage - tageZwischen(w.seit, heute);
  return { tage, rest: Math.max(0, rest), reif: rest <= 0 };
}
export const NACHFRAGEN_NACH = 180;
/** Lange nicht angefasste Wünsche: Will David das noch? Älteste zuerst. behalten: { id: Tag der letzten Antwort „behalten“ } */
export const nochGewollt = (wuensche, heute, behalten = {}) => wuensche
  .filter(w => w.seit && tageZwischen(behalten[w.id] || w.seit, heute) >= NACHFRAGEN_NACH).sort((a, b) => a.seit.localeCompare(b.seit));

/** Gibt es den Artikel schon? Gleicher Link oder gleicher Name. */
export function schonDa(wuensche, { name, link }) {
  const n = s => s.toLowerCase().replace(/[^a-z0-9äöüß]+/g, ' ').trim();
  return wuensche.find(w => (link && w.links.includes(link)) || (name && n(name) === n(w.name))) || null;
}
