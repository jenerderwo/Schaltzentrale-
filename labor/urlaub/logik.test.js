import test from 'node:test';
import assert from 'node:assert/strict';
import { erstMorgens, absaetzeAus, alsText, amWeg, deute, fehltVielleicht, fuerNaechste, leseZeitraum, mitWartenden, offen, reisestand, schonDrauf, ziel } from './logik.js';

const A = (text, mehr) => ({ text, durch: false, titel: false, kasten: false, ...mehr });
const doc = [A('Mia:'), A(''), A('2X Schwimmflossen'), A('Kompass ', { durch: true }), A(''), A('Keller:'), A('Angel'), A('✓ Schlitten'), A('- Seil')];

test('Listen aus Überschriften mit Doppelpunkt, Leerzeilen zählen nicht', () => {
  const r = deute(doc);
  assert.deepEqual(r.listen.map(l => [l.name, l.dinge.map(d => [d.text, d.da])]), [['Mia', [['2X Schwimmflossen', false], ['Kompass', true]]], ['Keller', [['Angel', false], ['Schlitten', true], ['Seil', false]]]]);
  assert.equal(r.listen[1].dinge[0].nr, 6);
  assert.deepEqual(offen(r.listen[1]).map(d => d.text), ['Angel', 'Seil']);
});
test('Überschrift-Format ohne Doppelpunkt, Kopfzeilen davor, Googles Kästchen', () => {
  const r = deute([A('30.12. bis 5.1.'), A('Alex', { titel: true }), A('Drachen', { kasten: true })]);
  assert.deepEqual([r.kopf, r.listen[0].name, r.kaestchen], [['30.12. bis 5.1.'], 'Alex', true]);
});
test('„Snacks: Nüsse“ und „xylophon“ bleiben Dinge', () => {
  assert.deepEqual(deute([A('Alex:'), A('Snacks: Nüsse'), A('Xylophon')]).listen[0].dinge.map(d => [d.text, d.da]), [['Snacks: Nüsse', false], ['Xylophon', false]]);
});
test('leeres Dokument und Dokument ohne Überschriften', () => {
  assert.deepEqual(deute([]).listen, []);
  assert.deepEqual(deute().listen, []);
  assert.deepEqual(deute([A('Zelt'), A('Seil')]).listen.map(l => [l.name, l.dinge.length]), [['Liste', 2]]);
});
test('Wartende Änderungen wirken sofort, das Original bleibt', () => {
  const r = deute(doc), s = mitWartenden(r, [{ art: 'haken', liste: 'Mia', roh: '2X Schwimmflossen', nr: 2, an: true }, { art: 'neu', liste: 'Keller', text: 'Lampe' }, { art: 'neu', liste: 'Keller', text: 'angel' }, { art: 'neu', liste: 'weg', text: 'x' }]);
  assert.equal(s.listen[0].dinge[0].da, true);
  assert.equal(r.listen[0].dinge[0].da, false);
  assert.deepEqual(s.listen[1].dinge.map(d => d.text), ['Angel', 'Schlitten', 'Seil', 'Lampe']);
});
test('gleiche Zeile zweimal: es zählt die angetippte', () => {
  const r = deute([A('A:'), A('Decke'), A('Decke')]);
  assert.deepEqual(mitWartenden(r, [{ art: 'haken', liste: 'A', roh: 'Decke', nr: 2, an: true }]).listen[0].dinge.map(d => d.da), [false, true]);
});
test('schon auf einer Liste', () => { assert.equal(schonDrauf(deute(doc).listen, ' kompass'), 'Mia'); assert.equal(schonDrauf(deute(doc).listen, 'Komp'), ''); });
test('Ziel aus dem Titel', () => { assert.equal(ziel('Packliste Seeland 2027'), 'Seeland'); assert.equal(ziel('Packliste'), 'Packliste'); assert.equal(ziel('Bad Muster – Packliste'), 'Bad Muster'); });
test('Zeitraum', () => {
  const h = '2026-12-23', z = (s, d = h) => { const r = leseZeitraum(s, d); return r && r.von + ' ' + r.bis; };
  assert.equal(z('30.12. bis 5.1.'), '2026-12-30 2027-01-05');
  assert.equal(z('30.12.–5.'), '2026-12-30 2027-01-05');
  assert.equal(z('30. bis 5. Januar'), '2026-12-30 2027-01-05');
  assert.equal(z('30.12. bis 5.1.', '2027-01-01'), '2026-12-30 2027-01-05');
  assert.equal(z('30.12. bis 5.1.', '2027-01-06'), '2027-12-30 2028-01-05');
  assert.equal(leseZeitraum('30.12. bis 5.1.', '2027-02-20', 60).bis, '2027-01-05');
  assert.equal(leseZeitraum('30.12. bis 5.1.', '2027-04-01', 60).bis, '2028-01-05');
  assert.equal(z('3. bis 10. August 2027'), '2027-08-03 2027-08-10');
  assert.equal(z('30.12.2026 – 05.01.2027'), '2026-12-30 2027-01-05');
  assert.equal(z('31.2. bis 3.3.'), null);
  assert.equal(z('nächste Woche'), null);
  assert.equal(z(''), null);
});
test('Reisestand', () => {
  const z = { von: '2026-12-30', bis: '2027-01-05' };
  assert.deepEqual(['2026-12-25', '2026-12-29', '2026-12-30', '2027-01-02', '2027-01-04', '2027-01-05', '2027-01-06'].map(h => reisestand(z, h).text),
    ['Noch 5 Tage', 'Morgen geht es los', 'Heute geht es los', 'Noch 3 Tage dort', 'Noch 1 Tag dort', 'Heute geht es zurück', 'Die Reise ist vorbei']);
  assert.equal(reisestand(null, '2026-12-23').phase, 'offen');
});
test('Vorschläge nur für das, was nirgends steht', () => {
  const l = deute([A('A:'), A('Personalausweis'), A('Handykabel'), A('Hausschuhe')]).listen, v = fehltVielleicht(l, ['Regenjacke']);
  for (const x of ['Ausweis', 'Ladekabel', 'Hausschuhe', 'Regenjacke']) assert.ok(!v.includes(x), x);
  assert.ok(v.includes('Medikamente'));
});
test('Ort einer Liste steht im Kalender', () => {
  const l = deute(doc).listen, T = (titel, beginn, ort = '') => ({ titel, beginn, ort });
  assert.deepEqual(amWeg(l, [T('Besuch', '2026-12-24T15:00', 'Keller Oma')], '2026-12-23'), [{ liste: 'Keller', tag: '2026-12-24', titel: 'Besuch' }]);
  assert.deepEqual(amWeg(l, [T('Fällt aus: Keller', '2026-12-24T15:00')], '2026-12-23'), []);
  assert.deepEqual(amWeg(l, undefined, '2026-12-23'), []);
});
test('nächste Reise: Dabei Gewesenes bleibt, Einkäufe nicht', () => {
  const n = fuerNaechste(deute([...doc, A('Einkaufen:'), A('Milch', { durch: true })]).listen);
  assert.deepEqual(absaetzeAus(n), ['Mia:', 'Kompass', '', 'Keller:', 'Schlitten', '', 'Einkaufen:', '']);
  assert.deepEqual(absaetzeAus(fuerNaechste(deute([A('A:'), A('Zelt')]).listen)), ['A:', 'Zelt', '']);
});
test('als Nachricht', () => { assert.equal(alsText('P', deute([A('A:'), A('x1'), A('y', { durch: true })]).listen), 'P\n\nA:\n– x1\n✓ y'); });
test('Am Abend davor: was erst morgens in die Tasche kann', () => {
  const g = t => erstMorgens({ text: t });
  for (const t of ['Zahnbürste', 'Ladekabel', 'Ziegenkäse', '3 Milch', 'Sonnenbrille']) assert.ok(g(t), t);
  for (const t of ['Bettwäsche', 'Schlafsack', 'Butterbrotdose', 'Brillenetui', 'Karten zum Spielen']) assert.ok(!g(t), t);
});
