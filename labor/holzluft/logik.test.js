import test from 'node:test';
import assert from 'node:assert/strict';
import * as l from './logik.js';
const nah = (a, b, d) => assert.ok(Math.abs(a - b) <= d, `${a} statt ${b}`);
test('Holzfeuchte trifft die Tabelle des Wood Handbook bei 21,1 °C', () => {
  for (const [luft, soll] of [[30, 6.2], [40, 7.7], [50, 9.2], [60, 11.0], [70, 13.1]]) nah(l.holzfeuchte(21.1, luft), soll, 0.1);
  nah(l.holzfeuchte(60, 55), 8.4, 0.1); assert.equal(l.holzfeuchte(NaN, 50), null); assert.equal(l.holzfeuchte(20, 120), null);
});
test('Bewegung einer Decke', () => {
  nah(l.bewegung('sitka', 380, 9.2, 6.2), -1.69, 0.01); assert.ok(Math.abs(l.bewegung('sitka', 380, 9, 6, true)) > Math.abs(l.bewegung('sitka', 380, 9, 6)));
  assert.equal(Math.abs(l.bewegung('zeder', 380, 8, 8)), 0);
});
test('Kalte Außenluft wird drinnen trocken', () => {
  nah(l.drinnen(0, 80, 20), 22.4, 0.5); nah(l.drinnen(20, 50, 20), 50, 1e-9); assert.equal(l.drinnen(30, 90, 10), 100);
  nah(l.wasser(20, 50), 8.65, 0.05); nah(l.taupunkt(20, 50), 9.26, 0.05);
});
test('Dieselbe Wassermenge vor und nach dem Erwärmen', () => nah(l.wasser(20, l.drinnen(2, 85, 20)), l.wasser(2, 85), 1e-9));
test('Urteil ohne Lücken', () => { const r = []; for (let x = 5; x <= 95; x += 0.5) r.push(l.urteil(x).kurz); assert.deepEqual([...new Set(r)], ['Zu trocken', 'Eher trocken', 'Gut zum Leimen', 'Eher feucht', 'Zu feucht']); });
test('Vorhersage in Tage umformen', () => {
  const time = [], t = [], h = [];
  for (const tag of ['2027-01-10', '2027-01-11', '2027-01-12']) for (let s = 0; s < 24; s++) { time.push(`${tag}T${String(s).padStart(2, '0')}:00`); t.push(0); h.push(s === 12 ? null : 80); }
  const r = l.tageAus({ hourly: { time, temperature_2m: t, relative_humidity_2m: h } }, 20, '2027-01-11');
  assert.deepEqual(r.map(x => x.tag), ['2027-01-11', '2027-01-12']); nah(r[0].innen, 22.4, 0.5);
  for (const x of [null, {}, { hourly: {} }]) assert.deepEqual(l.tageAus(x, 20, '2027-01-11'), []);
});
test('Eigene Messungen verschieben die Schätzung', () => { assert.equal(l.versatz([]), 0); assert.equal(l.versatz([{ geschaetzt: 25, gemessen: 35 }, { geschaetzt: 30, gemessen: 36 }, { geschaetzt: NaN, gemessen: 3 }]), 8); });
test('Texte', () => { assert.equal(l.de(-0.01), '0'); assert.equal(l.tagName('2027-01-12', '2027-01-11'), 'Morgen'); assert.equal(l.tagName('2027-01-14', '2027-01-11'), 'Do'); });
