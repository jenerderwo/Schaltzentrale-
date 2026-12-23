import test from 'node:test';
import assert from 'node:assert/strict';
import * as L from './logik.js';

test('Ablauf aus Text', () => {
  const a = L.leseAblauf('Karten holen\njeden Freitag, 5 Minuten\n- Öffnen: https://a.example/?q={X}\n- ? Was\n- ? Geklappt (ja / nein)\n- ? Wann (Datum)\n- Kopieren: „Hallo {Was}“\n- wenn Geklappt = nein: Alex fragen\n- Aufgabe: {Was} {Wann}\n- Fertig machen\n- Anrufen: tel:0123 12345');
  assert.deepEqual([a.name, a.takt, a.dauer], ['Karten holen', { art: 'woche', tag: 5 }, 5]);
  assert.deepEqual(a.schritte.map(s => s.art), ['link', 'frage', 'wahl', 'datum', 'kopieren', 'hinweis', 'aufgabe', 'hinweis', 'link']);
  assert.deepEqual(a.schritte[2].optionen, ['ja', 'nein']);
  assert.equal(a.schritte.at(-1).url, 'tel:012312345');
  assert.deepEqual(a.fehler, ['„X“ wird benutzt, bevor danach gefragt wurde.']);
});
test('unvollständiger Text sagt, was fehlt', () => {
  assert.equal(L.leseAblauf('').fehler.length, 2);
  assert.equal(L.leseAblauf(undefined).name, '');
  assert.equal(L.leseAblauf('Nur Name').fehler.length, 1);
  assert.deepEqual(L.leseAblauf('N\n- eins').fehler, []);
});
test('Takt lesen und zeigen', () => {
  const t = s => L.taktText(L.leseTakt(s));
  assert.deepEqual(['jeden Freitag, 5 Minuten', 'freitags', 'alle 14 Tage', 'alle 2 Monate', 'jeden Monat', 'täglich', 'jede Woche 3 min', 'bei Bedarf', '', 'alle 5 Tage', 'alle 0 Tage'].map(t),
    ['jeden Freitag, 5 Min.', 'jeden Freitag', 'alle 2 Wochen', 'alle 2 Monate', 'jeden Monat', 'jeden Tag', 'jede Woche, 3 Min.', 'bei Bedarf', 'bei Bedarf', 'alle 5 Tage', 'bei Bedarf']);
});
test('Durchlauf: Bedingungen, Antworten eingesetzt, Links sicher kodiert', () => {
  const a = L.leseAblauf(L.VORLAGEN.find(v => v[0] === 'reservieren')[1]), ja = { Was: 'Bad & Sauna', 'Hat es geklappt': 'ja', 'Für wann': 'Samstag 14 Uhr', Buchungsnummer: 'X7' };
  assert.deepEqual(L.schritteFuer(a).map(s => s.art), ['frage', 'link', 'wahl']);
  assert.equal(L.schritteFuer(a, ja)[1].url, 'https://www.google.com/search?q=Bad%20%26%20Sauna%20reservieren');
  assert.equal(L.schritteFuer(a, ja).length, 5);
  assert.deepEqual(L.aufgabenAus(a, ja), ['Bad & Sauna X7 Samstag 14 Uhr']);
  assert.deepEqual(L.aufgabenAus(a, { Was: 'Bad', 'Hat es geklappt': 'nein' }), ['Bad reservieren morgen']);
});
test('mitgelieferte Abläufe sind fehlerfrei', () => { for (const [id, t] of L.VORLAGEN) assert.deepEqual(L.leseAblauf(t).fehler, [], id); });
test('fällig am Wochentag: bleibt dran, bis erledigt, nie doppelt', () => {
  const fr = { takt: { art: 'woche', tag: 5 } }, f = (heute, z = {}) => L.faellig(fr, z, heute);
  assert.deepEqual(f('2026-12-25'), { dran: true, seit: '2026-12-25', naechstes: '2026-12-25' });
  assert.equal(f('2026-12-28', { zuletzt: '2026-12-18' }).seit, '2026-12-25');
  assert.deepEqual(f('2026-12-28', { zuletzt: '2026-12-26' }), { dran: false, seit: '', naechstes: '2027-01-01' });
  assert.equal(f('2026-12-23', { seit: '2026-12-23' }).dran, false);
});
test('fällig nach Abstand', () => {
  const a = { takt: { art: 'abstand', tage: 30 } };
  assert.equal(L.faellig(a, { zuletzt: '2026-12-01' }, '2026-12-30').dran, false);
  assert.equal(L.faellig(a, { zuletzt: '2026-12-01' }, '2026-12-31').dran, true);
  assert.equal(L.faellig(a, {}, '2026-12-31').dran, true);
  assert.equal(L.faellig({ takt: null }, {}, '2026-12-31').dran, false);
  assert.deepEqual(['2026-12-31', '2026-12-30', '2026-12-28'].map(d => L.seitText(d, '2026-12-31')), ['heute dran', 'seit gestern dran', 'seit 3 Tagen dran']);
});
test('Ein bis zwei Tage früher erledigt zählt mit', () => {
  const a = { takt: { art: 'woche', tag: 5 } }; // Freitag, 01.01.2027
  assert.deepEqual(L.faellig(a, { zuletzt: '2026-12-31' }, '2027-01-01'), { dran: false, seit: '', naechstes: '2027-01-08' });
  assert.equal(L.faellig(a, { zuletzt: '2026-12-31' }, '2026-12-31').naechstes, '2027-01-08');
  assert.equal(L.faellig(a, { zuletzt: '2026-12-29' }, '2027-01-01').dran, true);
  assert.equal(L.faellig(a, { zuletzt: '2026-12-31' }, '2027-01-08').dran, true);
});
test('Aufgaben, die am Handy gehen', () => {
  const g = (inhalt, notiz) => L.amHandy({ inhalt, notiz });
  assert.equal(g('Artikel lesen', 'https://a.example/x').art, 'link');
  assert.deepEqual(g('Praxis anrufen 0123 / 123456'), { art: 'anruf', url: 'tel:0123123456', text: '0123 / 123456 anrufen' });
  assert.equal(g('Praxis anrufen 0123 123456').url, 'tel:0123123456');
  assert.deepEqual(['Anrufen (0123) 1234567', '+49 (0)123 456789 anrufen', 'Praxis anrufen: 0123 45 67 89.', '116 117 anrufen'].map(t => g(t).url), ['tel:01231234567', 'tel:+49123456789', 'tel:0123456789', 'tel:116117']);
  assert.deepEqual(['anrufen wegen Rechnung 20261234', 'Alex anrufen', 'anrufen am 01.02.2027', 'anrufen 2027-01-02'].map(t => g(t).url), ['', '', '', '']);
  assert.equal(g('Therme reservieren').url, 'https://www.google.com/search?q=Therme%20reservieren');
  assert.equal(g('Hals schleifen'), null);
  assert.equal(g('Am 24.12. um 18:30 anrufen').url, '');
});
test('sofort: Überfälliges zuerst, Späteres nicht', () => {
  const A = (id, faellig) => ({ id, inhalt: 'Karten buchen', faellig });
  assert.deepEqual(L.sofort([A('ohne', ''), A('morgen', '2026-12-24'), A('heute', '2026-12-23T10:00'), A('alt', '2026-12-01')], '2026-12-23').map(x => x.aufgabe.id), ['alt', 'heute', 'ohne']);
  assert.deepEqual(L.sofort(undefined, '2026-12-23'), []);
});
