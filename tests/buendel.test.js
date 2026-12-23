import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { EXPERIMENTE } from '../labor/liste.js';

const lies = p => fs.readFileSync(new URL('../' + p, import.meta.url), 'utf8');
test('skript/Labor.gs enthält jeden Skript-Teil im aktuellen Stand (sonst: node labor/buendeln.mjs)', () => {
  const buendel = lies('skript/Labor.gs');
  for (const { id } of EXPERIMENTE) if (fs.existsSync(new URL(`../labor/${id}/skript.gs`, import.meta.url))) assert.ok(buendel.includes(lies(`labor/${id}/skript.gs`).trim()), id);
});
test('„pruefen“ ruft jede Labor-Prüfung auf, auch wenn eine scheitert', () => {
  const log = [], c = vm.createContext({ console: { log: t => log.push(t), error() {} } });
  for (const f of ['Einstellungen.beispiel.gs', 'Code.gs', 'Labor.gs']) vm.runInContext(lies('skript/' + f), c);
  vm.runInContext('termineLesen = () => []; hinweiseLesen = () => []; aufgabenLesen = () => ({ aufgaben: [] }); radioPruefen = () => {}; labor_woche_pruefen = () => "Woche: OK";', c);
  vm.runInContext('pruefen()', c);
  const teile = [...lies('skript/Labor.gs').matchAll(/^function labor_(\w+)_pruefen/gm)].length;
  assert.equal(log.length, 3 + teile);
  assert.ok(log.includes('Woche: OK') && log.some(t => /geht noch nicht/.test(t)));
});
