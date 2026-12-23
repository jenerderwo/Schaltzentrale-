// Geführte Erledigungen („Digital Chores“). Ein Ablauf ist einfacher Text, den David selbst schreiben kann:
//   Etwas reservieren                     ← Name
//   jeden Freitag, 5 Minuten              ← freiwillig: wann und wie lange
//   - Seite öffnen: https://…             ← Link wird ein Knopf
//   - Kopieren: Text für die andere App   ← Knopf zum Kopieren
//   - ? Was                               ← Frage, die Antwort heißt danach {Was}
//   - ? Hat es geklappt (ja / nein)       ← Auswahl
//   - ? Wann (Datum)                      ← Freitext mit Datum
//   - wenn Hat es geklappt = nein: …      ← Schritt nur in diesem Fall
//   - Aufgabe: {Was} {Wann}               ← wird am Ende zum Anlegen angeboten
//   - alles andere                        ← Hinweis zum Abhaken
import { parse } from '../../logik/parse.js';
import { plusTage, tageZwischen, wochentag } from './tage.js';

export const TAGE = ['sonntag', 'montag', 'dienstag', 'mittwoch', 'donnerstag', 'freitag', 'samstag'];
const LINK = /(https?:\/\/[^\s<>"„“]+|tel:\+?[\d ]+\d)/;

export function leseTakt(zeile) {
  const t = String(zeile || '').toLowerCase(), r = { takt: null, dauer: null };
  const m = /(\d+)\s*min/.exec(t); if (m) r.dauer = +m[1];
  const tag = TAGE.findIndex(x => new RegExp(`(jeden |immer |^)${x}s?\\b`).test(t));
  const n = /alle (\d+) (tag|woche|monat)/.exec(t);
  if (tag >= 0) r.takt = { art: 'woche', tag };
  else if (n) r.takt = { art: 'abstand', tage: +n[1] * { tag: 1, woche: 7, monat: 30 }[n[2]] };
  else if (/jeden tag|täglich/.test(t)) r.takt = { art: 'abstand', tage: 1 };
  else if (/jede woche|wöchentlich/.test(t)) r.takt = { art: 'abstand', tage: 7 };
  else if (/jeden monat|monatlich/.test(t)) r.takt = { art: 'abstand', tage: 30 };
  if (r.takt?.tage === 0) r.takt = null;
  return r;
}
export function taktText({ takt, dauer }) {
  const w = !takt ? 'bei Bedarf' : takt.art === 'woche' ? `jeden ${TAGE[takt.tag][0].toUpperCase()}${TAGE[takt.tag].slice(1)}` : takt.tage === 1 ? 'jeden Tag' : takt.tage % 30 === 0 ? (takt.tage === 30 ? 'jeden Monat' : `alle ${takt.tage / 30} Monate`) : takt.tage % 7 === 0 ? (takt.tage === 7 ? 'jede Woche' : `alle ${takt.tage / 7} Wochen`) : `alle ${takt.tage} Tage`;
  return w + (dauer ? `, ${dauer} Min.` : '');
}
function leseSchritt(zeile) {
  let t = zeile.trim(), wenn = null, m = /^wenn (.+?)\s*=\s*(.+?):\s*(.+)$/i.exec(t);
  if (m) { wenn = { frage: m[1].trim(), ist: m[2].trim() }; t = m[3].trim(); }
  const s = o => ({ ...o, ...(wenn ? { wenn } : {}) });
  if (t.startsWith('?')) {
    t = t.slice(1).trim();
    m = /^(.*?)\s*\(([^)]*)\)\s*$/.exec(t);
    if (m && /\//.test(m[2])) return s({ art: 'wahl', text: m[1], optionen: m[2].split('/').map(x => x.trim()).filter(Boolean) });
    if (m && /^datum$/i.test(m[2].trim())) return s({ art: 'datum', text: m[1] });
    return s({ art: 'frage', text: t });
  }
  if ((m = /^kopieren:\s*(.+)$/i.exec(t))) return s({ art: 'kopieren', text: 'Kopieren', inhalt: m[1].replace(/^[„"]|[“"]$/g, '') });
  if ((m = /^aufgabe:\s*(.+)$/i.exec(t))) return s({ art: 'aufgabe', text: m[1] });
  if ((m = LINK.exec(t))) return s({ art: 'link', url: m[1].replace(/^tel:.*$/, x => x.replace(/ /g, '')), text: t.replace(m[1], '').replace(/[:\s]+$/, '').trim() || 'Öffnen' });
  return s({ art: 'hinweis', text: t });
}
/** Text → { name, takt, dauer, schritte, fehler: [Sätze] } */
export function leseAblauf(text) {
  const z = String(text || '').split('\n').map(x => x.trim()).filter(Boolean), r = { name: z[0]?.replace(/^[-•]\s*/, '') || '', takt: null, dauer: null, schritte: [], fehler: [] };
  if (z[1] && !/^[-•]/.test(z[1])) Object.assign(r, leseTakt(z.splice(1, 1)[0]));
  r.schritte = z.slice(1).map(x => leseSchritt(x.replace(/^[-•]\s*/, ''))).filter(s => s.text);
  if (!r.name) r.fehler.push('In die erste Zeile gehört ein Name.');
  if (!r.schritte.length) r.fehler.push('Es fehlt noch mindestens ein Schritt. Jeder Schritt ist eine eigene Zeile mit - davor.');
  const fragen = new Set();
  for (const s of r.schritte) {
    for (const x of [...(s.wenn ? [s.wenn.frage] : []), ...[...`${s.text} ${s.url || ''} ${s.inhalt || ''}`.matchAll(/\{([^}]+)\}/g)].map(m => m[1])]) if (!fragen.has(x.trim().toLowerCase())) r.fehler.push(`„${x.trim()}“ wird benutzt, bevor danach gefragt wurde.`);
    if (['frage', 'wahl', 'datum'].includes(s.art)) fragen.add(s.text.toLowerCase());
  }
  return r;
}

// ---------- Durchlauf ----------
const antwort = (antworten, frage) => antworten[Object.keys(antworten).find(k => k.toLowerCase() === frage.trim().toLowerCase())] ?? '';
export const setzeEin = (text, antworten, kodiert) => String(text).replace(/\{([^}]+)\}/g, (_, f) => { const a = antwort(antworten, f); return kodiert ? encodeURIComponent(a) : a; }).replace(/ {2,}/g, ' ').trim();
/** Schritte, die bei diesen Antworten dran sind, mit eingesetzten Antworten; Aufgaben kommen am Schluss */
export function schritteFuer(ablauf, antworten = {}) {
  return ablauf.schritte.filter(s => s.art !== 'aufgabe' && (!s.wenn || antwort(antworten, s.wenn.frage).toLowerCase() === s.wenn.ist.toLowerCase()))
    .map(s => ({ ...s, frage: s.text, text: setzeEin(s.text, antworten), ...(s.url ? { url: setzeEin(s.url, antworten, true) } : {}), ...(s.inhalt ? { inhalt: setzeEin(s.inhalt, antworten) } : {}) }));
}
export const aufgabenAus = (ablauf, antworten = {}) => ablauf.schritte.filter(s => s.art === 'aufgabe' && (!s.wenn || antwort(antworten, s.wenn.frage).toLowerCase() === s.wenn.ist.toLowerCase())).map(s => setzeEin(s.text, antworten)).filter(Boolean);

// ---------- Fälligkeit ----------
const FRUEHER = 2; // So viele Tage vor dem Wochentag zählt „erledigt“ schon für diesen.
/** Wann war der Ablauf zuletzt dran? zuletzt: Tag der letzten Erledigung, seit: Tag des Anlegens → { dran, seit, naechstes } */
export function faellig({ takt }, { zuletzt = '', seit = '' }, heute) {
  if (!takt) return { dran: false, seit: '', naechstes: '' };
  if (takt.art === 'woche') {
    const letzter = plusTage(heute, -((wochentag(heute) - takt.tag + 7) % 7)), 
      getan = tag => zuletzt && plusTage(tag, -FRUEHER) <= zuletzt, dran = !getan(letzter) && letzter >= seit, kommt = plusTage(letzter, 7);
    return { dran, seit: dran ? letzter : '', naechstes: dran ? letzter : getan(kommt) ? plusTage(kommt, 7) : kommt };
  }
  const ab = zuletzt ? plusTage(zuletzt, takt.tage) : seit || heute;
  return { dran: ab <= heute, seit: ab <= heute ? ab : '', naechstes: ab };
}
export const sortiertNachFaelligkeit = (l, heute) => [...l].sort((a, b) => (b.f.dran - a.f.dran) || (a.f.naechstes || '9').localeCompare(b.f.naechstes || '9') || a.name.localeCompare(b.name));
export const seitText = (seit, heute) => { const n = tageZwischen(seit, heute); return n <= 0 ? 'heute dran' : n === 1 ? 'seit gestern dran' : `seit ${n} Tagen dran`; };

// ---------- Aufgaben, die sofort am Handy gehen ----------
// Vorwahl mit 0 (auch in Klammern) oder +49, sonst ist eine lange Zahl eher eine Rechnungsnummer. Ausnahme: 116 117.
const NUMMER = /(?<![\d.,:-])((?:\(0\d{1,4}\)|0\d{1,4}|\+\d{1,3}(?:\s?\(0\))?\s?\d{2,4})(?:\s?[/-]\s?|\s)?\d{2,}(?:[\s-]?\d{2,})*|116\s?117)(?!\d|[.,:]\d)/;
function nummer(text) {
  const n = NUMMER.exec(text)?.[1].trim(), wahl = n?.replace(/(\+\d+\s?)\(0\)/, '$1').replace(/[^\d+]/g, '');
  return wahl?.length >= 6 ? { text: n, wahl } : null;
}
/** Todoist-Aufgabe → { art: 'link'|'anruf'|'suche', url, text } oder null, wenn sie nicht nach Handy klingt */
export function amHandy(aufgabe) {
  const t = `${aufgabe.inhalt} ${aufgabe.notiz || ''}`, link = /https?:\/\/[^\s<>"()\]]+/.exec(t);
  if (link) return { art: 'link', url: link[0], text: 'Link öffnen' };
  if (/\b(anrufen|telefonieren|zurückrufen)\b/i.test(t)) { const n = nummer(t); return { art: 'anruf', url: n ? 'tel:' + n.wahl : '', text: n ? n.text + ' anrufen' : 'Telefon' }; }
  if (/\b(reservieren|buchen|heraussuchen|raussuchen|herausfinden|rausfinden|nachschauen|nachschlagen|recherchieren|informieren|googeln|bestellen|öffnungszeiten)\b/i.test(t)) return { art: 'suche', url: 'https://www.google.com/search?q=' + encodeURIComponent(aufgabe.inhalt.replace(/https?:\S+/g, '').trim()), text: 'Danach suchen' };
  return null;
}
/** Überfällige, heutige und undatierte Aufgaben, höchstens max */
export const sofort = (aufgaben, heute, max = 6) => (aufgaben || []).filter(a => !a.wartet && (!a.faellig || a.faellig.slice(0, 10) <= heute)).map(a => ({ aufgabe: a, tun: amHandy(a) })).filter(x => x.tun)
  .sort((a, b) => (a.aufgabe.faellig || '9').localeCompare(b.aufgabe.faellig || '9')).slice(0, max);

/** Antwort auf eine Datumsfrage: verstanden? */
export const verstehtDatum = (text, jetzt) => { const r = parse(text, jetzt); return r.datum ? { datum: r.datum, zeit: r.zeit } : null; };

// ---------- Mitgelieferte Abläufe ----------
export const VORLAGEN = [
  ['stundenplan', `Stundenplan übertragen
jeden Freitag, 5 Minuten
- WebUntis öffnen und anmelden: https://webuntis.com
- Kommende Woche wählen und als PDF speichern
- Kopieren: Untis-Import
- Claude öffnen, PDF anhängen, den kopierten Text einfügen und senden: https://claude.ai/new
- ? Ist alles im Kalender (ja / nein)
- wenn Ist alles im Kalender = nein: Aufgabe: Stundenplan im Kalender prüfen morgen Abend`],
  ['reservieren', `Etwas reservieren
bei Bedarf, 5 Minuten
- ? Was
- Danach suchen: https://www.google.com/search?q={Was}%20reservieren
- ? Hat es geklappt (ja / nein)
- wenn Hat es geklappt = ja: ? Für wann (Datum)
- wenn Hat es geklappt = ja: ? Buchungsnummer
- wenn Hat es geklappt = ja: Aufgabe: {Was} {Buchungsnummer} {Für wann}
- wenn Hat es geklappt = nein: Aufgabe: {Was} reservieren morgen`],
  ['herausfinden', `Etwas herausfinden
bei Bedarf, 10 Minuten
- ? Was willst du wissen
- Danach suchen: https://www.google.com/search?q={Was willst du wissen}
- ? Antwort`],
  ['handy', `Handy aufräumen
bei Bedarf, 10 Minuten
- Doppelte und verwackelte Fotos löschen: https://photos.google.com
- Ordner „Downloads“ durchsehen
- Apps löschen, die du seit Monaten nicht geöffnet hast
- App-Updates starten: https://play.google.com/store`]
];
export const morgen = heute => plusTage(heute, 1);
