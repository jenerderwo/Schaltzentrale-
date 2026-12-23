import test from 'node:test';
import assert from 'node:assert/strict';
import * as l from './logik.js';
const nah = (a, b, d) => assert.ok(Math.abs(a - b) <= d, `${a} statt ${b}`);
let saat = 7; const zufall = () => (saat = saat * 16807 % 2147483647) / 2147483647 - 0.5;
/** Nachgestellter Klopfton: abklingende Töne und Rauschen */
const klopf = (toene, rate = 48000, n = 32768, rauschen = 0.01) => Float32Array.from({ length: n }, (_, i) => toene.reduce((s, [hz, laut, kling]) => s + laut * Math.sin(2 * Math.PI * hz * i / rate) * Math.exp(-i / rate / kling), 0) + rauschen * zufall());

test('Fourier stimmt mit der direkten Rechnung überein', () => {
  const n = 64, x = Float64Array.from({ length: n }, zufall), re = x.slice(), im = new Float64Array(n); l.fft(re, im);
  for (let k = 0; k < n; k++) { let a = 0, b = 0; for (let i = 0; i < n; i++) { a += x[i] * Math.cos(2 * Math.PI * k * i / n); b -= x[i] * Math.sin(2 * Math.PI * k * i / n); } nah(re[k], a, 1e-9); nah(im[k], b, 1e-9); }
});
test('Findet Töne auf 1 Hz genau, auch bei anderer Abtastrate', () => {
  for (const rate of [44100, 48000]) for (const f of [58.3, 97.7, 183.4, 412.9]) nah(l.spitzen(l.spektrum(klopf([[f, 0.3, 0.2]], rate), rate))[0].hz, f, 1);
});
test('Mehrere Töne, lautester zuerst, Rauschen zählt nicht', () => {
  const s = l.spitzen(l.spektrum(klopf([[95, 0.2, 0.25], [210, 0.4, 0.25], [330, 0.1, 0.25]]), 48000));
  assert.equal(s.length, 3); nah(s[0].hz, 210, 1); nah(s[1].hz, 95, 1); assert.equal(s[0].anteil, 1);
});
test('Stille und zu kurze Aufnahmen stürzen nicht ab', () => { assert.deepEqual(l.spitzen(l.spektrum(new Float32Array(4096), 48000)), []); assert.deepEqual(l.spitzen(l.spektrum(new Float32Array(3), 48000)), []); assert.equal(l.lautstaerke(new Float32Array(0)), 0); });
test('Töne benennen', () => { assert.deepEqual(l.ton(440), { name: 'A4', cent: 0 }); assert.equal(l.tonText(82.41), 'E2'); assert.equal(l.tonText(100), 'G2 +35'); assert.equal(l.ton(246.94).name, 'H3'); });
test('Brettwerte: hin und zurück mit einer angenommenen Fichtendecke', () => {
  // E = 11 GPa, 420 kg/m³ → 5118 m/s
  const c = Math.sqrt(11e9 / 420), b = { laenge: 550, breite: 200, dicke: 4, gewicht: 0.55 * 0.2 * 0.004 * 420 * 1000 }, laengs = 22.3733 / (2 * Math.PI) * 0.004 / 0.55 ** 2 / Math.sqrt(12) * c;
  const r = l.brettwerte({ ...b, laengs });
  nah(r.dichte, 420, 1e-6); nah(r.laengs.steif, 11, 0.02); nah(r.laengs.tempo, 5118, 5); nah(r.abstrahlung, 12.2, 0.1); assert.equal(r.quer, null);
  const [von, bis] = l.erwartet(b, 'laengs'); assert.ok(laengs > von && laengs < bis);
  assert.equal(l.brettwerte({ ...b, dicke: NaN }), null);
});
test('Passender Ton im erwarteten Bereich', () => { const s = [{ hz: 210 }, { hz: 72 }, { hz: 66 }]; assert.equal(l.passend(s, [50, 90]).hz, 72); assert.equal(l.passend(s, [10, 20]), null); assert.equal(l.passend(s, null), null); });
test('Gleiche Steifigkeit', () => {
  const a = { dichte: 400, laengs: { steif: 10 } }, b = { dichte: 400, laengs: { steif: 20 } }, g = l.gleichSteif(a, 2.5, b);
  nah(g.dicke, 2.5 / 2 ** (1 / 3), 1e-9); nah(g.gewicht, 0.794, 0.001); nah(l.gleichSteif(a, 2.5, a).dicke, 2.5, 1e-9); assert.equal(l.gleichSteif(a, 2.5, { dichte: 1 }), null);
});
test('Mittelwert und Eingaben', () => { assert.equal(l.mitte([3, 1, 2]), 2); assert.equal(l.mitte([1, 2]), 1.5); assert.equal(l.mitte([]), null); assert.equal(l.zahl('2,8'), 2.8); assert.ok(Number.isNaN(l.zahl('-1'))); });
