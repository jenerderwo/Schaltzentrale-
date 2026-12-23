import test from 'node:test';
import assert from 'node:assert/strict';
import { beiseite, morgenSatz, schritte, wegeSatz } from './logik.js';
import { angebot, beiAngebot, biete } from './runde.js';
const um = h => new Date(2026, 11, 14, h), T = '2026-12-14';
test('nur abends, nur was ansteht, in fester Reihenfolge', () => {
  const text = id => ({ checkins: 'c', aufraeumen: 'a' })[id] || '';
  assert.deepEqual(schritte(um(20), T, text).map(s => s.id), ['aufraeumen', 'checkins']);
  assert.deepEqual(schritte(um(17), T, text), []);
  assert.deepEqual(schritte(um(20), T, text, beiseite(null, T, 'aufraeumen')).map(s => s.id), ['checkins']);
  assert.equal(schritte(um(20), T, text, { tag: '2026-12-13', ids: ['aufraeumen'] }).length, 2);
});
test('beiseitegelegt gilt nur für den Tag', () => {
  assert.deepEqual(beiseite(beiseite({ tag: 'alt', ids: ['x'] }, T, 'a'), T, 'b'), { tag: T, ids: ['a', 'b'] });
  assert.deepEqual(beiseite({ tag: T, ids: ['a'] }, T, 'a').ids, ['a']);
});
test('Satz zu morgen', () => {
  const weg = { art: 'weg', von: 440, titel: 'Zuhause → Schule', vorlaeufig: true }, schule = { art: 'schule', von: 480, titel: '7b' }, p = (zeilen, ganztags = []) => ({ zeilen, ganztags });
  assert.equal(morgenSatz(p([weg, schule])), 'Morgen geht es voraussichtlich um 7:20 los, um 8:00 beginnt „7b“.');
  assert.equal(morgenSatz(p([schule])), 'Morgen um 8:00 beginnt „7b“.');
  assert.equal(morgenSatz(p([{ art: 'abfahrt', von: 550, titel: 'ICE' }])), 'Morgen geht es um 9:10 los.');
  assert.equal(morgenSatz(p([])), 'Morgen steht kein Termin im Kalender.'); assert.equal(morgenSatz(p([], ['Reise'])), 'Morgen: Reise.'); assert.equal(morgenSatz(null), '');
  assert.deepEqual([[], [1], [1, 2]].map(offen => wegeSatz({ offen }).slice(0, 12)), ['', 'Ein Weg ist ', '2 Wege sind ']); assert.equal(wegeSatz(null), '');
});
test('Anmelden, Nachfragen, Abmelden', () => {
  const W = id => { const a = new AbortController(), l = []; return { id, ende: a.signal, beiAenderung: t => l.push(t), aendern: () => l.forEach(t => t()), aus: () => a.abort() }; };
  let n = 0, text = 'drei'; const zu = W('runde'), a = W('a'), neu = W('a');
  beiAngebot(zu, () => n++); biete(a, () => text); assert.deepEqual([angebot('a'), angebot('b'), n], ['drei', '', 1]);
  text = ''; a.aendern(); assert.deepEqual([angebot('a'), n], ['', 2]);
  biete(neu, () => 'neu'); a.aus(); assert.equal(angebot('a'), 'neu'); neu.aus(); assert.equal(angebot('a'), '');
  const vorher = n; zu.aus(); a.aendern(); assert.equal(n, vorher);
});
