import test from 'node:test';
import assert from 'node:assert/strict';
import * as l from './logik.js';
const J = new Date(2027, 0, 11, 15, 40, 20).getTime(), MIN = 60000;
test('Dauer lesen', () => {
  assert.deepEqual(['45', '45 min', '1,5 h', '2 Std', '1:30', '1 h 20', '2 Tage', '1 std 5 min', '3 Stunden'].map(l.minuten), [45, 45, 90, 120, 90, 80, 2880, 65, 180]);
  for (const x of ['', 'x', '0', '-5', '1:75', '99 Tage']) assert.equal(l.minuten(x), null, x);
});
test('Dauer schreiben', () => assert.deepEqual([0, 59, 60, 95, 1440, 1500, 2880].map(l.dauerText), ['0 Min.', '59 Min.', '1 Std.', '1 Std. 35 Min.', '1 Tag', '1 Tag 1 Std.', '2 Tage']));
test('Die eigene Schreibweise lässt sich wieder lesen', () => { for (const m of [5, 60, 95, 1440, 1500, 4320]) assert.equal(l.minuten(l.dauerText(m)), m); });
test('Jede Vorlage läuft vorwärts', () => { for (const v of l.VORLAGEN) for (let i = 1; i < v.stufen.length; i++) assert.ok(v.stufen[i][1] > v.stufen[i - 1][1]); });
test('Ablauf einer Uhr über zwei Stufen', () => {
  let u = l.starte('a', ' Steg ', [['Zwingen ab', 60], ['Belastbar', 1440]], J);
  assert.equal(u.was, 'Steg');
  let x = l.lage(u, J + 30 * MIN); assert.equal(x.erreicht, false); assert.equal(x.anteil, 0.5); assert.equal(l.restText(x), 'noch 30 Min.');
  x = l.lage(u, J + 59.5 * MIN); assert.equal(l.restText(x), 'gleich');
  x = l.lage(u, J + 60 * MIN); assert.ok(x.erreicht); assert.equal(l.restText(x), 'jetzt'); assert.equal(l.restText(l.lage(u, J + 75 * MIN)), 'seit 15 Min.');
  u = { ...u, gesehen: 1 }; x = l.lage(u, J + 60 * MIN); assert.equal(x.stufe.name, 'Belastbar'); assert.equal(x.anteil, 0); assert.ok(x.letzte);
  assert.ok(l.lage({ ...u, gesehen: 2 }, J).fertig);
});
test('Reihenfolge nach Ende, Erledigtes fällt weg', () => {
  const u = (id, min, gesehen = 0) => ({ ...l.starte(id, id, [['x', min]], J), gesehen });
  assert.deepEqual(l.sortiert([u('b', 90), u('a', 5), u('c', 1, 1)], J).map(x => x.id), ['a', 'b']);
});
test('Uhrzeiten und Todoist-Zeitpunkt', () => {
  assert.equal(l.uhrText(J, J), '15:40'); assert.equal(l.uhrText(J + 1440 * MIN, J), 'morgen 15:40'); assert.equal(l.uhrText(J + 2880 * MIN, J), 'Mi 15:40'); assert.equal(l.uhrText(J + 10 * 1440 * MIN, J), 'Do 21.1. 15:40');
  assert.equal(l.faellig(J), '2027-01-11T15:41'); assert.equal(l.faellig(new Date(2027, 0, 11, 23, 59, 30).getTime()), '2027-01-12T00:00');
});
test('Kaputtes Gespeichertes fällt auf', () => { assert.ok(l.brauchbar(l.starte('a', 'b', [['x', 1]], J))); for (const x of [null, {}, { id: 'a', was: 'b', stufen: [{}], start: 1, gesehen: 0 }]) assert.equal(l.brauchbar(x), false); });
