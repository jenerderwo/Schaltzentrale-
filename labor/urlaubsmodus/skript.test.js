import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
test('setzt und löscht nur die eine Eigenschaft', () => {
  const p = { APP_SCHLUESSEL: 'x' };
  const c = vm.createContext({ ZEITZONE: 'z', Utilities: { formatDate: () => '2027-07-29' }, PropertiesService: { getScriptProperties: () => ({ getProperty: n => p[n] ?? null, setProperty(n, w) { p[n] = w; }, deleteProperty(n) { delete p[n]; } }) } });
  vm.runInContext(fs.readFileSync(new URL('./skript.gs', import.meta.url), 'utf8'), c);
  const ruf = a => ({ ...c.labor_urlaubsmodus(a) });
  assert.deepEqual(ruf({}), { bis: '', eingerichtet: false });
  assert.equal(ruf({ art: 'setzen', bis: '2027-08-08' }).bis, '2027-08-08');
  assert.equal(ruf({ art: 'setzen', bis: '2027-07-28' }).fehler, 'datum');
  assert.equal(ruf({ art: 'setzen', bis: 'morgen' }).fehler, 'datum');
  assert.match(c.labor_urlaubsmodus_pruefen(), /Pause bis 2027-08-08/);
  assert.equal(ruf({ art: 'setzen', bis: '' }).bis, '');
  assert.deepEqual(p, { APP_SCHLUESSEL: 'x' });
});
