import test from 'node:test';
import assert from 'node:assert/strict';
import { erinnern, beobachtungen, jeTag, leseWerte, schreibeWerte, verlauf, vergleich, wochentage, zusammen } from './logik.js';
import { tagPlus } from '../../logik/aufgaben.js';
const H = new Date(2026, 11, 14, 9);
test('liest die Schreibweise der Tabelle, Unsinn fällt weg', () => {
  assert.deepEqual(leseWerte('Schlaf 7,5 · Stimmung 6 · Energie 10'), { schlaf: 7.5, stimmung: 6, energie: 10 });
  assert.deepEqual(leseWerte('Schlaf 0 · Stimmung 11 · Energie –'), {}); assert.deepEqual(leseWerte(null), {});
});
test('schreiben und lesen ergibt dasselbe', () => {
  assert.equal(schreibeWerte('morgens', { schlaf: 7, stimmung: 6, energie: 5 }), 'Schlaf 7 · Stimmung 6 · Energie 5');
  assert.equal(schreibeWerte('abends', { stimmung: 6, belastung: 3, schlaf: 9 }), 'Stimmung 6 · Belastung 3');
  assert.equal(schreibeWerte('morgens', leseWerte('Schlaf 7,5')), 'Schlaf 7,5');
  assert.equal(schreibeWerte('morgens', { stimmung: 4 }), 'Stimmung 4');
});
test('je Tag: Stimmung gemittelt, fremde Zeilen übergangen, sortiert', () => {
  const t = jeTag([['2026-12-13', 'abends', 'Stimmung 8 · Belastung 2'], ['2026-12-12', 'morgens', 'Schlaf 5'], ['2026-12-13', 'morgens', 'Stimmung 6'], ['Datum', 'Art', 'Werte'], ['2026-12-13', 'mittags', 'Schlaf 9']]);
  assert.deepEqual(t.map(x => [x.datum, x.schlaf, x.stimmung, x.belastung]), [['2026-12-12', 5, null, null], ['2026-12-13', null, 7, 2]]);
});
test('Verlauf hat Lücken statt Nullen, Vergleich erst ab 5 Werten je Seite', () => {
  const tage = jeTag(Array.from({ length: 14 }, (_, i) => [tagPlus(-i, H), 'morgens', `Schlaf ${i < 7 ? 8 : 6}`]));
  assert.deepEqual(vergleich(tage, 'schlaf', 7, H), { mittel: 8, n: 7, abstand: 2 });
  assert.equal(vergleich(tage.slice(-9), 'schlaf', 7, H).abstand, null);
  assert.deepEqual(verlauf([], 'schlaf', 3, H).map(x => x.wert), [null, null, null]);
  assert.deepEqual(vergleich([], 'schlaf', 7, H), { mittel: null, n: 0, abstand: null });
});
test('Wochentage beginnen am Montag und brauchen 3 Werte', () => {
  const w = wochentage(jeTag([0, 7, 14, 1].map(i => [tagPlus(-i, H), 'morgens', 'Schlaf 6'])), 'schlaf');
  assert.deepEqual([w[0], w[6]], [{ mittel: 6, n: 3 }, { mittel: null, n: 1 }]);
});
test('Beobachtung nur bei deutlichem Unterschied und genug Tagen', () => {
  const reihe = (n, f) => jeTag(Array.from({ length: n }, (_, i) => [tagPlus(-i, H), 'morgens', f(i)]));
  const b = beobachtungen(reihe(30, i => i % 2 ? `Schlaf 8 · Energie ${7 + i % 3 % 2}` : `Schlaf 4 · Energie ${4 + i % 3 % 2}`));
  assert.equal(b.length, 1); assert.deepEqual([b[0].a, b[0].b, b[0].nHoch, b[0].nTief], ['schlaf', 'energie', 15, 15]);
  assert.deepEqual(beobachtungen(reihe(10, i => i % 2 ? 'Schlaf 8 · Energie 9' : 'Schlaf 4 · Energie 2')), []);
  assert.deepEqual(beobachtungen(reihe(30, () => 'Schlaf 7 · Energie 7')), []);
});
test('Zufall wird selten gemeldet', () => {
  let z = 7; const zufall = () => (z = z * 16807 % 2147483647) / 2147483647;
  let gemeldet = 0;
  for (let k = 0; k < 200; k++) gemeldet += beobachtungen(jeTag(Array.from({ length: 60 }, (_, i) => [tagPlus(-i, H), 'morgens', `Schlaf ${1 + Math.floor(zufall() * 10)} · Energie ${1 + Math.floor(zufall() * 10)}`]))).length;
  assert.ok(gemeldet <= 8, `${gemeldet} von 200`);
});
test('Tabelle und Gerät zusammen: das Gerät ergänzt, was die Tabelle nicht hat', () => {
  assert.deepEqual(zusammen([['2026-12-13', 'morgens', 'Schlaf 5']], [['2026-12-13', 'morgens', 'Schlaf 7'], ['2026-12-14', 'morgens', 'Schlaf 8']]).length, 2);
  assert.equal(zusammen([['2026-12-13', 'morgens', 'Schlaf 5']], [['2026-12-13', 'morgens', 'Schlaf 7']])[0][2], 'Schlaf 7');
});
test('Erinnert morgens und spät abends, dazwischen nicht', () => assert.deepEqual([7, 12, 17, 20, 23].map(h => erinnern(new Date(2026, 0, 1, h))), [true, false, false, true, true]));
