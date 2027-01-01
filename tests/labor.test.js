// Hält Liste, Zwischenspeicher und Sicherheitsregel mit den Ordnern der Experimente zusammen.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { EXPERIMENTE } from '../labor/liste.js';

const lies = f => fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const ordner = fs.readdirSync(new URL('../labor/', import.meta.url), { withFileTypes: true }).filter(d => d.isDirectory() && d.name !== '_vorlage').map(d => d.name);
const csp = /connect-src ([^;]+)/.exec(lies('index.html'))[1].split(' '), sw = lies('sw.js');

test('jeder Ordner steht genau einmal in der Liste', () => {
  assert.deepEqual(EXPERIMENTE.map(x => x.id).sort(), ordner.sort());
});
for (const x of EXPERIMENTE) test(`Experiment ${x.id} ist vollständig angemeldet`, async () => {
  const { default: m } = await import(`../labor/${x.id}/modul.js`);
  assert.deepEqual([m.id, m.name, m.kurz, !!m.karte], [x.id, x.name, x.kurz, !!x.karte]);
  assert.ok(['uebersicht', 'werkstatt', 'urlaub'].includes(x.bereich) && m.name.length <= 20 && typeof m.seite === 'function');
  for (const h of m.hosts || []) assert.ok(csp.includes(h), h + ' fehlt in der Sicherheitsregel');
  for (const h of m.bilder || []) assert.ok(/img-src ([^;]+)/.exec(lies('index.html'))[1].split(' ').includes(h), h + ' fehlt bei den Bildern');
  for (const d of fs.readdirSync(new URL(`../labor/${x.id}/`, import.meta.url), { recursive: true }).map(String)) {
    if (/\.(js|css|svg|png|json)$/.test(d) && !d.endsWith('.test.js') && !d.endsWith('-nachbau.js')) assert.ok(sw.includes(`'labor/${x.id}/${d}'`), `${d} fehlt in sw.js`);
  }
});
