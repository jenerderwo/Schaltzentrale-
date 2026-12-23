// Aufgaben-Logik ohne Darstellung und ohne Netz. Tests: node tests/aufgaben.test.js
// Aufgabe: { id, inhalt, notiz, faellig: ''|'JJJJ-MM-TT'|'JJJJ-MM-TTThh:mm', serie: bool, wartet?: bool }
// Befehl:  { uuid, art: 'neu'|'erledigt'|'verschieben', id?, faellig?, inhalt?, notiz?, dueString?, serie?, ab }
import { TAGE, EN, p2, ymd } from './parse.js';

const WT = ['So', 'Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa'];
export const tagPlus = (n, jetzt = new Date()) => ymd(new Date(jetzt.getFullYear(), jetzt.getMonth(), jetzt.getDate() + n));
export function kurzDatum(s) {
  const [j, m, t] = s.slice(0, 10).split('-').map(Number);
  return WT[new Date(j, m - 1, t).getDay()] + ' ' + p2(t) + '.' + p2(m) + '.';
}

const SERIE = { 'every day': 'jeden Tag', 'every weekday': 'werktags' };
EN.forEach((e, i) => { SERIE['every ' + e] = 'jeden ' + TAGE[i][0].toUpperCase() + TAGE[i].slice(1); });

/** Was die Freitext-Erkennung verstanden hat, als Text für die Vorschau. */
export function wannText(r, jetzt = new Date()) {
  const zeit = r.zeit ? ', ' + r.zeit.replace(/^0/, '') + ' Uhr' : '';
  if (r.serie) return SERIE[r.serie] + zeit;
  if (!r.datum) return 'ohne Datum';
  const nah = ['heute', 'morgen', 'übermorgen'].find((_, i) => r.datum === tagPlus(i, jetzt));
  return (r.bis ? 'bis ' : '') + (nah ? nah + ' (' + kurzDatum(r.datum) + ')' : kurzDatum(r.datum)) + zeit;
}

/** Fälligkeit einer Aufgabe als kurzer Text für die Liste. */
export function wann(t, jetzt = new Date()) {
  if (!t.faellig) return '';
  const tag = t.faellig.slice(0, 10), zeit = t.faellig.slice(11, 16).replace(/^0/, ''), heute = ymd(jetzt);
  if (tag < heute) return 'seit ' + kurzDatum(tag);
  if (tag === heute) return zeit || 'heute';
  return (tag === tagPlus(1, jetzt) ? 'morgen' : kurzDatum(tag)) + (zeit ? ' ' + zeit : '');
}

/** Neuer Termin: ohne neue Uhrzeit bleibt die bisherige erhalten. */
export function neueFaelligkeit(alt, datum, zeit) {
  const z = zeit || (alt || '').slice(11, 16);
  return datum + (z ? 'T' + z : '');
}

/** Wendet noch nicht bestätigte Befehle auf den letzten bekannten Stand an. */
export function anwenden(aufgaben, befehle) {
  let liste = aufgaben;
  for (const b of befehle) {
    if (b.art === 'neu') liste = [...liste, { id: 'neu:' + b.uuid, inhalt: b.inhalt, notiz: b.notiz || '', faellig: b.faellig || '', serie: !!b.serie, wartet: true }];
    if (b.art === 'erledigt') liste = liste.filter(t => t.id !== b.id);
    if (b.art === 'verschieben') liste = liste.map(t => t.id === b.id ? { ...t, faellig: b.faellig } : t);
  }
  return liste;
}

export function gruppieren(aufgaben, jetzt = new Date()) {
  const heute = ymd(jetzt), morgen = tagPlus(1, jetzt), woche = tagPlus(7, jetzt);
  const g = { ueber: [], heute: [], morgen: [], naechste: [], spaeter: [], ohne: [] };
  for (const t of [...aufgaben].sort((a, b) => a.faellig.localeCompare(b.faellig))) {
    const tag = t.faellig.slice(0, 10);
    (!tag ? g.ohne : tag < heute ? g.ueber : tag === heute ? g.heute : tag === morgen ? g.morgen : tag <= woche ? g.naechste : g.spaeter).push(t);
  }
  return g;
}
