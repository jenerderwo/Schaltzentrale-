import test from 'node:test';
import assert from 'node:assert/strict';
import { alsZeile, ersteAnsicht, istPlanung, leseZeile, planVorlage, punkte } from './planen.js';
const H = '2027-01-01', N = ['Mia', 'Alex'];
test('Zeile lesen und schreiben', () => {
  const l = t => { const r = leseZeile(t, N, H); return [r.was, r.bis, r.wer]; };
  assert.deepEqual(l('Ticket buchen (bis 12.3.2027, Mia)'), ['Ticket buchen', '2027-03-12', 'Mia']);
  assert.deepEqual(l('Ticket (alex, bis 20.12.)'), ['Ticket', '2026-12-20', 'Alex']);
  assert.deepEqual(l('Ticket (bis 1.10.)'), ['Ticket', '2027-10-01', '']);
  for (const t of ['Ticket (hin und zurück)', 'Ticket (bis 31.2.2027)', 'Ticket (Mia, zwei)', 'Ticket']) assert.deepEqual(l(t), [t, '', '']);
  assert.equal(alsZeile({ was: 'Ticket', bis: '2027-03-02', wer: 'Mia' }), 'Ticket (bis 2.3.2027, Mia)');
  assert.equal(alsZeile({ was: 'Ticket', bis: '', wer: '' }), 'Ticket');
});
test('Geändertes erscheint nicht als erledigt, Offenes nach Datum', () => {
  const d = (text, da) => ({ text, roh: text, da: !!da });
  const r = punkte({ dinge: [d('A'), d('B', 1), d('B (bis 5.3.2027)'), d('C (bis 1.2.2027)'), d('D', 1), d('E', 1), d('E (Mia)', 1)] }, N, H);
  assert.deepEqual([r.offen.map(x => x.was), r.fertig.map(x => x.text)], [['C', 'B', 'A'], ['D', 'E (Mia)']]);
  assert.deepEqual(punkte(undefined, N, H), { offen: [], fertig: [] });
});
test('Vorlage und erste Ansicht', () => {
  const b = [{ art: 'planung', listen: [{ name: 'Reise', dinge: ['a'] }, { name: 'Tagesausflug', dinge: ['b'] }] }];
  assert.deepEqual([planVorlage(b, false), planVorlage(b, true), planVorlage([], true)], [['a'], ['b'], []]);
  const z = von => ({ von, bis: von });
  assert.deepEqual([ersteAnsicht(z('2027-02-01'), H, 2, 0), ersteAnsicht(z('2027-01-05'), H, 2, 0), ersteAnsicht(z('2027-02-01'), H, 0, 0), ersteAnsicht(z('2027-02-01'), H, 2, 1), ersteAnsicht(null, H, 1, 0), ersteAnsicht(z('2026-02-01'), H, 1, 0)], ['planen', 'packen', 'packen', 'packen', 'planen', 'packen']);
  assert.ok(istPlanung('planung') && istPlanung('Vorbereitungen') && !istPlanung('Planungskram'));
});
