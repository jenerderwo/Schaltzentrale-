import test from 'node:test';
import assert from 'node:assert/strict';
import { anwenden } from '../logik/befehle.js';
import { gruppieren, neueFaelligkeit, wann, wannText } from '../logik/aufgaben.js';
const H = new Date(2026, 11, 14, 9, 0); // Montag
const A = (id, faellig = '') => ({ id, inhalt: id, notiz: '', faellig, serie: false });

test('gruppiert nach Tagen, nichts geht verloren', () => {
  const alle = [A('o'), A('s', '2027-02-01'), A('w', '2026-12-21'), A('m', '2026-12-15T08:00'), A('h', '2026-12-14'), A('u', '2026-12-01')];
  const g = gruppieren(alle, H);
  assert.deepEqual(Object.values(g).map(l => l.map(t => t.id).join()), ['u', 'h', 'm', 'w', 's', 'o']);
});
test('Verschieben behält die Uhrzeit, außer es wird eine neue genannt', () => {
  assert.equal(neueFaelligkeit('2026-12-14T19:00', '2026-12-15', null), '2026-12-15T19:00');
  assert.equal(neueFaelligkeit('2026-12-14T19:00', '2026-12-15', '08:00'), '2026-12-15T08:00');
  assert.equal(neueFaelligkeit('', '2026-12-15', null), '2026-12-15');
});
test('wartende Befehle wirken auf die Anzeige, nicht auf den Stand', () => {
  const stand = { aufgaben: [A('a', '2026-12-14'), A('b')] };
  const r = anwenden(stand, [{ art: 'erledigt', id: 'a' }, { art: 'verschieben', id: 'b', faellig: '2026-12-16' }, { art: 'neu', uuid: 'x', inhalt: 'Neu' }]).aufgaben;
  assert.deepEqual(r.map(t => [t.id, t.faellig]), [['b', '2026-12-16'], ['neu:x', '']]);
  assert.equal(stand.aufgaben.length, 2);
  assert.equal(stand.aufgaben[1].faellig, '');
});
test('Texte', () => {
  assert.equal(wann(A('a', '2026-12-14T08:30'), H), '8:30');
  assert.equal(wann(A('a', '2026-12-13'), H), 'seit So 13.12.');
  assert.equal(wannText({ datum: '2026-12-15', zeit: '19:00' }, H), 'morgen (Di 15.12.), 19:00 Uhr');
  assert.equal(wannText({ serie: 'every monday', zeit: '19:00' }, H), 'jeden Montag, 19:00 Uhr');
  assert.equal(wannText({ datum: '2026-12-30', bis: true }, H), 'bis Mi 30.12.');
});
