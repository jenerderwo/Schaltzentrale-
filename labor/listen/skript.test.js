// Führt skript.gs mit nachgebautem Todoist aus.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
function lade(tasks, einst = { projekt: 'P', wunsch: 'W', verkauf: 'V' }, status) {
  const sync = [];
  const c = vm.createContext({ EINSTELLUNGEN: { labor: { listen: einst } }, ortszeit: d => d.slice(0, 16), todoist(pfad, o) {
    if (pfad === '/sync') { const b = JSON.parse(o.payload.commands); sync.push(...b); return { sync_status: Object.fromEntries(b.map(x => [x.uuid, status || 'ok'])) }; }
    return pfad.includes('cursor') ? { results: tasks.slice(2), next_cursor: null } : { results: tasks.slice(0, 2), next_cursor: tasks.length > 2 ? 'c' : null };
  } });
  vm.runInContext(fs.readFileSync(new URL('./skript.gs', import.meta.url), 'utf8'), c);
  return { ruf: a => JSON.parse(JSON.stringify(c.labor_listen(a))), pruefen: () => c.labor_listen_pruefen(), sync };
}
const T = (id, section_id, content = id, description = '') => ({ id, section_id, content, description, added_at: '2026-12-01T10:00:00Z' });
const alle = [T('1', 'W', 'Lampe ~30 €', 'x'), T('2', 'V'), T('3', 'X'), T('4', 'W')];

test('liest alle Seiten, nur die zwei Abschnitte', () => {
  const s = lade(alle);
  assert.deepEqual(s.ruf({}).eintraege.map(e => [e.id, e.liste, e.seit]), [['1', 'wunsch', '2026-12-01'], ['2', 'verkauf', '2026-12-01'], ['4', 'wunsch', '2026-12-01']]);
  assert.equal(s.pruefen(), 'Listen: OK (2 Wünsche, 1 Artikel zum Verkaufen)');
  assert.equal(s.sync.length, 0);
});
test('ohne Einstellung', () => { const s = lade(alle, null); assert.equal(s.ruf({}).fehler, 'einstellung'); assert.match(s.pruefen(), /fehlt/); });
test('neu landet im richtigen Abschnitt', () => {
  const s = lade(alle);
  assert.deepEqual(s.ruf({ befehle: [{ uuid: 'u', art: 'neu', liste: 'verkauf', inhalt: 'Topf' }, { uuid: 'v', art: 'neu', liste: 'projekt2', inhalt: 'x' }] }).ergebnisse, { u: 'ok', v: 'weg' });
  assert.deepEqual(s.sync.map(b => b.args.section_id), ['V']);
});
test('ändert nur, was noch so dasteht wie gezeigt; zweimal schadet nicht', () => {
  const s = lade(alle), b = (uuid, vorher, inhalt = 'Lampe ~25 €') => ({ uuid, art: 'aendern', id: '1', inhalt, text: 'x', vorher });
  assert.deepEqual(s.ruf({ befehle: [b('a', { inhalt: 'Lampe', text: 'x' })] }).ergebnisse, { a: 'weg' });
  assert.deepEqual(s.ruf({ befehle: [b('b', { inhalt: 'alt', text: '' }, 'Lampe ~30 €')] }).ergebnisse, { b: 'ok' });
  assert.equal(s.sync.length, 0);
  assert.deepEqual(s.ruf({ befehle: [b('c', { inhalt: 'Lampe ~30 €', text: 'x' }), b('d', { inhalt: 'Lampe ~25 €', text: 'x' }, 'Lampe ~20 €')] }).ergebnisse, { c: 'ok', d: 'ok' });
});
test('fremde Aufgaben lassen sich nicht erledigen oder ändern', () => {
  const s = lade(alle);
  s.ruf({ befehle: [{ uuid: 'a', art: 'erledigt', id: '3' }, { uuid: 'b', art: 'aendern', id: '3', inhalt: 'x', text: '', vorher: {} }] });
  assert.equal(s.sync.length, 0);
});
test('Todoist überlastet: Befehl bleibt offen', () => assert.deepEqual(lade(alle, undefined, { http_code: 503 }).ruf({ befehle: [{ uuid: 'a', art: 'erledigt', id: '1' }] }).ergebnisse, {}));
