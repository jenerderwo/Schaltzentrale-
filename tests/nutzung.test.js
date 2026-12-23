import test from 'node:test';
import assert from 'node:assert/strict';
import { bewertungText, nutzungText } from '../labor/nutzung.js';
test('Nutzung und Notizen als Text', () => {
  assert.equal(nutzungText(null, '2026-12-23'), 'Noch nie geöffnet.');
  assert.equal(nutzungText({ mal: 1, zuletzt: '2026-12-23' }, '2026-12-23'), 'Einmal geöffnet, zuletzt heute.');
  assert.equal(nutzungText({ mal: 4, zuletzt: '2026-12-30' }, '2027-01-02'), '4-mal geöffnet, zuletzt vor 3 Tagen.');
  assert.equal(bewertungText([{ name: 'A', an: true, nutzung: { mal: 2, zuletzt: '2026-12-22' }, notiz: 'gut' }, { name: 'B', an: true }, { name: 'C' }], '2026-12-23'),
    'Labor der Schaltzentrale, Stand 23.12.2026\n\nMit Notiz:\n- A (an): „gut“ 2-mal geöffnet, zuletzt gestern.\n\nOhne Notiz:\n- B (an): Noch nie geöffnet.\n\nNie ausprobiert: C');
});
