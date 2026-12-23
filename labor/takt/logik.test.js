import { test } from 'node:test';
import assert from 'node:assert/strict';
import { VORGABE, begrenze, laufwerk, taktStill, tempoInTakt, tempoWort, tippen } from './logik.js';

test('Schläge liegen genau, auch nach tausend Takten', () => {
  const n = laufwerk({ ...VORGABE, bpm: 97, teilung: 3 }, 10);
  let k; for (let i = 0; i < 12000; i++) k = n();
  assert.equal(k.takt, 999);
  assert.ok(Math.abs(k.zeit - (10 + 11999 * 60 / 97 / 3)) < 1e-6);
  assert.equal(k.neben, true);
  assert.equal(k.schlag, 3);
});
test('Steigern läuft bis zum Ziel und nicht weiter', () => {
  const e = { ...VORGABE, bpm: 80, schritt: 5, alle: 2, ziel: 92 };
  assert.deepEqual([0, 1, 2, 4, 6, 50].map(n => tempoInTakt(e, n)), [80, 80, 85, 90, 92, 92]);
  assert.equal(tempoInTakt({ ...e, ziel: 60 }, 9), 80);
  const n = laufwerk({ ...e, schlaege: 1, alle: 1 }, 0), z = [n(), n(), n()].map(k => k.zeit);
  assert.ok(Math.abs(z[1] - 0.75) < 1e-9 && Math.abs(z[2] - 0.75 - 60 / 85) < 1e-9);
});
test('stille Takte', () => {
  assert.deepEqual([0, 1, 2, 3, 4].map(n => taktStill({ still: 1 }, n)), [false, false, false, true, false]);
  assert.deepEqual([0, 1, 2, 3, 4].map(n => taktStill({ still: 2 }, n)), [false, false, true, true, false]);
  assert.equal(taktStill({ still: 0 }, 3), false);
});
test('Eintippen: mittlerer Abstand, Pause beginnt neu, Grenzen', () => {
  const t = tippen();
  assert.deepEqual([0, 500].map(t), [null, null]);
  assert.equal(t(1000), 120);
  assert.equal(t(1900), 120, 'ein Aussetzer zählt nicht');
  assert.equal(t(9000), null);
  assert.equal(begrenze(5), 20); assert.equal(begrenze(999), 300);
  assert.deepEqual([50, 60, 90, 110, 140, 180, 220].map(tempoWort), ['Largo', 'Adagio', 'Andante', 'Moderato', 'Allegro', 'Presto', 'Prestissimo']);
});
