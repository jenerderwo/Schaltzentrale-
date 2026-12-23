import test from 'node:test';
import assert from 'node:assert/strict';
import { geoeffnet, kuerzel, lage, passend, vorneweg } from './logik.js';
const K = n => ({ name: n, info: '', url: 'https://example.com/' + n });
const alle = ['a', 'b', 'c', 'd'].map(K), jetzt = new Date(2026, 11, 14, 8); // Montag
const n = (u, tageHer, std, male) => Array.from({ length: male }, (_, i) => ({ u: 'https://example.com/' + u, t: +new Date(2026, 11, 14 - tageHer - 7 * i, std) }));
test('lernt nach Uhrzeit, unter drei Malen nichts', () => {
  const nutzung = [...n('a', 7, 8, 3), ...n('b', 7, 20, 9), ...n('c', 7, 8, 2)];
  assert.deepEqual(passend(alle, nutzung, jetzt).map(k => k.name), ['a']);
  assert.deepEqual(passend(alle, nutzung, new Date(2026, 11, 14, 20)).map(k => k.name), ['b']);
});
test('Mitternacht zählt als nah beieinander', () => assert.equal(passend(alle, n('a', 7, 23, 3), new Date(2026, 11, 15, 1)).length, 1));
test('Favoriten zuerst, nichts doppelt, Verschwundenes fällt weg', () => {
  const r = vorneweg([{ kacheln: [...alle, { name: 'x', url: 'javascript:1' }] }], ['https://example.com/d', 'https://example.com/a', 'weg'], n('a', 7, 8, 3).concat(n('b', 7, 8, 3)), jetzt);
  assert.deepEqual(r.map(k => k.name), ['d', 'a', 'b']);
  assert.deepEqual(vorneweg(undefined, null, null, jetzt), []);
});
test('Speicher bleibt begrenzt', () => { let l = []; for (let i = 0; i < 400; i++) l = geoeffnet(l, 'u', i); assert.equal(l.length, 300); assert.equal(l.at(-1).t, 399); });
test('Kürzel', () => assert.deepEqual(['Google Kalender', 'Todoist', 'e-mail', '✉', ''].map(kuerzel), ['GK', 'To', 'EM', '?', '?']));
test('Lage in Worten', () => {
  const plan = { zeilen: [{ titel: 'A', von: 470, bis: 500 }, { titel: 'B', von: 540, bis: 600 }] }, stand = { aufgaben: [{ faellig: '2026-12-13' }, { faellig: '2026-12-14T10:00' }, { faellig: '' }] };
  assert.deepEqual(lage(stand, plan, jetzt), { termin: { titel: 'A', text: 'noch 20 Min.' }, danach: '9:00 B', aufgaben: { zahl: 2, spaet: 1 } });
  assert.equal(lage({}, { zeilen: [] }, jetzt).termin.titel, 'Nichts mehr');
  assert.deepEqual(lage({}, null, jetzt), { termin: null, danach: '', aufgaben: null });
});
