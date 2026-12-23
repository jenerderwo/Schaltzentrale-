import test from 'node:test';
import assert from 'node:assert/strict';
import { offeneHeute } from './logik.js';

test('zählt Überfälliges und Heutiges, nicht Späteres oder Undatiertes', () => {
  const aufgaben = ['2027-01-04', '2027-01-05T19:00', '2027-01-06', ''].map(faellig => ({ faellig }));
  assert.equal(offeneHeute({ aufgaben, heute: '2027-01-05' }).length, 2);
  assert.equal(offeneHeute({ heute: '2027-01-05' }).length, 0);
});
