import test from 'node:test';
import assert from 'node:assert/strict';
import { dauerVon, freieZeit, istLuecke, passt } from './logik.js';
const H = new Date(2026, 11, 14, 9, 0), A = (id, faellig, inhalt = 'Ding', mehr) => ({ id, inhalt, faellig, ...mehr });
test('freie Zeit mit Puffer, während eines Termins, am Abend', () => {
  const z = [{ von: 600, bis: 660, titel: 'X' }];
  assert.equal(freieZeit(z, 540).frei, 55); assert.equal(freieZeit(z, 630).frei, 0); assert.equal(freieZeit(z, 630).laeuft.titel, 'X');
  assert.equal(freieZeit(z, 700).frei, 620); assert.equal(freieZeit([], 1380).frei, 0); assert.equal(freieZeit(z, 598).frei, 0);
});
test('Dauer: eigene Angabe vor Schätzung', () => {
  assert.deepEqual(dauerVon(A('a', '', 'Alex anrufen')), { min: 15, geschaetzt: true }); assert.deepEqual(dauerVon(A('a', '', 'Alex anrufen'), { a: 60 }), { min: 60, geschaetzt: false });
  assert.equal(dauerVon(A('b', '', 'Irgendwas')).min, 30);
  assert.deepEqual(['Miete überweisen', 'Tonleitern üben', 'Übendes'].map(t => dauerVon(A('c', '', t)).min), [15, 60, 30]);
});
test('Dringendes zuerst, zu Langes und Terminiertes bleibt draußen', () => {
  const l = [A('ohne', ''), A('spaeter', '2027-02-01'), A('heute', '2026-12-14'), A('lang', '2026-12-01', 'Regal bauen'), A('alt', '2026-12-10', 'Alex anrufen'), A('abends', '2026-12-14T18:00'), A('vorbei', '2026-12-14T08:00'), A('serie', '2026-12-16', 'Ding', { serie: true })];
  assert.deepEqual(passt(l, 45, {}, H, 9).map(t => t.id), ['alt', 'heute', 'vorbei', 'ohne']);
  assert.equal(passt(l, 45, {}, H).length, 3); assert.deepEqual(passt(undefined, 45, {}, H), []); assert.deepEqual(passt(l, 0, {}, H), []);
});
test('Karte nur in echten Lücken', () => {
  const n = { von: 1 };
  assert.deepEqual([[{ frei: 55, naechste: n }, 780], [{ frei: 600, naechste: null }, 600], [{ frei: 240, naechste: n }, 600], [{ frei: 20, naechste: n }, 420], [{ frei: 60, naechste: n }, 1230], [{ frei: 0, naechste: n }, 780]].map(x => istLuecke(...x)), [true, false, false, false, false, false]);
});
