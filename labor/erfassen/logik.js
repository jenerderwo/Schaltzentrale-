// Macht aus Gesprochenem (oder schnell Getipptem) Text, den parse.js versteht, und teilt mehrere Aufgaben auf.
// Tests: logik.test.js
import { parse, p2, TAGE, ymd } from '../../logik/parse.js';

const KURZ = ['So', 'Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa'];
const EINER = ['null', 'eins', 'zwei', 'drei', 'vier', 'fünf', 'sechs', 'sieben', 'acht', 'neun', 'zehn', 'elf', 'zwölf', 'dreizehn', 'vierzehn', 'fünfzehn', 'sechzehn', 'siebzehn', 'achtzehn', 'neunzehn'];
const ZEHNER = { zwanzig: 20, dreißig: 30, vierzig: 40, fünfzig: 50 };
const ZAHL = { ein: 1, eine: 1, einem: 1, einer: 1 };
EINER.forEach((w, i) => { ZAHL[w] = i; });
for (const [z, n] of Object.entries(ZEHNER)) {
  ZAHL[z] = n;
  EINER.slice(1, 10).forEach((e, i) => { ZAHL[(e === 'eins' ? 'ein' : e) + 'und' + z] = n + i + 1; });
}
const ORDNUNG = { ersten: 1, dritten: 3, siebten: 7, achten: 8 };
for (const [w, n] of Object.entries(ZAHL)) if (n > 1 && n < 32 && !Object.values(ORDNUNG).includes(n)) ORDNUNG[w + (n < 20 ? 'ten' : 'sten')] = n;
const oder = o => Object.keys(o).sort((a, b) => b.length - a.length).join('|');
const Z = `(\\d{1,2}|${oder(ZAHL)})`;
const zahl = w => /^\d/.test(w) ? +w : ZAHL[w.toLowerCase()];
const VOR = '(?:(?:um|ab|gegen|vor|nach|bis|spätestens)(?: um)? )';
const uhr = min => { const m = (min + 1440) % 1440; return `um ${p2(Math.floor(m / 60))}:${p2(m % 60)}`; };
const MONAT = 'januar|februar|märz|april|mai|juni|juli|august|september|oktober|november|dezember';
const re = (muster, art = 'gi') => new RegExp(`(?<![\\p{L}\\p{N}])(?:${muster})(?![\\p{L}\\p{N}])`, art + 'u');

/** Uhrzeiten und Daten in Worten → Ziffern. „viertel acht“ ist 7:15, „dreiviertel acht“ 7:45 (süddeutscher Sprachgebrauch). */
export function normalisiere(text, jetzt) {
  let s = String(text || '').replace(/\s+/g, ' ').trim();
  const r = (muster, f) => { s = s.replace(re(muster), (...a) => { const neu = f(...a); return neu === null ? a[0] : neu; }); };
  const spaeter = min => { const d = new Date(jetzt.getTime() + min * 60000); return `${ymd(d) === ymd(jetzt) ? 'heute' : 'morgen'} ${uhr(d.getHours() * 60 + d.getMinutes())}`; };
  // Von jetzt an gerechnet
  r('in (?:einer )?halben stunde', () => spaeter(30));
  r('in (?:einer )?dreiviertelstunde', () => spaeter(45));
  r('in (?:einer )?viertelstunde', () => spaeter(15));
  r('in (?:einer|1) stunde', () => spaeter(60));
  r('in (?:anderthalb|eineinhalb) stunden', () => spaeter(90));
  r(`in ${Z} (stunden|minuten|min)`, (_, n, e) => spaeter(zahl(n) * (/^s/i.test(e) ? 60 : 1)));
  // „Fr 15 Uhr“, „Mo früh“: Kürzel nur groß geschrieben und nur vor einer Zeitangabe, sonst wäre „So geht das“ ein Sonntag
  s = s.replace(/(?<![\p{L}\p{N}])(Mo|Di|Mi|Do|Fr|Sa|So)\.?(?= (?:\d{1,2}[:. ]|um |ab |gegen |halb |viertel |früh|morgens|mittags?|nachmittags?|vormittags?|abends?)|$)/gu, k => TAGE[KURZ.indexOf(k.replace('.', ''))]);
  // Uhrzeiten
  // „um zwei“ meint den Nachmittag, außer es steht früh, morgens, vormittags oder nachts dabei.
  const nachts = re('nachts?').test(s), frueh = nachts || re('früh|frueh|morgens|vormittags?').test(s);
  const stunde = w => { const n = zahl(w); return !(n >= 0 && n <= 24) ? null : n >= 1 && n <= 5 && !frueh ? n + 12 : n; };
  const mit = (muster, versatz) => r(`${VOR}?${muster} ${Z}(?: uhr)?`, (_, ...a) => { const h = stunde(a.at(-3)); return h === null || h === 0 ? null : uhr(h * 60 + versatz(a)); });
  mit(`${Z} (vor|nach) halb`, a => -30 + (/^v/i.test(a[1]) ? -1 : 1) * zahl(a[0]));
  mit('halb', () => -30);
  mit('viertel (vor|nach)', a => /^v/i.test(a[0]) ? -15 : 15);
  mit('dreiviertel', () => -15);
  mit('viertel', () => -45);
  for (const muster of [`(?:um |ab |gegen )${Z}(?: minuten)? (vor|nach) ${Z}(?: uhr)?`, `${Z}(?: minuten)? (vor|nach) ${Z} uhr`]) r(muster, (_, m, w, h) => stunde(h) === null ? null : uhr(stunde(h) * 60 + (/^v/i.test(w) ? -1 : 1) * zahl(m)));
  r(`${VOR}?${Z} uhr ${Z}`, (_, h, m) => stunde(h) === null || zahl(m) < 5 || zahl(m) > 59 ? null : uhr(stunde(h) * 60 + zahl(m)));
  r(`${VOR}?${Z} uhr`, (_, h) => stunde(h) === null ? null : zahl(h) === 24 ? 'um 23:59' : uhr(stunde(h) * 60)); // 24 Uhr gehört noch zum selben Tag
  r(`(?:um|gegen) (${oder(ZAHL)}|[1-5])(?![:.]\\d)`, (g, h) => /^eine?[mr]?$/i.test(h) || stunde(h) === null || stunde(h) > 24 ? null : uhr(stunde(h) * 60));
  // parse.js liest „nachts“ als 22 Uhr und zählt 12 Stunden dazu; steht die Uhrzeit schon da, stört das Wort.
  if (nachts && /um 0[1-5]:/.test(s)) s = s.replace(re('nachts'), ' ');
  // Tage
  r(`in (${oder(ZAHL)}) (tagen?|wochen?)`, (_, n, e) => `in ${zahl(n)} ${e}`);
  r(`(?:am |den )?(${oder(ORDNUNG)}) (${MONAT})`, (_, t, m) => `am ${ORDNUNG[t.toLowerCase()]}. ${m}`);
  r(`(?:am |den )?(${oder(ORDNUNG)}) (${oder(ORDNUNG)})`, (_, t, m) => ORDNUNG[m.toLowerCase()] > 12 ? null : `am ${ORDNUNG[t.toLowerCase()]}.${ORDNUNG[m.toLowerCase()]}.`);
  // „8:30 Uhr am Abend“ bleibt, wie parse.js es kennt
  return s.replace(/\s+/g, ' ').trim();
}

const VORSPANN = /^(?:(?:ähm?|also|okay|ok|bitte|und|dann|noch|außerdem)[,\s]+)*(?:ich (?:muss|soll|will|möchte|sollte)(?: noch)? |wir müssen(?: noch)? )?/i;
/** Füllwörter weg, „erinnere mich morgen an den Zahnarzt“ → „morgen Zahnarzt“ */
export function entruempeln(text) {
  let s = text.trim().replace(/^(?:(?:ähm?|also|okay|ok|bitte)[,\s]+)+/i, '');
  if (/^erinnere? mich\b/i.test(s)) s = s.replace(/^erinnere? mich\s*(?:bitte\s*)?/i, '').replace(/(^|\s)daran[,\s]*/i, '$1').replace(/(^|\s)an (?:(?:den|die|das|dem|meine[nr]?|unsere[nr]?) )?/i, '$1');
  else s = s.replace(VORSPANN, '');
  return s.replace(/^[,.\s]+|[,.\s]+$/g, '');
}

// Getrennt wird nur an eindeutigen Stellen. „und“ allein trennt nie („Brot und Butter“).
const TRENNER = /\n+|;|\s*,?\s*(?<![\p{L}])(?:nächste aufgabe|neue aufgabe|und außerdem|außerdem|und dann(?: noch)?)(?![\p{L}])[:,]?\s*|(?<=\p{L}{4})[.!]\s+(?=\p{L})/giu;

/** Gesprochenes → Liste erkannter Aufgaben im Format von parse.js, dazu der Text, aus dem sie entstanden sind */
export function aufgabenAus(text, jetzt) {
  return String(text || '').split(TRENNER).map(t => entruempeln(t || '')).filter(Boolean)
    .map(t => ({ text: t, ...parse(normalisiere(t, jetzt), jetzt) })).filter(a => a.titel);
}

// ---------- Aus anderen Apps geteilt ----------
/** Android-Apps füllen die Felder verschieden: Der Link steckt meist im Text, der Titel oft doppelt. */
export function geteilt({ titel, text, link }) {
  const sauber = s => String(s || '').replace(/\s+/g, ' ').trim();
  const gefunden = /https?:\/\/[^\s<>"]+/.exec(link || '') || /https?:\/\/[^\s<>"]+/.exec(text || '') || /https?:\/\/[^\s<>"]+/.exec(titel || '');
  const adresse = gefunden ? gefunden[0].replace(/[.,;:!?)\]]+$/, '') : '';
  const ohne = s => sauber(String(s || '').replace(/https?:\/\/[^\s<>"]+/g, ' ')).replace(/[\s(\[:–-]+$/, '');
  const t = ohne(titel), x = ohne(text);
  const inhalt = !t ? x : !x || x.includes(t) || t.includes(x) || x.length > 120 ? t : `${t}: ${x}`;
  let seite = '';
  try { seite = new URL(adresse).hostname.replace(/^www\./, ''); } catch { /* kein Link */ }
  return { inhalt: (inhalt || (seite && `Ansehen: ${seite}`)).slice(0, 200), link: adresse };
}
