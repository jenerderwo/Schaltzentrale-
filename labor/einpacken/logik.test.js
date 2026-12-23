import test from 'node:test';
import assert from 'node:assert/strict';
import { dingeAus, haken, istGepackt, ohneRegel, packliste, regelnAus, tagJetzt } from './logik.js';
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
  assert.equal(packliste(regeln.slice(0, 1), [{ titel: 'Probenwochenende', ort: '', ganztags: true, beginn: '2026-12-14', ende: '2026-12-16' }], '2026-12-15')[0].wofuer[0], 'Probenwochenende');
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
