import test from 'node:test';
import assert from 'node:assert/strict';
import { imWeg, kurz, lage, liegenGeblieben, pruefe, verlegt, ziele } from './logik.js';
const P = { von: '2027-08-03', bis: '2027-08-08' }, A = (id, faellig, m) => ({ id, faellig, ...m });
test('Lage über die Zeit', () => {
  assert.equal(lage(null, '', '2027-07-29'), 'aus');
  assert.deepEqual(['2027-08-02', '2027-08-03', '2027-08-08', '2027-08-09', '2027-08-15', '2027-08-16'].map(h => lage(P, '', h)), ['geplant', 'faellig', 'faellig', 'zurueck', 'zurueck', 'aus']);
  assert.deepEqual(['2027-08-08', '2027-08-09'].map(h => lage(P, '2027-08-08', h)), ['an', 'zurueck']);
  assert.equal(lage(null, '2027-08-08', '2027-08-05'), 'an');
});
test('Zeitraum prüfen', () => {
  const h = '2027-07-29';
  assert.equal(pruefe(P.von, P.bis, h), ''); assert.equal(pruefe(h, h, h), '');
  assert.match(pruefe('', P.bis, h), /Trag/); assert.match(pruefe(P.bis, P.von, h), /vor dem ersten/); assert.match(pruefe('2027-07-01', '2027-07-28', h), /vorbei/); assert.match(pruefe(h, '2027-12-01', h), /60/);
});
test('Aufgaben im Urlaub, Grenzen eingeschlossen', () => {
  const l = [A('nach', '2027-08-09'), A('ende', '2027-08-08T19:00'), A('anfang', '2027-08-03'), A('vor', '2027-08-02'), A('ohne', ''), A('neu', '2027-08-04', { wartet: true })];
  assert.deepEqual(imWeg(l, P).map(a => a.id), ['anfang', 'ende']);
  assert.deepEqual(imWeg(undefined, P), []);
  assert.deepEqual(liegenGeblieben(l, P, '2027-08-10').map(a => a.id), ['anfang', 'ende', 'nach']);
});
test('Verlegen', () => {
  assert.equal(verlegt(A('a', '2027-08-04T19:00'), '2027-08-09'), '2027-08-09T19:00');
  assert.deepEqual(ziele(P, '2027-07-29').map(z => z.tag), ['2027-08-02', '2027-08-09']);
  assert.deepEqual(ziele(P, '2027-08-03').map(z => z.text), ['Danach']);
  assert.equal(kurz('2027-08-03'), 'Di 03.08.');
});
