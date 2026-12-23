import test from 'node:test';
import assert from 'node:assert/strict';
import { erstelleAbgleich } from '../logik/abgleich.js';
const A = id => ({ id, inhalt: id, notiz: '', faellig: '', serie: false });
function baue(sende, aufgaben = [A('a'), A('b')]) {
  const u = { uhr: 0, meldungen: [], gesendet: [] };
  u.a = erstelleAbgleich({ stand: { aufgaben }, speichere: s => { u.gespeichert = JSON.parse(JSON.stringify(s)); }, geaendert() {}, melde: t => u.meldungen.push(t), jetzt: () => u.uhr,
    sende: b => { u.gesendet.push(b); return sende(b); } });
  u.ids = () => u.a.sicht().aufgaben.map(t => t.id).join();
  return u;
}
const erledigt = (uuid, id) => ({ uuid, art: 'erledigt', id });

test('innerhalb der Frist wird nichts gesendet und Rückgängig stellt alles wieder her', async () => {
  const u = baue(async () => ({ aufgaben: [A('a'), A('b')] }));
  u.a.befehl(erledigt('1', 'a'), 5000);
  assert.equal(u.ids(), 'b');
  await u.a.abgleichen();
  assert.deepEqual(u.gesendet[0], []);
  assert.equal(u.ids(), 'b');
  u.a.zurueck('1');
  assert.equal(u.ids(), 'a,b');
});
test('ohne Netz bleibt die Änderung gespeichert und geht später mit derselben uuid raus', async () => {
  let netz = false;
  const u = baue(async () => { if (!netz) throw new Error(); return { ergebnisse: { 1: 'ok' }, aufgaben: [A('b')] }; });
  u.a.befehl(erledigt('1', 'a'), 0);
  await u.a.abgleichen();
  assert.equal(u.a.fehler(), 'netz');
  assert.equal(u.gespeichert.befehle.length, 1);
  assert.equal(u.ids(), 'b');
  netz = true; await u.a.abgleichen();
  assert.equal(u.gesendet[1][0].uuid, '1');
  assert.equal(u.gespeichert.befehle.length, 0);
  assert.equal(u.a.fehler(), '');
});
test('abgelehnt: Anzeige geht zurück und es gibt eine Meldung', async () => {
  const u = baue(async () => ({ ergebnisse: { 1: 'abgelehnt' }, fehler: 'todoist' }));
  u.a.befehl(erledigt('1', 'a'), 0);
  await u.a.abgleichen();
  assert.equal(u.ids(), 'a,b');
  assert.equal(u.meldungen.length, 1);
});
test('ausgeführt, aber Liste nicht geladen: Aufgabe taucht nicht wieder auf', async () => {
  const u = baue(async () => ({ ergebnisse: { 1: 'ok' }, fehler: 'todoist' }));
  u.a.befehl(erledigt('1', 'a'), 0);
  await u.a.abgleichen();
  assert.equal(u.ids(), 'b');
  assert.equal(u.a.stand.befehle.length, 0);
});
test('Änderung während eines laufenden Abgleichs geht im Anschluss raus, nichts doppelt', async () => {
  const offen = [];
  const u = baue(b => new Promise(ok => offen.push(() => ok({ ergebnisse: Object.fromEntries(b.map(x => [x.uuid, 'ok'])), aufgaben: [A('a'), A('b')].filter(t => !b.some(x => x.id === t.id)) }))));
  const p = u.a.abgleichen();
  u.a.befehl(erledigt('1', 'a'), 0);
  u.a.abgleichen();
  offen[0](); await new Promise(r => setTimeout(r));
  assert.equal(u.ids(), 'b');
  offen[1](); await p;
  assert.deepEqual(u.gesendet.map(b => b.length), [0, 1]);
  assert.equal(u.ids(), 'b');
});
