import test from 'node:test';
import assert from 'node:assert/strict';
import { alter, liegtAn, ruhigsterTag, ziele } from './logik.js';
const A = (id, faellig = '', mehr) => ({ id, inhalt: id, faellig, ...mehr });
const V = new Date(2026, 11, 14, 9), N = new Date(2026, 11, 14, 20); // Montag früh und abends
const alle = [A('ohne'), A('heute', '2026-12-14'), A('alt', '2026-12-01'), A('neu', '2026-12-13'), A('später', '2026-12-20'), A('w', '', { wartet: true })];
test('Reihenfolge, Heutiges erst abends', () => {
  assert.deepEqual(liegtAn(alle, V).map(t => t.id), ['alt', 'neu', 'ohne']);
  assert.deepEqual(liegtAn(alle, N).map(t => t.id), ['alt', 'neu', 'heute', 'ohne']);
  assert.deepEqual(liegtAn([A('kommt', '2026-12-14T21:00'), A('vorbei', '2026-12-14T17:00')], N).map(t => t.id), ['vorbei']);
  assert.deepEqual(liegtAn(undefined, V), []);
});
test('ruhigster Tag: der früheste mit den wenigsten', () => assert.deepEqual(ruhigsterTag([A('x', '2026-12-15'), A('y', '2026-12-16T10:00')], V), { datum: '2026-12-17', zahl: 0 }));
test('vier Ziele, keines doppelt, keines am bisherigen Tag', () => {
  for (const jetzt of [V, N, new Date(2026, 11, 18, 20), new Date(2026, 11, 19, 9), new Date(2026, 11, 20, 9)]) for (const t of alle) {
    const z = ziele(t, alle, jetzt).map(x => x.datum);
    assert.equal(z.length, 4); assert.equal(new Set(z).size, 4); assert.ok(!z.includes(t.faellig.slice(0, 10)));
  }
  assert.equal(ziele(A('x'), [], N)[0].text, 'Morgen');
});
test('Alter in Worten', () => assert.deepEqual([A('a'), A('a', '2026-12-13'), A('a', '2026-12-04T10:00'), A('a', '2026-12-14')].map(t => alter(t, V)), ['ohne Datum', 'seit gestern offen', 'seit 10 Tagen offen', 'für heute geplant']));
