import test from 'node:test';
import assert from 'node:assert/strict';
import { anbieten, bloecke, lageJetzt, starteUhr, uhrStand } from './logik.js';
const Z = (titel, von, bis, art = 'schule') => ({ titel, von, bis, art });
const tag = [Z('8a', 480, 525), Z('8a', 530, 575), Z('Weg', 600, 620, 'weg'), Z('8a', 700, 745)];
test('Doppelstunde ist ein Block, dieselbe Klasse später nicht', () => assert.deepEqual(bloecke(tag).map(b => [b.von, b.bis]), [[480, 575], [600, 620], [700, 745]]));
test('Stand mitten im Block, in der Pause, am Ende', () => {
  const a = lageJetzt(tag, 527.5);
  assert.equal(a.rest, 48); assert.equal(a.danach.titel, 'Weg'); assert.equal(a.anteil, .5);
  assert.deepEqual([lageJetzt(tag, 590).laeuft, lageJetzt(tag, 590).danach.von], [null, 600]);
  assert.deepEqual(lageJetzt(tag, 900), { laeuft: null, rest: 0, anteil: 0, danach: null });
  assert.equal(lageJetzt(tag, 575).laeuft, null);
});
test('angeboten nur im Unterricht', () => assert.deepEqual([anbieten(tag, 500), anbieten(tag, 610), anbieten([], 500)], [true, false, false]));
test('Zeit-Uhr übersteht Schlaf und endet bei null', () => {
  const u = starteUhr(5, 1000);
  assert.deepEqual(uhrStand(u, 1000), { fertig: false, text: '5:00', anteil: 0 });
  assert.equal(uhrStand(u, 1000 + 61000).text, '3:59');
  assert.deepEqual(uhrStand(u, 1e9), { fertig: true, text: '0:00', anteil: 1 });
});
