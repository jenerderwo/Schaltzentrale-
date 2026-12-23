// Führt skript/Code.gs mit nachgebauten Google-Diensten aus.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

/** Nachgebautes Google-Tabellenblatt: rechnet wie das echte Datumstexte in Datumswerte um, außer bei Textformat. */
function blatt(werte, max = 100) {
  const formate = {};
  const wert = (w, f) => f !== '@' && /^\d{4}-\d\d-\d\d$/.test(w) ? new Date(w + 'T00:00:00+01:00') : f !== '@' && /^\d+$/.test(w) ? +w : w;
  return {
    werte, getLastRow: () => werte.length, getLastColumn: () => werte[0].length, getMaxRows: () => max, insertRowsAfter: (n, m) => { max += m; },
    getDataRange: () => ({ getValues: () => werte.map(z => [...z]) }),
    getRange(z, s, hoch = 1) {
      if (z + hoch - 1 > max) throw new Error('außerhalb');
      return {
        getValues: () => [[...werte[z - 1]]],
        setValue: w => { werte[z - 1][s - 1] = w; },
        setNumberFormats: f => { formate[z] = f[0]; },
        setValues: ([neu]) => { werte[z - 1] = neu.map((w, i) => wert(w, formate[z]?.[i])); }
      };
    }
  };
}
function lade(antworten = {}, kalender = () => ({ getEvents: () => [] }), blaetter = {}) {
  const anfragen = [], speicher = { APP_SCHLUESSEL: 'geheim', TODOIST_TOKEN: ' t ' };
  const c = vm.createContext({
    console: { log() {}, error() {} }, Date,
    SpreadsheetApp: { flush() {}, openById: () => ({ getSpreadsheetTimeZone: () => 'x', getSheetByName: n => blaetter[n] || null }) },
    LockService: { getScriptLock: () => ({ waitLock() {}, releaseLock() {} }) },
    EINSTELLUNGEN: { hoerkatalog: 'H', heuteSeite: 'https://example.com', ausgeblendeteProjekte: ['LISTEN'], kalender: ['K'], hinweisOrdner: 'H', standardwege: [{ von: 'A', nach: 'B', beginn: '', nachEnde: '', wegzeit: 10 }, { von: 'A', nach: 'C', beginn: '', nachEnde: '', wegzeit: 5 }], kacheln: { uebersicht: [], werkstatt: [] } },
    PropertiesService: { getScriptProperties: () => ({ getProperty: n => speicher[n], getProperties: () => ({ ...speicher }), setProperty(n, w) { speicher[n] = w; }, deleteProperty(n) { delete speicher[n]; } }) },
    ContentService: { MimeType: { JSON: 'json' }, createTextOutput: t => ({ text: t, setMimeType() { return this; } }) },
    CacheService: { getScriptCache: () => ({ get: () => null, put() {} }) },
    DriveApp: { getFolderById: () => ({ getFilesByName: () => { const d = [{ getLastUpdated: () => 1, getBlob: () => ({ getDataAsString: () => JSON.stringify({ hinweise: ['Nur Text', { text: 'Mail', mailId: 'm1' }] }) }) }]; return { hasNext: () => d.length > 0, next: () => d.pop() }; } }) },
    CalendarApp: { getCalendarById: kalender },
    Utilities: { parseDate: d => new Date(d + ':00+01:00'), formatDate: (d, z, f) => new Date(d.getTime() + 3600e3).toISOString().slice(0, f.includes('HH') ? 16 : 10).replace('T', f.includes("'T'") ? 'T' : ' ') },
    UrlFetchApp: { fetch(url, o) {
      const pfad = url.replace(/^https:\/\/api\.(todoist\.com\/api\/v1|anthropic\.com)/, '');
      anfragen.push({ pfad, ...o });
      const [code, body] = antworten[pfad]?.(o) ?? [404, {}];
      return { getResponseCode: () => code, getContentText: () => JSON.stringify(body) };
    } }
  });
  vm.runInContext(fs.readFileSync(new URL('../skript/Code.gs', import.meta.url), 'utf8'), c);
  return { anfragen, speicher, post: o => JSON.parse(c.doPost({ postData: { contents: JSON.stringify(o) } }).text) };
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
test('Routinen kommen getrennt, Hinweise und gemerkte Wege sind dabei', () => {
  const s = lade(liste({ id: '1', content: 'R', project_id: 'P', labels: ['Routine'], description: '[Kalender-ID: x]', due: { date: '2026-12-24' } }));
  const r = s.post({ schluessel: 'geheim', befehle: [{ uuid: 'a', art: 'standard', weg: { von: 'A', nach: 'B', beginn: '', nachEnde: '', wegzeit: 20 } }, { uuid: 'b', art: 'tag', datum: '2099-01-01', angabe: { start: 'X' } }, { uuid: 'c', art: 'hinweisweg', key: 'm1', um: '2099-01-01' }] });
  assert.deepEqual([r.aufgaben.length, r.routinen[0].text], [0, '[Kalender-ID: x]']);
  assert.deepEqual(r.hinweise, [{ text: 'Nur Text', mailId: '' }, { text: 'Mail', mailId: 'm1' }]);
  assert.deepEqual(r.standards.map(w => w.nach + w.wegzeit), ['B20', 'C5']);
  assert.deepEqual([r.tage, r.hinweiseWeg], [{ '2099-01-01': { start: 'X' } }, { m1: '2099-01-01' }]);
  assert.equal(JSON.stringify(r).includes('geheim'), false);
});
test('Ausfall und Weg ändern nur den gemeinten Termin und wirken nur einmal', () => {
  const termin = beginn => { const t = { titel: 'Sport', text: 'Notiz<br>[Weg] alt', getId: () => 'i', getStartTime: () => new Date(beginn), getTitle: () => t.titel, setTitle: x => { t.titel = x; }, getDescription: () => t.text, setDescription: x => { t.text = x; } }; return t; };
  const falsch = termin('2026-12-24T08:00:00+01:00'), richtig = termin('2026-12-24T09:00:00+01:00');
  // Beim Lesen der Tagesliste (2 Tage) leer, beim Suchen (1 Minute) beide
  const s = lade(liste(), () => ({ getEvents: (a, b) => b - a > 60000 ? [] : [falsch, richtig] }));
  const t = { id: 'i', beginn: '2026-12-24T09:00', kalender: 0 };
  const befehle = [{ uuid: 'a', art: 'faelltaus', termin: t }, { uuid: 'b', art: 'weg', termin: t, zeile: 'Weg', angabe: 'ab 8:15 · 40 Min' }];
  s.post({ schluessel: 'geheim', befehle });
  assert.deepEqual(s.post({ schluessel: 'geheim', befehle: [...befehle, { uuid: 'c', art: 'faelltaus', termin: { ...t, id: 'weg' } }] }).ergebnisse, { a: 'ok', b: 'ok', c: 'abgelehnt' });
  assert.deepEqual([richtig.titel, richtig.text, falsch.titel], ['Fällt aus: Sport', 'Notiz<br>[Weg] ab 8:15 · 40 Min', 'Sport']);
});

// ---------- Radio ----------
const katalog = () => ({
  Songs: blatt([['Datum', 'Playlist', 'Nr.', 'Künstler', 'Titel', 'Reaktion', 'Score', 'Spotify-Kennung'], [new Date('2026-12-13T00:00:00+01:00'), 'Bus', 1, 'A', 'T', 'keine', 1.5, 'spotify:track:r1']], 2),
  Notizen: blatt([['Datum', 'Künstler', 'Song', 'Notiz wörtlich', 'Quelle', 'Spotify-Kennung'], [46368, 'B', '', 'privat', 'q', '']]),
  Gewichte: blatt([['Eigenschaft', 'Startwert'], ['x', 0.4]]),
  Vorrat: blatt([['Titel', 'Spotify-URI', 'Status'], ['1979', 'spotify:track:r1', 'offen'], ['Y', 'spotify:track:r2', 'offen']])
});
const radio = (s, art, ...befehle) => s.post({ schluessel: 'geheim', radio: art, befehle: befehle.map((b, i) => ({ uuid: 'u' + i, ...b })) });
const gespielt = (Reaktion, mehr) => ({ art: 'gespielt', zeile: { Datum: '2026-12-23', Playlist: 'Radio', 'Nr.': 1, 'Künstler': '=K', Titel: '1979', Reaktion, Score: 1.2, 'Spotify-Kennung': 'spotify:track:r1' }, ...mehr });

test('Radio: eine Zeile je Song, Reaktion wird geändert, Texte bleiben Text, Vorrat wird abgehakt', () => {
  const k = katalog(), s = lade({}, undefined, k);
  assert.deepEqual(radio(s, 'schreiben', gespielt('gehört'), gespielt('Like'), gespielt('gehört')), { ergebnisse: { u0: 'ok', u1: 'ok', u2: 'ok' } });
  assert.equal(k.Songs.werte.length, 3);
  assert.deepEqual(k.Songs.werte[2].slice(1), ['Radio', 1, '=K', '1979', 'Like', 1.2, 'spotify:track:r1']);
  assert.ok(k.Songs.werte[2][0] instanceof Date);
  assert.equal(k.Songs.werte[1][5], 'keine'); // die Zeile der Bus-Playlist bleibt
  assert.deepEqual(k.Vorrat.werte.map(z => z[2]), ['Status', 'gespielt', 'offen']);
  radio(s, 'schreiben', gespielt('gehört', { zurueck: true }));
  assert.equal(k.Songs.werte[2][5], 'gehört');
});
test('Radio: liest den Hörkatalog ohne Gedankentexte, ein fehlender Reiter ist kein Fehler', () => {
  const r = radio(lade({}, undefined, katalog()), 'lesen');
  assert.deepEqual([r.songs[1][0], r.gewichte[1], r.vorratLauf, r.auffuellen.geht], ['2026-12-13', ['x', 0.4], [], false]);
  assert.equal(JSON.stringify(r).includes('privat'), false);
});
test('Radio: derselbe Gedanke wird nur einmal eingetragen, Unbekanntes abgelehnt', () => {
  const k = katalog(), s = lade({}, undefined, k), g = { art: 'gedanke', text: '7/4 = gut', zeile: { Datum: '2026-12-23', 'Künstler': 'K', Song: 'T', Quelle: 'Radio (Player)', 'Spotify-Kennung': 'r1' } };
  assert.deepEqual(radio(s, 'schreiben', g, g, { art: 'neu' }, gespielt('Like', { zeile: { 'Spotify-Kennung': '' } })).ergebnisse, { u0: 'ok', u1: 'ok', u2: 'abgelehnt', u3: 'abgelehnt' });
  assert.deepEqual(k.Notizen.werte.slice(2).map(z => z.slice(1)), [['K', 'T', '7/4 = gut', 'Radio (Player)', 'r1']]);
});
test('Vorrat auffüllen startet genau die hinterlegte Aufgabe, höchstens einmal in 25 Minuten', () => {
  const s = lade({ '/v1/claude_code/routines/trig_1/fire': () => [200, {}] }, undefined, katalog()), los = () => radio(s, 'schreiben', { art: 'auffuellen' }).ergebnisse.u0;
  assert.equal(los(), 'abgelehnt');
  Object.assign(s.speicher, { RADIO_ADRESSE: 'https://boese.example/fire', RADIO_TOKEN: ' tok ' });
  assert.equal(los(), 'abgelehnt');
  assert.equal(s.anfragen.length, 0);
  s.speicher.RADIO_ADRESSE = 'https://api.anthropic.com/v1/claude_code/routines/trig_1/fire';
  assert.deepEqual([los(), los(), s.anfragen.length, s.anfragen[0].headers.Authorization], ['ok', 'abgelehnt', 1, 'Bearer tok']);
});
