// Suche über alles, was die App kennt. Ohne Darstellung, ohne Netz. Tests: logik.test.js
// Eintrag: { art: 'aufgabe'|'termin'|'kachel'|'hinweis'|'song', titel, sub?, auch?: weitere Suchwörter, ziel }
import { tagPlus, kurzDatum, wann } from '../../logik/aufgaben.js';

const LANG = ['Sonntag', 'Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag'];
const alsTag = d => { const [j, m, t] = d.split('-').map(Number); return new Date(j, m - 1, t); };

/** Schreibweisen angleichen: „Müller“, „Mueller“ und „muller“ sind dasselbe. */
export const glatt = s => String(s ?? '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
  .replace(/ß/g, 'ss').replace(/([aou])e/g, '$1').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();

/** Höchstens ein Vertipper: ein Zeichen falsch, zu viel, zu wenig oder zwei vertauscht. */
export function fast(a, b) {
  if (Math.abs(a.length - b.length) > 1) return false;
  let i = 0;
  while (i < a.length && a[i] === b[i]) i++;
  const ra = a.slice(i), rb = b.slice(i);
  return ra === rb || ra.slice(1) === rb.slice(1) || ra === rb.slice(1) || ra.slice(1) === rb
    || (ra[0] === rb[1] && ra[1] === rb[0] && ra.slice(2) === rb.slice(2));
}

/** Wie gut passt ein Suchwort zu einem Text? 0 = gar nicht */
function wortWert(wort, text) {
  if (!text) return 0;
  const worte = text.split(' ');
  if (worte.includes(wort)) return 4;
  if (worte.some(w => w.startsWith(wort))) return 3;
  if (wort.length >= 3 && text.includes(wort)) return 2;
  // Vertipper erst ab fünf Zeichen, sonst passt alles auf alles. Verglichen wird auch mit dem Wortanfang.
  return wort.length >= 5 && worte.some(w => [wort.length - 1, wort.length, wort.length + 1].some(n => n <= w.length && fast(wort, w.slice(0, n)))) ? 1 : 0;
}

const RANG = ['aufgabe', 'termin', 'kachel', 'hinweis', 'song'];
/** Alle Suchwörter müssen vorkommen. Treffer im Titel zählen doppelt. */
export function suche(eintraege, frage, max = 12) {
  const worte = glatt(frage).split(' ').filter(Boolean);
  if (!worte.length) return [];
  const treffer = [];
  for (const e of eintraege) {
    const titel = glatt(e.titel), rest = glatt([e.sub, e.auch].filter(Boolean).join(' '));
    let summe = 0;
    if (worte.every(w => { const p = Math.max(2 * wortWert(w, titel), wortWert(w, rest)); summe += p; return p; })) treffer.push({ e, summe });
  }
  const rang = e => { const i = RANG.indexOf(e.art); return i < 0 ? RANG.length : i; };
  return treffer.sort((a, b) => b.summe - a.summe || rang(a.e) - rang(b.e)).slice(0, max).map(t => t.e);
}

/** Gerade erst angelegt und noch unterwegs zu Todoist? Dann nicht noch einmal anbieten. */
export const unterwegs = (aufgaben, titel) => (aufgaben || []).some(t => t.wartet && glatt(t.inhalt) === glatt(titel));

/** Tag als Suchwörter: „freitag“, „morgen“, „24.12.“ finden, was dann ansteht. */
function tagWorte(datum, jetzt) {
  if (!datum) return 'ohne datum';
  const heute = tagPlus(0, jetzt), nah = datum < heute ? 'überfällig' : ['heute', 'morgen', 'übermorgen'].find((_, i) => datum === tagPlus(i, jetzt)) || '';
  return `${nah} ${LANG[alsTag(datum).getDay()]} ${kurzDatum(datum)}`;
}

/** Baut das Verzeichnis aus den Daten der App. */
export function verzeichnis(stand, jetzt) {
  const v = [];
  for (const t of stand.aufgaben || []) v.push({ art: 'aufgabe', wartet: !!t.wartet, titel: t.inhalt, sub: [t.wartet ? 'wird gespeichert …' : '', wann(t, jetzt) || 'ohne Datum', t.notiz].filter(Boolean).join(' · '), auch: tagWorte(t.faellig.slice(0, 10), jetzt), ziel: t.id });
  for (const t of stand.termine || []) {
    const tag = t.beginn.slice(0, 10);
    v.push({ art: 'termin', titel: t.titel, sub: [kurzDatum(tag) + (t.ganztags ? '' : ' ' + t.beginn.slice(11, 16).replace(/^0/, '')), t.ort.split(',')[0]].filter(Boolean).join(' · '), auch: tagWorte(tag, jetzt) + ' ' + t.ort, ziel: { tag, key: t.id + '|' + t.beginn } });
  }
  for (const [reiter, gruppen] of Object.entries(stand.kacheln || {})) for (const g of gruppen || []) for (const k of g.kacheln) if (k.url.startsWith('https://')) v.push({ art: 'kachel', titel: k.name, sub: k.info, auch: `${g.gruppe} ${reiter}`, ziel: k.url });
  for (const h of stand.hinweise || []) v.push({ art: 'hinweis', titel: h.text, sub: 'Hinweis', ziel: '' });
  return [...v, ...songs(stand.radio?.songs)];
}
/** Songs aus dem Hörkatalog (Tabelle, erste Zeile Köpfe), nur mit gültiger Spotify-Kennung */
export function songs(tabelle) {
  const [kopf, ...zeilen] = tabelle || [];
  if (!kopf) return [];
  const sp = muster => kopf.findIndex(k => muster.test(k)), titel = sp(/^(Titel|Song)/), von = sp(/^Künstler/), album = sp(/^Album/), uri = sp(/^Spotify/);
  return zeilen.filter(z => /^spotify:track:\w+$/.test(z[uri])).map(z => ({ art: 'song', titel: String(z[titel]), sub: String(z[von] ?? ''), auch: String(z[album] ?? ''), ziel: 'https://open.spotify.com/track/' + z[uri].split(':')[2] }));
}
