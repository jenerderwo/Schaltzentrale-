import test from 'node:test';
import assert from 'node:assert/strict';
import { aufgabenAus, entruempeln, geteilt, normalisiere } from './logik.js';
const H = new Date(2026, 11, 14, 9, 0); // Montag
const k = t => aufgabenAus(t, H).map(a => [a.titel, a.datum, a.zeit]);
const eine = (t, ...soll) => test(t, () => assert.deepEqual(k(t), [soll]));
eine('morgen um halb acht Zug nehmen', 'Zug nehmen', '2026-12-15', '07:30');
eine('Freitag viertel nach drei Paket abholen', 'Paket abholen', '2026-12-18', '03:15');
eine('morgen viertel vor neun Zahnarzt', 'Zahnarzt', '2026-12-15', '08:45');
eine('morgen dreiviertel acht losfahren', 'Losfahren', '2026-12-15', '07:45');
eine('morgen viertel acht losfahren', 'Losfahren', '2026-12-15', '07:15');
eine('morgen fünf vor halb neun Bus', 'Bus', '2026-12-15', '08:25');
eine('morgen um zehn nach acht Bus', 'Bus', '2026-12-15', '08:10');
eine('Montag Abend um acht essen mit Alex', 'Essen mit Alex', '2026-12-21', '20:00');
eine('morgen achtzehn Uhr dreißig Probe', 'Probe', '2026-12-15', '18:30');
eine('heute um einundzwanzig Uhr Müll', 'Müll', '2026-12-14', '21:00');
eine('in einer halben Stunde Ofen aus', 'Ofen aus', '2026-12-14', '09:30');
eine('in zwanzig Minuten Tee', 'Tee', '2026-12-14', '09:20');
eine('in zwei Wochen Reifen wechseln', 'Reifen wechseln', '2026-12-28', null);
eine('am dritten Januar Steuer', 'Steuer', '2027-01-03', null);
eine('am vierundzwanzigsten Dezember kochen', 'Kochen', '2026-12-24', null);
eine('Erinnere mich morgen an den Zahnarzt', 'Zahnarzt', '2026-12-15', null);
eine('Erinner mich bitte daran, morgen Milch zu kaufen', 'Milch zu kaufen', '2026-12-15', null);
eine('Ähm, ich muss noch Leim kaufen', 'Leim kaufen', null, null);
eine('Fr 15 Uhr Leim holen', 'Leim holen', '2026-12-18', '15:00');
eine('Leim holen Mi', 'Leim holen', '2026-12-16', null);
eine('So geht das nicht', 'So geht das nicht', null, null);
// Was keine Uhrzeit ist, bleibt stehen
eine('drei Äpfel und zwei Birnen kaufen', 'Drei Äpfel und zwei Birnen kaufen', null, null);
eine('um ein Angebot bitten', 'Ein Angebot bitten', null, null);
eine('Halbe Stunde lesen', 'Halbe Stunde lesen', null, null);
eine('Kapitel acht lesen', 'Kapitel acht lesen', null, null);
eine('Viertel Pfund Kaffee kaufen', 'Viertel Pfund Kaffee kaufen', null, null);
test('mehrere Aufgaben auf einmal, „und“ allein trennt nicht', () => {
  assert.deepEqual(k('Morgen Brot und Butter kaufen, außerdem Freitag Alex anrufen und dann noch Leim bestellen'), [['Brot und Butter kaufen', '2026-12-15', null], ['Alex anrufen', '2026-12-18', null], ['Leim bestellen', null, null]]);
  assert.equal(k('Milch kaufen\nBrot kaufen\n\n').length, 2);
  assert.equal(k('Milch kaufen. Danach lesen').length, 2);
  assert.equal(k('Am 24.12. um 18.30 Uhr essen').length, 1);
  assert.equal(k('Dr. Muster anrufen').length, 1);
});
test('über Mitternacht und leer', () => {
  assert.equal(normalisiere('in einer Stunde Bett', new Date(2026, 11, 14, 23, 30)), 'morgen um 00:30 Bett');
  assert.deepEqual(k(''), []); assert.deepEqual(k('  \n ; '), []); assert.equal(entruempeln('bitte'), 'bitte');
});
test('Geteiltes: Link im Text, doppelter Titel, nur Link', () => {
  assert.deepEqual(geteilt({ titel: 'Hobel', text: 'Hobel https://shop.example.com/x?a=1' }), { inhalt: 'Hobel', link: 'https://shop.example.com/x?a=1' });
  assert.deepEqual(geteilt({ text: 'Schau mal (https://example.com/a).' }), { inhalt: 'Schau mal', link: 'https://example.com/a' });
  assert.deepEqual(geteilt({ link: 'https://www.example.com/a' }), { inhalt: 'Ansehen: example.com', link: 'https://www.example.com/a' });
  assert.deepEqual(geteilt({}), { inhalt: '', link: '' });
});
