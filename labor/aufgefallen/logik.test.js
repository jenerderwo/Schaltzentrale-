import test from 'node:test';
import assert from 'node:assert/strict';
import { fuerKarte, pruefe, pruefeTag, REGELN } from './logik.js';
const H = '2027-01-05', M = '2027-01-06';
let nr = 0;
const T = (titel, von, bis, mehr = {}, tag = H) => ({ id: 'x' + ++nr, titel, beginn: `${tag}T${von}`, ende: `${tag}T${bis}`, ganztags: false, ort: 'Ort ' + titel, text: '', farbe: '', ...mehr });
const regeln = (termine, mehr = {}) => pruefeTag({ termine, ...mehr }, H).map(x => x.regel);
const FAHRT = (von, bis, text = '') => T('Fahrt von A nach B', von, bis, { ort: '', text });

test('ruhiger Tag: nichts', () => {
  assert.deepEqual(regeln([T('A', '09:00', '10:00', { text: '[Weg] ab 8:20 · 30 Min' }), T('B', '14:00', '15:00')]), []);
  assert.deepEqual(pruefe({ heute: H }, { jetzt: 600 }), []);
});
test('zu spät und Tippfehler bei der Abfahrt', () => {
  assert.deepEqual(regeln([T('A', '09:00', '10:00', { text: '[Weg] ab 8:40 · 30 Min' })]), ['spaet']);
  assert.deepEqual(regeln([T('A', '09:00', '10:00', { text: '[Weg] ab 18:20' })]), ['spaet']);
});
test('Abfahrt vor oder gleich nach dem Ende des vorigen Termins', () => {
  const tag = ab => [T('A', '09:00', '10:00'), T('B', '11:00', '12:00', { text: `[Weg] ab ${ab} · 20 Min` })];
  assert.deepEqual(regeln(tag('9:55')), ['aufbruch']);
  assert.match(pruefeTag({ termine: tag('10:01') }, H)[0].text, /nur 1 Minute\./);
  assert.deepEqual(regeln(tag('10:03')), []);
});
test('Fahrt: während eines Termins, zu spät an, doppelt geteilt', () => {
  assert.deepEqual(regeln([T('A', '09:00', '10:00'), FAHRT('09:50', '10:30')]), ['fahrt']);
  assert.deepEqual(regeln([FAHRT('08:30', '09:10'), T('A', '09:00', '10:00')]), ['fahrt']);
  assert.deepEqual(regeln([FAHRT('08:00', '08:40'), FAHRT('08:10', '08:50'), T('A', '09:00', '10:00')]), ['fahrt']);
  assert.deepEqual(regeln([FAHRT('08:00', '08:40'), T('A', '09:00', '10:00')]), []);
  assert.equal(regeln([FAHRT('08:00', '08:40'), FAHRT('08:00', '08:40'), T('A', '09:00', '10:00')]).length, 1);
});
test('Termin fällt aus, Fahrt steht noch; außer sie gehört zu einem anderen', () => {
  const aus = T('Fällt aus: A', '09:00', '10:00');
  assert.deepEqual(regeln([FAHRT('08:00', '08:40'), aus]), ['fahrtweg']);
  assert.deepEqual(regeln([FAHRT('08:00', '08:40'), aus, T('B', '09:15', '10:00')]), []);
});
test('knapper Umstieg, Fußweg dazwischen zählt nicht', () => {
  const t = b => `10:00 von Nordplatz Bus 14 Richtung Süd -> 10:10 Markt\n${b}`;
  assert.deepEqual(regeln([FAHRT('10:00', '10:30', t('10:12 von Markt Stadtbahn 4 Richtung West -> 10:30 Hafen'))]), ['umstieg']);
  assert.deepEqual(regeln([FAHRT('10:00', '10:30', t('10:13 von Markt Stadtbahn 4 Richtung West -> 10:30 Hafen'))]), []);
});
test('Überschneidung und Doppeltes; Unterricht untereinander zählt nicht', () => {
  assert.deepEqual(regeln([T('A', '09:00', '10:00'), T('B', '09:30', '11:00')]), ['termine']);
  assert.deepEqual(regeln([T('A', '09:00', '10:00', { ort: 'x' }), T('a ', '09:00', '10:00', { ort: 'x' })]), ['doppelt']);
  assert.deepEqual(regeln([T('M', '09:00', '10:00', { farbe: '7' }), T('D', '09:30', '10:15', { farbe: '7' })]), []);
  assert.deepEqual(regeln([T('A', '09:00', '10:00'), T('B', '10:00', '11:00')]), []);
});
test('Erinnerung mitten im Termin, nicht am Rand und nicht ohne Uhrzeit', () => {
  const termine = [T('A', '09:00', '10:00')], a = faellig => ({ termine, aufgaben: [{ id: '1', inhalt: 'Q', faellig }] });
  assert.deepEqual(regeln(termine, a(H + 'T09:30')), ['aufgabe']);
  for (const f of [H + 'T10:00', H + 'T09:00', H, M + 'T09:30', '']) assert.deepEqual(regeln(termine, a(f)), []);
});
test('fehlender Ort, außer ein Standardweg oder eine Ortsregel kennt ihn', () => {
  const termine = [T('Kino', '19:00', '21:00', { ort: '' })];
  assert.deepEqual(regeln(termine), ['ort']);
  assert.deepEqual(regeln(termine, { orte: [{ wenn: 'kino', ort: 'Stadtmitte' }] }), []);
  assert.deepEqual(regeln(termine, { standards: [{ von: 'Zuhause', nach: 'Kino', beginn: '', nachEnde: '', wegzeit: 20 }] }), []);
});
test('dichter Tag ab 8 Stunden ohne Lücke von 20 Minuten', () => {
  assert.deepEqual(regeln([T('A', '08:00', '12:00', { ort: 'x' }), T('B', '12:15', '16:00', { ort: 'x' })]), ['dicht']);
  assert.deepEqual(regeln([T('A', '08:00', '12:00', { ort: 'x' }), T('B', '12:20', '16:00', { ort: 'x' })]), []);
});
test('Nacht: nur ab 15 Uhr, früherer Wecker, kurze Nacht, fehlende Weckzeit', () => {
  const tagH = T('A', '09:00', '10:00', { text: '[Weg] ab 8:30 · 20 Min' }), spaet = T('Konzert', '20:00', '23:30', { text: '[Weg] ab 19:30 · 20 Min' });
  const frueh = T('B', '06:30', '08:00', { text: '[Weg] ab 6:00 · 20 Min' }, M), d = { heute: H, termine: [tagH, spaet, frueh] };
  const nacht = (daten, jetzt) => pruefe(daten, { jetzt }).map(x => x.regel);
  assert.deepEqual(nacht(d, 899), []);
  assert.deepEqual(nacht(d, 900), ['frueher', 'nacht']);
  assert.match(pruefe(d, { jetzt: 900 })[1].text, /nur 6 Std\. 18 Min\. dazwischen/);
  assert.deepEqual(nacht({ heute: H, termine: [T('B', '08:00', '09:00', {}, M)] }, 1200), ['wecker']);
});
test('Vorbei ist vorbei; Regeln und einzelne Funde lassen sich ausblenden; Reihenfolge', () => {
  const d = { heute: H, termine: [T('A', '09:00', '10:00'), T('B', '09:30', '11:00'), T('Kino', '19:00', '21:00', { ort: '' })] };
  assert.deepEqual(pruefe(d, { jetzt: 0 }).map(x => x.regel), ['termine', 'ort']);
  assert.deepEqual(pruefe(d, { jetzt: 700 }).map(x => x.regel), ['ort']);
  assert.deepEqual(pruefe(d, { jetzt: 0, aus: ['ort'] }).map(x => x.regel), ['termine']);
  assert.deepEqual(pruefe(d, { jetzt: 0, weg: [pruefe(d, { jetzt: 0 })[0].key] }).map(x => x.regel), ['ort']);
});
test('Karte: morgen erst ab 15 Uhr, nur Wichtiges', () => {
  const d = { heute: H, termine: [T('Kino', '19:00', '21:00', { ort: '' }), T('A', '09:00', '10:00', {}, M), T('B', '09:30', '11:00', {}, M)] }, k = jetzt => fuerKarte(pruefe(d, { jetzt }), jetzt).map(x => x.regel);
  assert.deepEqual([k(410), k(899)], [[], []]);
  assert.deepEqual(k(900), ['termine', 'wecker']);
  assert.deepEqual(fuerKarte([{ schwere: 3, tag: 'heute', app: true }], 1000), []);
});
test('Fehlende Weckzeit widerspricht dem Standardweg nicht', () => {
  const d = { heute: H, termine: [T('B', '08:00', '09:00', {}, M)] }, text = x => pruefe({ ...d, ...x }, { jetzt: 1200 })[0].text;
  assert.match(text({}), /^Morgen beginnt „B“ um 8:00\./);
  assert.match(text({ standards: [{ von: 'Zuhause', nach: 'Ort B', beginn: '', nachEnde: '', wegzeit: 40 }] }), /^Morgen gehst du etwa um 7:20 los\./);
});
test('alte Daten', () => {
  assert.deepEqual(pruefe({ heute: H }, { jetzt: 0, alter: 179 }), []);
  assert.match(pruefe({ heute: H }, { jetzt: 0, alter: 200 })[0].text, /3 Std\. alt/);
});
test('Jahreswechsel und jede Regel hat einen Namen', () => {
  assert.equal(pruefe({ heute: '2026-12-31', termine: [T('A', '09:00', '10:00', {}, '2027-01-01'), T('B', '09:30', '10:00', {}, '2027-01-01')] }, { jetzt: 0 })[0].tag, 'morgen');
  assert.equal(new Set(REGELN.map(r => r.id)).size, REGELN.length);
});
