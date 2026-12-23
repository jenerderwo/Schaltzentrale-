import test from 'node:test';
import assert from 'node:assert/strict';
import * as l from './logik.js';
const nah = (a, b, d = 0.01) => assert.ok(Math.abs(a - b) <= d, `${a} statt ${b}`);

test('Bünde: 12 halbiert, 24 viertelt, bekannte Werte für 25,5 Zoll', () => {
  nah(l.bund(648, 12), 324); nah(l.bund(648, 24), 486); nah(l.bund(647.7, 1), 36.35); nah(l.bund(647.7, 5), 162.48, 0.02);
  const t = l.bundtabelle(650, 22); assert.equal(t.length, 22); nah(t.reduce((n, b) => n + b.vomVorigen, 0), l.bund(650, 22));
});
test('Mensur aus einer Messung', () => {
  const m = l.mensurAus(323.9, 12); nah(m.mensur, 647.8); assert.match(m.nah[0].name, /Fender/);
  nah(l.mensurAus(l.bund(628.7, 7), 7).mensur, 628.7); assert.deepEqual(l.mensurAus(200, 12).nah, []);
  assert.equal(l.mensurAus(NaN, 12), null); assert.equal(l.mensurAus(300, 0), null);
});
test('Sattelkerben: gleiche Luft, Ränder stimmen', () => {
  const s = l.staerkenAus('10 13 17 26 36 46'), k = l.kerben({ breite: 43, randBass: 3.5, randDiskant: 3, staerken: s });
  assert.deepEqual(k.liste.map(x => x.nr), [6, 5, 4, 3, 2, 1]);
  nah(k.liste[0].mitte - k.liste[0].staerke / 2, 3.5, 1e-9); nah(43 - k.liste[5].mitte - k.liste[5].staerke / 2, 3, 1e-9);
  for (let i = 1; i < 6; i++) nah(k.liste[i].mitte - k.liste[i].staerke / 2 - k.liste[i - 1].mitte - k.liste[i - 1].staerke / 2, k.luft, 1e-9);
  assert.equal(l.kerben({ breite: 5, randBass: 3, randDiskant: 3, staerken: s }), null);
});
test('Saitenlage: am 12. Bund doppelt so viel am Steg', () => {
  nah(l.stegAenderung({ ist: 2.4, soll: 1.8 }), -1.2, 1e-9); nah(l.stegAenderung({ ist: 1.5, soll: 2, messBund: 12 }), 1, 1e-9);
  nah(l.stegAenderung({ ist: 2, soll: 1.6, messBund: 17 }), -0.64, 0.01); assert.equal(l.stegAenderung({ ist: NaN, soll: 1 }), null);
});
test('Radius hin und zurück', () => {
  const h = l.hoeheAus(52, 241.3); nah(l.radiusAus(52, h), 241.3, 1e-6); nah(h, 1.405, 0.01);
  assert.equal(l.radiusAus(50, 0), null); assert.equal(l.radiusAus(50, 30), null); assert.equal(l.hoeheAus(50, 20), null);
  assert.equal(l.kegel(254, 305), 356); nah(l.kegel(254, 254), 254);
});
test('Bogen am Steg ist symmetrisch, Mitte liegt am höchsten', () => {
  const b = l.stegBogen(300, 52, 6); nah(b[0], b[5], 1e-9); nah(b[2], b[3], 1e-9); assert.ok(b[0] > b[1] && b[1] > b[2]);
  nah(l.stegBogen(300, 52, 5)[2], 0, 1e-6);
});
test('Halskeil', () => { const k = l.halskeil({ hoch: 2, tasche: 76, bisSteg: 257 }); nah(k.dicke, 0.591); nah(k.winkel, 0.446); assert.equal(l.halskeil({ hoch: 1, tasche: 76, bisSteg: 50 }), null); });
test('Kondensator-Aufdrucke', () => {
  for (const [t, nf] of [['473', 47], ['223K', 22], ['104', 100], ['102', 1], ['.022', 22], ['0,047', 47], ['4n7', 4.7], ['47n', 47], ['680p', 0.68], ['0.1uF', 100], ['0,047 µF', 47], ['22', 0.022]]) nah(l.kondensator(t), nf, 1e-9);
  for (const t of ['', 'abc', '12345']) assert.equal(l.kondensator(t), null);
  assert.equal(l.kapText(47), '47 nF (0,047 µF)'); assert.equal(l.kapText(0.68), '680 pF'); assert.equal(l.kapText(4.7), '4,7 nF');
});
test('Tonabnehmer durch das Poti gemessen', () => { nah(l.tonabnehmer(7.767, 500), 7.889, 0.01); nah(l.parallel(l.tonabnehmer(12, 250), 250), 12, 1e-9); assert.equal(l.tonabnehmer(300, 250), null); nah(l.parallel(500, 500), 250); });
test('Eingaben', () => { assert.deepEqual([l.zahl('0,8'), l.zahl('.5'), l.zahl('-1.2')], [0.8, 0.5, -1.2]); assert.ok(Number.isNaN(l.zahl('x')) && Number.isNaN(l.zahl(''))); assert.equal(l.staerkenAus('10'), null); assert.equal(l.staerkenAus('10-13-17').length, 3); });

test('Kondensator mit Spannung und Code davor', () => {
  for (const [t, nf] of [['2A473J', 47], ['223/400V', 22], ['683K 100V', 68], ['0.047µF 400V', 47], ['400V 104', 100], ['630 V 22n', 22]]) nah(l.kondensator(t), nf, 1e-9);
  assert.equal(l.kondensator('400V'), null);
});
test('Saitenstärken in üblichen Schreibweisen', () => {
  const f = t => l.staerkenAus(t)?.map(x => Math.round(x / 0.0254 * 10) / 10);
  assert.deepEqual(f('10,13,17'), [10, 13, 17]); assert.deepEqual(f('10, 13, 17'), [10, 13, 17]);
  assert.deepEqual(f('.010 .013'), [10, 13]); assert.deepEqual(f('0.0095 0.013'), [9.5, 13]);
  assert.deepEqual(f('9,5 13 17'), [9.5, 13, 17]); assert.equal(f('0 13'), undefined);
});
