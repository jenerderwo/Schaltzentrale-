import test from 'node:test';
import assert from 'node:assert/strict';
import { alsText, anteil, endeAus, fuerKarte, strecken, wegeZurAuswahl } from './logik.js';
const T0 = new Date(2027, 0, 5, 7, 10, 30).getTime();
const M = (min, i = 0, von = 'A', nach = 'B') => ({ von, nach, start: T0 + i * 864e5, ende: T0 + i * 864e5 + min * 60000 });
const S = (wegzeit, mehr = {}) => ({ von: 'A', nach: 'B', beginn: '', wegzeit, ...mehr });

test('Anteil nimmt eine echte Messung', () => {
  assert.equal(anteil([30, 32, 34, 36, 60], .8), 36);
  assert.equal(anteil([42], .8), 42);
});
test('Vorschlag erst ab drei Messungen und nur bei deutlicher Abweichung', () => {
  const v = (werte, geplant) => strecken(werte.map((x, i) => M(x, i)), geplant ? [S(geplant)] : [])[0].vorschlag;
  assert.equal(v([38, 39], 30), 0);
  assert.equal(v([36, 38, 39], 30), 40);
  assert.equal(v([28, 29, 30], 30), 0);
  assert.equal(v([20, 21, 22], 30), 0);  // 25 statt 30 ist gewollter Puffer
  assert.equal(v([20, 21, 22], 40), 25);
  assert.equal(v([36, 38, 39], 0), 40);
});
test('Mitte, Spanne, Standardweg ohne Uhrzeit geht vor', () => {
  const s = strecken([30, 34, 50].map((x, i) => M(x, i)), [S(99, { beginn: '08:00' }), S(35)])[0];
  assert.deepEqual([s.mitte, s.kurz, s.lang, s.geplant, s.zahl], [34, 30, 50, 35, 3]);
});
test('Unsinnige Messungen zählen nicht, Strecken bleiben getrennt, neueste zuerst', () => {
  const l = strecken([M(30), M(-5, 1), M(700, 2), M(20, 3, 'B', 'A')]);
  assert.deepEqual(l.map(s => [s.name, s.zahl]), [['B → A', 1], ['A → B', 1]]);
  assert.deepEqual(strecken([]), []);
});
test('Nachgetragene Ankunft: gleiche Minute, später, nach Mitternacht, Unsinn', () => {
  assert.equal(endeAus(T0, '07:40'), new Date(2027, 0, 5, 7, 40).getTime());
  assert.equal(endeAus(T0, '07:10'), T0 + 60000);
  assert.equal(new Date(endeAus(T0, '00:20')).getDate(), 6);
  assert.equal(endeAus(T0, ''), null);
});
test('Auswahl: der zeitlich nächste Weg zuerst', () => {
  const t = (titel, von, bis, text = '') => ({ id: titel, titel, beginn: '2027-01-05T' + von, ende: '2027-01-05T' + bis, ganztags: false, ort: titel, text, farbe: '' });
  const d = { termine: [t('Amt', '09:00', '10:00', '[Weg] ab 8:20 · 30 Min'), t('Markt', '12:00', '13:00')] };
  const wahl = jetzt => { const w = wegeZurAuswahl(d, '2027-01-05', jetzt)[0]; return `${w.von}→${w.nach} ${w.um} ${w.geplant}`; };
  assert.equal(wahl(500), 'Zuhause→Amt 500 30');
  assert.equal(wahl(690), 'Amt→Markt 690 0');
  assert.equal(wahl(1000), 'Markt→Zuhause 780 0');
  assert.equal(wegeZurAuswahl(d, '2027-01-05', 500, ['Zuhause → Amt'])[0].von, 'Amt');
  const karte = (jetzt, gemessen) => fuerKarte(wegeZurAuswahl(d, '2027-01-05', jetzt, gemessen), jetzt)?.von;
  assert.deepEqual([karte(500), karte(840), karte(841), karte(700, ['Amt → Markt'])], ['Zuhause', 'Markt', undefined, 'Markt']);
  assert.deepEqual(wegeZurAuswahl({}, '2027-01-05', 1), []);
});
test('Sicherung als Text', () => assert.equal(alsText([M(30, 0, 'A;1')]), 'Datum;Start;Minuten;Von;Nach\n2027-01-05;07:10;30;A,1;B'));
