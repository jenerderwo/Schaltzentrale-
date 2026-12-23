import test from 'node:test';
import assert from 'node:assert/strict';
import { dingeAus, geradeDran, haken, istGepackt, ohneRegel, packliste, regelnAus, tagJetzt } from './logik.js';
const T = (titel, von, ort = '') => ({ titel, ort, beginn: '2026-12-15T' + von, ende: '2026-12-15T23:00', ganztags: false });
const regeln = [{ wenn: 'Probe', dinge: ['Gitarre', 'Kabel'] }, { wenn: 'schule', dinge: ['Laptop', 'kabel'] }, { wenn: '', dinge: ['Schlüssel'] }];
test('jedes Ding einmal, mit Grund; Ort zählt mit', () => {
  assert.deepEqual(packliste(regeln, [T('Probe', '19:30'), T('Unterricht', '08:00', 'Schule')], '2026-12-15'), [
    { ding: 'Schlüssel', wofuer: [] }, { ding: 'Laptop', wofuer: ['Unterricht 8:00'] }, { ding: 'kabel', wofuer: ['Unterricht 8:00', 'Probe 19:30'] }, { ding: 'Gitarre', wofuer: ['Probe 19:30'] }]);
});
test('Ausfälle, andere Tage, nichts da', () => {
  assert.deepEqual(packliste(regeln, [T('Fällt aus: Probe', '19:30')], '2026-12-15').map(x => x.ding), ['Schlüssel']);
  assert.deepEqual(packliste(regeln.slice(0, 1), [T('Probe', '19:30')], '2026-12-16'), []);
  assert.deepEqual(packliste(undefined, undefined, '2026-12-16'), []);
  assert.equal(packliste(regeln.slice(0, 1), [{ titel: 'Probenwochenende', ort: '', ganztags: true, beginn: '2026-12-14', ende: '2026-12-16' }], '2026-12-14')[0].wofuer[0], 'Probenwochenende');
});
test('bis mittags heute, danach morgen', () => assert.deepEqual([tagJetzt(new Date(2026, 11, 14, 7)), tagJetzt(new Date(2026, 11, 14, 12))], ['2026-12-14', '2026-12-15']));
test('Haken gelten nur für den Tag', () => {
  let h = haken(null, 'x', 'Laptop'); assert.ok(istGepackt(h, 'x', 'laptop')); assert.ok(!istGepackt(h, 'y', 'laptop'));
  h = haken(h, 'x', 'Laptop'); assert.ok(!istGepackt(h, 'x', 'laptop')); assert.deepEqual(haken(haken(null, 'x', 'a'), 'y', 'b').dinge, ['b']);
});
test('Dinge aus Text, Vorschläge ohne Regel', () => {
  assert.deepEqual(dingeAus('Laptop, Ladekabel und Brotdose,, Laptop'), ['Laptop', 'Ladekabel', 'Brotdose']); assert.deepEqual(dingeAus(''), []);
  assert.deepEqual(ohneRegel(regeln, [T('Probe', '19:30'), T('Zahnarzt', '10:00'), T('Zahnarzt', '12:00'), T('Fahrt von A nach B', '9:00')]), ['Zahnarzt']);
});
test('Regeln aus Text, Halbfertiges zählt nicht', () => {
  assert.deepEqual(regelnAus('Probe: Gitarre, Kabel\nimmer: Schlüssel\n\nZahnarzt:\nnur Text'), [{ wenn: 'Probe', dinge: ['Gitarre', 'Kabel'] }, { wenn: '', dinge: ['Schlüssel'] }]);
  assert.deepEqual(regelnAus(''), []);
});
test('Karte: vor dem Aufbruch, abends für morgen, sonst still', () => {
  const z = [{ von: 440, titel: 'Zuhause → Schule' }, { von: 480, titel: 'Unterricht' }, { von: 960, titel: 'Schule → Zuhause' }, { von: 1145, titel: 'Zuhause → Proberaum' }, { von: 1170, titel: 'Probe' }];
  const l = [T('Unterricht', '08:00', 'Schule'), T('Probe', '19:30'), { ...T('Unterricht', '08:00', 'Schule'), beginn: '2026-12-16T08:00' }];
  const um = (h, m = 0, offen) => { const g = geradeDran(regeln, l, z, new Date(2026, 11, 15, h, m), offen); return g && [g.tag.slice(8), ...g.dinge.map(x => x.ding)].join(' '); };
  assert.deepEqual([um(4), um(6, 50), um(10), um(17, 30), um(18, 30), um(20)], [null, '15 Schlüssel Laptop kabel', null, '15 Schlüssel Gitarre Kabel', '15 Schlüssel Gitarre Kabel', '16 Schlüssel Laptop kabel']);
  assert.equal(um(18, 30, tag => tag > '2026-12-15'), '16 Schlüssel Laptop kabel');
  assert.equal(geradeDran(regeln, [T('Zahnarzt', '10:00')], [{ von: 600, titel: 'Zahnarzt' }], new Date(2026, 11, 15, 9)), null);
  assert.equal(geradeDran(undefined, undefined, undefined, new Date(2026, 11, 15, 20)), null);
});
