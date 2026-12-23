import test from 'node:test';
import assert from 'node:assert/strict';
import * as l from './logik.js';
const LB = 0.45359237, nah = (a, b, d) => assert.ok(Math.abs(a - b) <= d, `${a} statt ${b}`);

test('Zug stimmt mit den Werten der Herstellerliste überein (648 mm, in Pfund)', () => {
  for (const [art, id, ton, lb] of [['egitarre', 'PL010', 64, 16.2], ['egitarre', 'PL013', 59, 15.4], ['egitarre', 'PL017', 55, 16.6], ['egitarre', 'NW026', 50, 18.4], ['egitarre', 'NW036', 45, 19.5], ['egitarre', 'NW046', 40, 17.5], ['western', 'PB042', 45, 29.9], ['western', 'PB053', 40, 26.0],
    ['klassik', 'J4501', 64, 15.3], ['klassik', 'J4503', 55, 12.1], ['klassik', 'J4504', 50, 15.6], ['klassik', 'J4506', 40, 14.0], ['klassik', 'J4602', 59, 12.0]])
    nah(l.zug(l.saite(art, id).gewicht, 647.7, ton) / LB, lb, 0.06);
});
test('Namen, Stärken und eindeutige Kennungen', () => {
  assert.deepEqual([l.saite('egitarre', 'PL0095').name, l.saite('egitarre', 'PL010').name, l.saite('egitarre', 'PL015').name, l.saite('bass', 'XLB105').name], ['9,5', '10', '15', '105']);
  assert.equal(l.saite('egitarre', 'PL0095').staerke, 9.5);
  for (const a of Object.values(l.ARTEN)) { assert.equal(new Set(a.saiten.map(s => s.id)).size, a.saiten.length); for (const t of a.stimmungen) assert.ok(a.satz.length >= t.toene.length); }
});
test('Gewichte steigen mit der Stärke', () => {
  for (const a of ['egitarre', 'western', 'bass']) for (const blank of [true, false]) { const r = l.ARTEN[a].saiten.filter(s => s.blank === blank); for (let i = 1; i < r.length; i++) assert.ok(r[i].gewicht > r[i - 1].gewicht, r[i].id); }
});
test('Töne', () => { nah(l.frequenz(40), 82.41, 0.01); assert.deepEqual([64, 59, 58, 35].map(l.tonName), ['E', 'H', 'B', 'H']); });
test('Mensur verteilt sich vom Diskant zum Bass', () => {
  assert.deepEqual(l.mensuren(6, 648, 673), [648, 653, 658, 663, 668, 673]);
  assert.deepEqual(l.mensuren(1, 648, 700), [648]);
});
test('Gleiche Vorgabe ergibt wieder denselben Satz', () => {
  for (const art of Object.keys(l.ARTEN)) { const o = l.grundstellung(art); assert.deepEqual(l.wieVergleich(o, l.berechne(o).zeilen.map(z => z.kg)), o.saiten, art); }
});
test('Ganzton tiefer mit gleichem Gefühl braucht dickere Saiten', () => {
  const o = l.grundstellung('egitarre'), v = l.berechne(o).zeilen.map(z => z.kg), d = l.mitStimmung(o, l.ARTEN.egitarre.stimmungen.find(s => s.id === 'd').toene);
  const neu = l.wieVergleich(d, v), r = l.berechne({ ...d, saiten: neu });
  r.zeilen.forEach((z, i) => { nah(z.kg / v[i], 1, 0.09); assert.ok(z.saite.gewicht > l.saite('egitarre', o.saiten[i]).gewicht); });
});
test('Siebensaitig: die Zusatzsaite richtet sich nach der tiefsten', () => {
  const o = l.grundstellung('egitarre'), v = l.berechne(o).zeilen.map(z => z.kg), s = l.mitStimmung(o, l.ARTEN.egitarre.stimmungen.find(x => x.id === '7').toene);
  assert.equal(s.saiten.length, 7); nah(l.berechne({ ...s, saiten: l.wieVergleich(s, v) }).zeilen[6].kg / v[5], 1, 0.06);
});
test('Blanke Saite wird bei Bedarf umwickelt', () => assert.match(l.passende('egitarre', 2, 648, 45, 8), /^NW/));
test('Hohe Töne auf langer Mensur warnen', () => {
  const o = l.grundstellung('egitarre'); assert.ok(l.berechne(o).zeilen.every(z => !z.knapp));
  assert.ok(l.berechne({ ...o, toene: [69, ...o.toene.slice(1)] }).zeilen[0].knapp);
});
test('Gefühl in Worten', () => assert.deepEqual([l.gefuehl(8, 8.2), l.gefuehl(9, 8), l.gefuehl(6, 8), l.gefuehl(6, 0)], ['gleich', '13 % fester', '25 % lockerer', '']));
test('Kaputtes Gespeichertes fällt auf', () => {
  assert.ok(l.gueltig(l.grundstellung('bass')));
  for (const x of [null, {}, { ...l.grundstellung('bass'), saiten: ['X'] }, { ...l.grundstellung('bass'), diskant: 0 }, { ...l.grundstellung('bass'), art: 'x' }]) assert.equal(l.gueltig(x), false);
});
