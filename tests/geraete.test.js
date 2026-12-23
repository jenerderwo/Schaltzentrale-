// Zwei Geräte und das echte skript/Code.gs mit nachgebauter Ablage.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const ablageNeu = () => { const m = {}; return { m, getProperties: () => ({ ...m }), getProperty: k => m[k], setProperties(o) { for (const [k, v] of Object.entries(o)) { assert.ok(new TextEncoder().encode(v).length <= 9000, 'zu groß für eine Eigenschaft'); m[k] = v; } }, deleteProperty(k) { delete m[k]; } }; };
const lager = () => { const m = new Map(); return { getItem: k => m.has(k) ? m.get(k) : null, setItem: (k, v) => { m.set(k, String(v)); }, removeItem: k => m.delete(k) }; };
globalThis.localStorage = lager();
const { erstelleGeraeteabgleich } = await import('../labor/abgleich.js');
const { speicherFuer } = await import('../labor/werkzeug.js');

function welt() {
  const ablage = ablageNeu(), c = vm.createContext({ console, PropertiesService: { getScriptProperties: () => ablage }, LockService: { getScriptLock: () => ({ waitLock() {}, releaseLock() {} }) } });
  vm.runInContext(fs.readFileSync(new URL('../skript/Code.gs', import.meta.url), 'utf8'), c);
  const frage = a => Promise.resolve(JSON.parse(JSON.stringify(c.laborAntwort('_abgleich', JSON.parse(JSON.stringify(a))).labor)));
  const geraet = () => { const l = lager(), neu = []; const als = tun => { globalThis.localStorage = l; return tun(speicherFuer('test')); }; return { neu, als, ab: () => als(() => erstelleGeraeteabgleich({ frage, geaendert: ids => neu.push(...ids), speicher: l }).jetzt()) }; };
  return { ablage, geraet };
}
const pause = () => new Promise(r => setTimeout(r, 3));

test('Einträge, Änderungen und Löschungen kommen auf dem anderen Gerät an', async () => {
  const { geraet } = welt(), a = geraet(), b = geraet();
  a.als(s => { s.schreib('liste', ['ä€'.repeat(5000)]); s.schreib('zwei', 2); s.schreib('_nur-hier', 1); });
  await a.ab(); await b.ab();
  assert.deepEqual(b.als(s => [s.lies('liste')[0].length, s.lies('zwei'), s.lies('_nur-hier')]), [10000, 2, null]);
  assert.deepEqual(b.neu, ['test']);
  await pause(); b.als(s => { s.schreib('liste', ['kurz']); s.loesche('zwei'); });
  await b.ab(); await a.ab();
  assert.deepEqual(a.als(s => [s.lies('liste'), s.lies('zwei')]), [['kurz'], null]);
});
test('Der jüngere Stand gewinnt, egal wer zuerst abgleicht', async () => {
  const { geraet } = welt(), a = geraet(), b = geraet();
  a.als(s => s.schreib('x', 'alt')); await pause(); b.als(s => s.schreib('x', 'neu'));
  await b.ab(); await a.ab(); await b.ab();
  assert.deepEqual([a.als(s => s.lies('x')), b.als(s => s.lies('x'))], ['neu', 'neu']);
});
test('Zu viel auf einmal geht nicht verloren, sondern bleibt auf dem Gerät', async () => {
  const { geraet, ablage } = welt(), a = geraet(), b = geraet();
  a.als(s => { for (let i = 0; i < 9; i++) s.schreib(`g${i}x`, 'x'.repeat(50000)); });
  await a.ab();
  const belegt = () => Object.values(ablage.m).join('').length;
  assert.ok(belegt() <= 400000 && belegt() >= 350000);
  assert.equal(a.als(s => s.lies('g8x').length), 50000);
  // Fast voll: Einen vorhandenen Eintrag gleicher Größe zu ändern, muss trotzdem gehen.
  await pause(); a.als(s => s.schreib('g0x', 'y'.repeat(50000)));
  await a.ab(); await b.ab();
  assert.equal(b.als(s => s.lies('g0x')?.[0]), 'y');
});
test('Umlaute zählen doppelt: Googles Grenze von 500 kB wird nie erreicht', async () => {
  const { geraet, ablage } = welt(), a = geraet();
  a.als(s => { for (let i = 0; i < 9; i++) s.schreib(`g${i}x`, 'ä'.repeat(49000)); });
  await a.ab();
  assert.ok(new TextEncoder().encode(Object.entries(ablage.m).flat().join('')).length < 420000);
});
