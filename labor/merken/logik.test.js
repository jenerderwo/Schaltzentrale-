import test from 'node:test';
import assert from 'node:assert/strict';
import { ersetzt, lange, lese, nachfrage, satz, suche } from './logik.js';
const f = t => { const r = lese(t); return [r.art, r.ding, r.wer || r.wo || '']; };
test('Sätze verstehen', () => {
  assert.deepEqual(f('Akkuschrauber an Alex verliehen'), ['verliehen', 'Akkuschrauber', 'Alex']);
  assert.deepEqual(f('Ich habe das Zelt an Mia ausgeliehen.'), ['verliehen', 'Zelt', 'Mia']);
  assert.deepEqual(f('alex hat meinen Bohrer'), ['verliehen', 'Bohrer', 'Alex']);
  assert.deepEqual(f('von Kim das Buch über Leim geliehen'), ['geliehen', 'Buch über Leim', 'Kim']);
  assert.deepEqual(f('Leiter von Kim ausgeliehen'), ['geliehen', 'Leiter', 'Kim']);
  assert.deepEqual(f('Der Reisepass liegt in der blauen Kiste'), ['ort', 'Reisepass', 'in der blauen Kiste']);
  assert.deepEqual(f('Ersatzschlüssel sind bei Alex'), ['ort', 'Ersatzschlüssel', 'bei Alex']);
  assert.deepEqual(f('Schuhgröße Mia 38'), ['notiz', 'Schuhgröße Mia 38', '']);
  assert.deepEqual(f('Der Lack ist gelb'), ['notiz', 'Der Lack ist gelb', '']);
  assert.equal(lese('  '), null);
  assert.equal(satz(lese('Bohrer an Alex verliehen')), 'Bohrer: hat Alex');
});
const E = (t, seit = '2026-12-01') => ({ id: t, seit, ...lese(t) });
const alle = [E('Reisepass liegt in der blauen Kiste'), E('Bohrer an Alex verliehen', '2026-10-01'), E('Kistenöffner liegt im Keller'), E('Schuhgröße Mia 38')];
test('Fragen beantworten', () => {
  const s = q => suche(alle, q).map(e => e.ding);
  assert.deepEqual(s('Wo ist der Reisepass?'), ['Reisepass']);
  assert.deepEqual(s('pass'), ['Reisepass']);
  assert.deepEqual(s('Resepass'), ['Reisepass']);
  assert.deepEqual(s('kiste'), ['Kistenöffner', 'Reisepass']);
  assert.deepEqual(s('wer hat den Bohrer'), ['Bohrer']);
  assert.deepEqual(s('was hat Alex'), ['Bohrer']);
  assert.deepEqual(s('schuhgroesse'), ['Schuhgröße Mia 38']);
  assert.deepEqual(s('Hubschrauber'), []);
  assert.equal(s('').length, 4);
  assert.equal(s('').at(-1), 'Bohrer');
});
test('neuer Ort ersetzt den alten, Verliehenes nicht den Ort', () => {
  assert.equal(ersetzt(alle, lese('Reisepass ist im Rucksack')).ding, 'Reisepass');
  assert.equal(ersetzt(alle, lese('Reisepass an Mia verliehen')), null);
  assert.equal(ersetzt(alle, lese('Schuhgröße Mia 38')), null);
});
test('nach einem Monat nachfragen', () => {
  assert.deepEqual(lange(alle, '2026-12-23').map(nachfrage), ['Alex nach Bohrer fragen']);
  assert.equal(nachfrage(lese('Leiter von Kim geliehen')), 'Leiter an Kim zurückgeben');
});
