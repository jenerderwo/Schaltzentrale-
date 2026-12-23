import test from 'node:test';
import assert from 'node:assert/strict';
import { fast, glatt, songs, suche, unterwegs, verzeichnis } from './logik.js';
const H = new Date(2026, 11, 14, 9);
const stand = {
  aufgaben: [{ id: 'a', inhalt: 'Müller anrufen', faellig: '2026-12-18', notiz: '' }, { id: 'b', inhalt: 'Saiten bestellen', faellig: '2026-12-10', notiz: 'für die Gitarre' }, { id: 'c', inhalt: 'Regal', faellig: '', notiz: '' }, { id: 'w', inhalt: 'Wartet', faellig: '', wartet: true }],
  termine: [{ id: 't', titel: 'Zahnarzt', beginn: '2026-12-15T10:00', ende: '2026-12-15T11:00', ort: 'Praxis, Musterstadt', ganztags: false }],
  kacheln: { uebersicht: [{ gruppe: 'Musik', kacheln: [{ name: 'Stimmgerät', info: 'Gitarre stimmen', url: 'https://example.com' }, { name: 'Böse', info: '', url: 'javascript:alert(1)' }] }] },
  hinweise: [{ text: 'Paket kommt' }], radio: { songs: [['Titel', 'Künstler', 'Spotify-Kennung'], ['Lied', 'Band', 'spotify:track:abc'], ['Kaputt', 'X', '']] }
};
const v = verzeichnis(stand, H), titel = f => suche(v, f).map(e => e.titel);
test('Umlaute in allen Schreibweisen', () => { for (const f of ['müller', 'mueller', 'muller', 'MÜLL']) assert.deepEqual(titel(f), ['Müller anrufen'], f); });
test('alle Wörter müssen passen, Titel zählt mehr als Notiz', () => {
  assert.deepEqual(titel('saiten gitarre'), ['Saiten bestellen']);
  assert.deepEqual(titel('saiten zahnarzt'), []);
  assert.deepEqual(new Set(titel('gitarre')), new Set(['Stimmgerät', 'Saiten bestellen']));
});
test('findet nach Tag', () => {
  assert.deepEqual(titel('freitag'), ['Müller anrufen']); assert.deepEqual(titel('morgen'), ['Zahnarzt']);
  assert.deepEqual(titel('überfällig'), ['Saiten bestellen']); assert.deepEqual(titel('ohne datum'), ['Regal', 'Wartet']); assert.deepEqual(titel('18.12.'), ['Müller anrufen']);
});
test('ein Vertipper wird verziehen, kurze Wörter bleiben genau', () => {
  assert.deepEqual(titel('zahnartz'), ['Zahnarzt']); assert.deepEqual(titel('bestelen'), ['Saiten bestellen']); assert.deepEqual(titel('ragl'), []);
  assert.ok(fast('abc', 'acb') && fast('abc', 'ab') && !fast('abc', 'xyz'));
});
test('leer, Sonderzeichen, fehlende Daten', () => {
  assert.deepEqual(titel(''), []); assert.deepEqual(titel('!?'), []); assert.deepEqual(verzeichnis({}, H), []); assert.equal(glatt(null), '');
});
test('keine unsicheren Adressen, Songs nur mit Kennung, Wartendes ist als solches erkennbar', () => {
  assert.ok(!v.some(e => e.titel === 'Böse'));
  assert.match(v.find(e => e.wartet).sub, /^wird gespeichert/); assert.ok(unterwegs(stand.aufgaben, 'wartet') && !unterwegs(stand.aufgaben, 'Regal') && !unterwegs(undefined, 'x'));
  assert.deepEqual(songs(stand.radio.songs).map(s => s.ziel), ['https://open.spotify.com/track/abc']);
  assert.deepEqual(songs([]), []);
});
