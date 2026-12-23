// Führt skript/Code.gs mit nachgebauten Google-Diensten aus.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

function lade(antworten = {}, kalender = () => ({ getEvents: () => [] })) {
  const anfragen = [];
  const c = vm.createContext({
    console: { log() {}, error() {} },
    EINSTELLUNGEN: { heuteSeite: 'https://example.com', ausgeblendeteProjekte: ['LISTEN'], kalender: ['K'], kacheln: { uebersicht: [], werkstatt: [] } },
    PropertiesService: { getScriptProperties: () => ({ getProperty: n => ({ APP_SCHLUESSEL: 'geheim', TODOIST_TOKEN: ' t ' })[n] }) },
    ContentService: { MimeType: { JSON: 'json' }, createTextOutput: t => ({ text: t, setMimeType() { return this; } }) },
    CalendarApp: { getCalendarById: kalender },
    Utilities: { formatDate: (d, z, f) => new Date(d.getTime() + 3600e3).toISOString().slice(0, f.includes('HH') ? 16 : 10) },
    UrlFetchApp: { fetch(url, o) {
      const pfad = url.replace('https://api.todoist.com/api/v1', '');
      anfragen.push({ pfad, ...o });
      const [code, body] = antworten[pfad]?.(o) ?? [404, {}];
      return { getResponseCode: () => code, getContentText: () => JSON.stringify(body) };
    } }
  });
  vm.runInContext(fs.readFileSync(new URL('../skript/Code.gs', import.meta.url), 'utf8'), c);
  return { anfragen, post: o => JSON.parse(c.doPost({ postData: { contents: JSON.stringify(o) } }).text) };
}
const liste = (...results) => ({ '/tasks?limit=200': () => [200, { results, next_cursor: null }] });
const syncOk = o => [200, { sync_status: Object.fromEntries(JSON.parse(o.payload.commands).map(b => [b.uuid, 'ok'])) }];
const befehleAus = a => JSON.parse(a.find(x => x.pfad === '/sync').payload.commands);

test('ohne richtigen Schlüssel gibt es nichts, auch keinen Zugriff auf Todoist', () => {
  for (const schluessel of [undefined, '', 'falsch']) {
    const s = lade(liste());
    assert.deepEqual(s.post({ schluessel }), { fehler: 'schluessel' });
    assert.equal(s.anfragen.length, 0);
  }
});
test('liest über mehrere Seiten, blendet Routinen und Listen aus, rechnet Zeiten um', () => {
  const s = lade({
    '/tasks?limit=200': () => [200, { next_cursor: 'c', results: [
      { id: '1', content: 'A', description: 'Zeile 1\nZeile 2', project_id: 'P', labels: [], due: { date: '2026-12-24T19:00:00', is_recurring: true } },
      { id: '2', content: 'R', project_id: 'P', labels: ['Routine'] },
      { id: '3', content: 'K', project_id: 'P', labels: [], description: '[Kalender-ID: x]' }] }],
    '/tasks?limit=200&cursor=c': () => [200, { next_cursor: null, results: [
      { id: '4', content: 'L', project_id: 'LISTEN', labels: [] },
      { id: '5', content: 'Z', project_id: 'P', labels: [], due: { date: '2026-12-24T18:00:00Z' } },
      { id: '6', content: 'T', project_id: 'P', labels: [], due: { date: '2026-12-24' } }] }]
  });
  const a = s.post({ schluessel: 'geheim' }).aufgaben;
  assert.deepEqual(a.map(t => [t.id, t.faellig]), [['1', '2026-12-24T19:00'], ['5', '2026-12-24T19:00'], ['6', '2026-12-24']]);
  assert.deepEqual([a[0].notiz, a[0].serie], ['Zeile 1', true]);
});
test('neu, erledigt und verschieben gehen gebündelt raus; Serien bleiben Serien', () => {
  const s = lade({ ...liste(), '/sync': syncOk,
    '/tasks/7': () => [200, { due: { date: '2026-12-14', string: 'every monday', lang: 'en', is_recurring: true } }],
    '/tasks/8': () => [200, { due: null }] });
  const r = s.post({ schluessel: 'geheim', befehle: [
    { uuid: 'a', art: 'neu', inhalt: 'Essen', notiz: 'Frist: bis Mo', dueString: '2026-12-21 19:00' },
    { uuid: 'b', art: 'erledigt', id: '6' },
    { uuid: 'c', art: 'verschieben', id: '7', faellig: '2026-12-15T19:00' },
    { uuid: 'd', art: 'verschieben', id: '8', faellig: '2026-12-15' }] });
  assert.deepEqual(r.ergebnisse, { a: 'ok', b: 'ok', c: 'ok', d: 'ok' });
  assert.deepEqual(befehleAus(s.anfragen).map(b => [b.type, b.args]), [
    ['item_add', { content: 'Essen', description: 'Frist: bis Mo', due: { string: '2026-12-21 19:00', lang: 'en' } }],
    ['item_close', { id: '6' }],
    ['item_update', { id: '7', due: { date: '2026-12-15T19:00:00', string: 'every monday', lang: 'en', is_recurring: true } }],
    ['item_update', { id: '8', due: { date: '2026-12-15' } }]]);
});
test('verschwundene Aufgabe wird abgelehnt, Überlastung später wiederholt', () => {
  const s = lade({ ...liste(), '/sync': () => [200, { sync_status: { b: { error_code: 1, http_code: 503 }, c: { http_code: 400 } } }] });
  const r = s.post({ schluessel: 'geheim', befehle: [
    { uuid: 'a', art: 'verschieben', id: 'weg', faellig: '2026-12-15' }, { uuid: 'b', art: 'erledigt', id: '1' }, { uuid: 'c', art: 'neu', inhalt: 'x' }] });
  assert.deepEqual(r.ergebnisse, { a: 'abgelehnt', b: 'spaeter', c: 'abgelehnt' });
});
test('Todoist-Fehler werden benannt, Ergebnisse gehen dabei nicht verloren', () => {
  assert.equal(lade({ '/tasks?limit=200': () => [401, {}] }).post({ schluessel: 'geheim' }).fehler, 'todoist_anmeldung');
  const r = lade({ '/sync': syncOk, '/tasks?limit=200': () => [500, {}] }).post({ schluessel: 'geheim', befehle: [{ uuid: 'a', art: 'erledigt', id: '1' }] });
  assert.deepEqual([r.fehler, r.ergebnisse.a, r.aufgaben], ['todoist', 'ok', undefined]);
});
test('Kalender: Termine kommen in Ortszeit; ein Kalenderfehler hält die Aufgaben nicht auf', () => {
  const termin = (o, ganztags) => ({ getId: () => 'i', getTitle: () => 'T', isAllDayEvent: () => ganztags, getStartTime: () => new Date(o[0]), getEndTime: () => new Date(o[1]), getAllDayStartDate: () => new Date(o[0]), getAllDayEndDate: () => new Date(o[1]), getLocation: () => '', getDescription: () => 'D', getColor: () => '' });
  const s = lade(liste(), () => ({ getEvents: () => [termin(['2026-12-24T09:00:00Z', '2026-12-24T13:00:00Z'], false), termin(['2026-12-23T23:00:00Z', '2026-12-24T23:00:00Z'], true)] }));
  assert.deepEqual(s.post({ schluessel: 'geheim' }).termine.map(t => [t.beginn, t.ende, t.ganztags]), [['2026-12-24T10:00', '2026-12-24T14:00', false], ['2026-12-24', '2026-12-25', true]]);
  const r = lade(liste(), () => null).post({ schluessel: 'geheim' });
  assert.deepEqual([r.kalenderFehler, r.termine, r.aufgaben], [true, undefined, []]);
});
