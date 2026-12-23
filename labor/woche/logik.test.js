import test from 'node:test';
import assert from 'node:assert/strict';
import { belegt, kartenlage, luecken, wochenblick } from './logik.js';
const H = new Date(2026, 11, 14, 10, 7);
const T = (titel, tag, von, bis, mehr) => ({ id: titel, titel, beginn: `2026-12-${tag}T${von}`, ende: `2026-12-${tag}T${bis}`, ganztags: false, ort: '', text: '', farbe: '', ...mehr });
test('Überlappendes zählt einmal', () => {
  assert.deepEqual(belegt([{ von: 60, bis: 120 }, { von: 90, bis: 100 }, { von: 120, bis: 150 }, { von: 200, bis: 210 }]), [{ von: 60, bis: 150 }, { von: 200, bis: 210 }]);
});
test('Lücken: Ränder, Mindestlänge, leerer Tag', () => {
  assert.deepEqual(luecken([{ von: 600, bis: 700 }, { von: 730, bis: 800 }]), [{ von: 540, bis: 600 }, { von: 800, bis: 1260 }]);
  assert.deepEqual(luecken([]), [{ von: 540, bis: 1260 }]);
  assert.deepEqual(luecken([{ von: 0, bis: 1440 }]), []);
});
test('sieben Tage; ungeladene Tage gelten nicht als frei', () => {
  const w = wochenblick({ termine: [T('A', 14, '14:00', '16:00'), T('B', 15, '08:00', '18:00'), T('Fällt aus: C', 15, '19:00', '20:00')], aufgaben: [{ faellig: '2026-12-17' }, { faellig: '' }] }, H);
  assert.equal(w.length, 7);
  assert.deepEqual(w.map(t => t.kalender), [true, true, false, false, false, false, false]);
  assert.deepEqual(w[0].frei, [{ von: 615, bis: 840 }, { von: 960, bis: 1260 }]);
  assert.ok(w[1].voll && w[1].zeilen.length === 1);
  assert.deepEqual([w[2].frei, w[3].aufgaben.length], [[], 1]);
});
test('mit geladener Woche, und ganz ohne Daten', () => {
  assert.ok(wochenblick({ termine: [], termineBis: '2026-12-20' }, H).every(t => t.kalender && t.freiMin > 0));
  assert.ok(wochenblick({}, H).every(t => !t.kalender && !t.aufgaben.length));
});
test('Karte: sonntags die Woche, abends nur ein voller Tag mit Verschiebbarem', () => {
  const st = { termineBis: '2026-12-26', aufgaben: [{ faellig: '2026-12-15' }], termine: [T('B', 15, '08:00', '18:00'), T('C', 21, '08:00', '12:00'), T('D', 22, '08:00', '18:00'), { ...T('Reise', 23, '00:00', '00:00'), beginn: '2026-12-23', ende: '2026-12-26', ganztags: true }, T('E', 26, '09:00', '10:00')] };
  const um = (t, h, s = st) => { const j = new Date(2026, 11, t, h); return kartenlage(wochenblick(s, j), j); };
  assert.equal(um(14, 10), null); assert.equal(um(14, 18).aufgaben, 1); assert.equal(um(15, 18), null);
  assert.equal(um(14, 18, { ...st, aufgaben: [{ faellig: '2026-12-15', serie: true }, { faellig: '2026-12-15T10:00' }] }), null);
  const so = um(20, 13); assert.deepEqual([so.voll.datum, so.luft.datum], ['2026-12-22', '2026-12-26']); assert.equal(um(20, 9), null); assert.equal(um(20, 13, {}), null);
});
