import { test } from 'node:test';
import assert from 'node:assert/strict';
import { STIMMUNGEN, cent, glaetter, hzVon, lautstaerke, naechsterTon, naechsteSaite, oktavreinheit, reinheitText, ruhigerTon, tonhoehe, tonName } from './logik.js';

/** Klang wie eine gezupfte Saite: Obertöne, leicht gespreizt, abklingend, mit Rauschen */
function saite(hz, { rate = 48000, n = 4096, steif = 0, rauschen = 0, grundton = 1, start = 0 } = {}) {
  let z = 7; const zufall = () => (z = (z * 16807) % 2147483647) / 2147483647 - 0.5;
  return Float32Array.from({ length: n }, (_, i) => {
    const t = (i + start) / rate; let s = 0;
    for (let k = 1; k <= 8 && k * hz < rate / 2; k++) s += (k === 1 ? grundton : 1 / k) * Math.exp(-t * k) * Math.sin(2 * Math.PI * hz * k * Math.sqrt(1 + steif * k * k) * t + k);
    return 0.2 * s + rauschen * zufall();
  });
}
test('trifft alle Saiten aller Stimmungen auf weniger als 1 Cent', () => {
  for (const s of STIMMUNGEN) for (const ton of s.toene) for (const rate of [44100, 48000]) for (const daneben of [-37, 0, 22]) {
    const hz = hzVon(ton) * 2 ** (daneben / 1200), m = tonhoehe(saite(hz, { rate }), rate);
    assert.ok(m && Math.abs(cent(m, hz)) < 1, `${s.name} ${tonName(ton)} ${rate} ${daneben}: ${m && cent(m, hz)}`);
  }
});
test('hält Rauschen, schwachen Grundton und Steifigkeit aus', () => {
  for (const ton of STIMMUNGEN[0].toene) {
    const hz = hzVon(ton), m = tonhoehe(saite(hz, { rauschen: 0.04, grundton: 0.15, steif: 0.00005 }), 48000);
    assert.ok(m && Math.abs(cent(m, hz)) < 3, `${ton}: ${m && cent(m, hz)}`);
  }
});
test('kein Ton bei Stille und Rauschen', () => {
  assert.equal(tonhoehe(new Float32Array(4096), 48000), null);
  assert.equal(tonhoehe(saite(100, { rauschen: 1, n: 4096 }).map((v, i) => Math.sin(i * i * 0.37) * 0.3), 48000), null);
  assert.equal(lautstaerke(new Float32Array(8)), 0);
});
test('Tonnamen, Kammerton, nächste Saite', () => {
  assert.deepEqual([40, 45, 58, 59, 51].map(tonName), ['E', 'A', 'B', 'H', 'Es']);
  assert.equal(naechsterTon(440).ton, 69);
  assert.ok(Math.abs(naechsterTon(442, 442).cent) < 1e-9);
  assert.equal(naechsteSaite(84, STIMMUNGEN[0].toene).i, 0);
  assert.equal(naechsteSaite(1000, STIMMUNGEN[0].toene), null);
});
test('Glätter nimmt Ausreißer weg und springt beim Saitenwechsel', () => {
  const g = glaetter();
  [110, 110.1, 109.9].forEach(g);
  assert.ok(Math.abs(g(112) - 110.05) < 0.1);
  assert.equal(g(146.8), 146.8);
  assert.equal(g(null), null);
});
test('ruhiger Ton: überspringt den Anschlag, liefert einmal, braucht dann einen neuen Anschlag', () => {
  const m = ruhigerTon(220);
  const lauf = (hz, n, laut = 0.1) => { let r = null; for (let i = 0; i < n; i++) r = m.gib(hz * (i < 5 ? 1.004 : 1), laut) ?? r; return r; };
  assert.equal(lauf(220.1, 30), 220.1);
  assert.equal(lauf(221, 30), null);
  m.neu();
  assert.equal(lauf(221, 30), null, 'klingt noch nach');
  for (let i = 0; i < 4; i++) m.gib(null, 0);
  assert.equal(lauf(221, 30), 221);
  m.neu();
  assert.equal(lauf(222, 30, 0.5), 222, 'lauter Anschlag ohne Pause');
  m.neu(); for (let i = 0; i < 4; i++) m.gib(null, 0);
  assert.equal(lauf(110, 30), null, 'fremder Ton');
});
test('Oktavreinheit: Verschiebung stellt die Oktave wieder her', () => {
  const L = 648, r = 2 ** (6 / 1200), o = oktavreinheit(220, 220 * r, L);
  assert.ok(Math.abs(o.cent - 6) < 1e-9);
  assert.ok(Math.abs(r * (L + o.mm) / (L + 2 * o.mm) - 1) < 1e-12);
  assert.ok(o.mm > 2.2 && o.mm < 2.3);
  assert.ok(oktavreinheit(220, 219.5, L).mm < 0);
  assert.match(reinheitText(o), /^6,0 Cent zu hoch.* 2,3 mm nach hinten/);
  assert.match(reinheitText(oktavreinheit(220, 219.5, L)), /zu tief.*nach vorn/);
  assert.match(reinheitText(oktavreinheit(220, 220, L)), /^Sauber, nur 0,0/);
});
