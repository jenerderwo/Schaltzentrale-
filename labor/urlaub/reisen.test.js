import test from 'node:test';
import assert from 'node:assert/strict';
import { ausVorlagen, beschreibung, deuteVorlagen, ergaenzeListen, listenName, ordneReisen, leseReisezeit, passendeLaenge, relevant, standardListen, standardReise, zeitAusKopf } from './reisen.js';
const Z = (von, bis) => ({ von, bis }), D = (id, titel = 'Packliste ' + id) => ({ id, titel });
test('Laufende Reise zuerst, dann die nächste, dann ohne Datum, dann vergangene', () => {
  const zeiten = { alt: Z('2026-05-01', '2026-05-03'), aelter: Z('2025-05-01', '2025-05-03'), spaet: Z('2027-08-01', '2027-08-09'), jetzt: Z('2026-12-28', '2027-01-03'), bald: Z('2027-02-01', '2027-02-02') };
  const r = ordneReisen(['aelter', 'spaet', 'frei', 'alt', 'bald', 'jetzt'].map(x => D(x)), id => zeiten[id] || null, '2027-01-01');
  assert.deepEqual([r.anstehend, r.ohne, r.vorbei].map(l => l.map(x => x.id)), [['jetzt', 'bald', 'spaet'], ['frei'], ['alt', 'aelter']]);
  assert.equal(standardReise(r), 'jetzt');
  assert.equal(standardReise(ordneReisen([D('alt'), D('frei')], id => zeiten[id] || null, '2027-01-04')), 'frei');
  assert.equal(standardReise(ordneReisen([D('alt')], id => zeiten[id], '2027-01-04')), 'alt');
  assert.equal(standardReise(ordneReisen([], () => null, '2027-01-04')), '');
});
test('Zeitraum ohne Jahr richtet sich nach der letzten Änderung des Dokuments', () => {
  const k = ['Hallo', '30.12. bis 5.1.'];
  assert.equal(zeitAusKopf(k, Date.UTC(2027, 0, 3), '2027-11-01').von, '2026-12-30');
  assert.equal(zeitAusKopf(k, undefined, '2027-11-01').von, '2027-12-30');
  assert.deepEqual(zeitAusKopf(['3.8.2027 bis 10.8.2027'], undefined, '2027-01-01'), Z('2027-08-03', '2027-08-10'));
  assert.equal(zeitAusKopf([], 1, '2027-11-01'), null);
});
const H = text => ({ text, titel: true }), P = text => ({ text });
const DOK = [H('Urlaub: Listen und Erkenntnisse'), H('Erkenntnisse aus Reisen'), H('Seeland'), P('Lampe'), H('Listen zum Kopieren'), H('Immer'), P('Ein Vorschlag.'), P('Mia:'), P('Ausweis'), { text: 'Altes', durch: true }, P('Alex:'), P('Ausweis'),
  H('Kurz: 1 bis 3 Nächte'), P('Mia:'), P('1 Hose'), H('Eine Woche: 4 bis 8 Nächte'), P('Mia:'), P('2 Hosen'), P('ausweis'), H('Lang: ab 9 Nächten'), P('Wie eine Woche. Zusätzlich:'), P('Gemeinsam:'), P('Waschmittel'), H('Selbst kochen'), P('Einkaufen:'), P('Nudeln')];
test('Vorlagen: Blöcke, Länge nach Nächten, zusammengelegt ohne Doppeltes', () => {
  const b = deuteVorlagen(DOK);
  assert.deepEqual(b.map(x => [x.name.split(':')[0], x.art, x.plus]), [['Immer', 'immer', false], ['Kurz', 'laenge', false], ['Eine Woche', 'laenge', false], ['Lang', 'laenge', true], ['Selbst kochen', 'extra', false]]);
  assert.deepEqual([null, 0, 3, 4, 8, 9, 30].map(n => passendeLaenge(b, n).split(':')[0]), ['', 'Kurz', 'Kurz', 'Eine Woche', 'Eine Woche', 'Lang', 'Lang']);
  const t = (n, x) => ausVorlagen(b, passendeLaenge(b, n), x).map(l => l.name + '=' + l.dinge.map(d => d.text).join(',')).join(' ');
  assert.equal(t(null), 'Mia=Ausweis Alex=Ausweis');
  assert.equal(t(2), 'Mia=Ausweis,1 Hose Alex=Ausweis');
  assert.equal(t(10, ['Selbst kochen']), 'Mia=Ausweis,2 Hosen Alex=Ausweis Gemeinsam=Waschmittel Einkaufen=Nudeln');
  assert.deepEqual(deuteVorlagen([]), []);
  const mitTag = deuteVorlagen([...DOK, H('Tagesausflug'), P('Mia:'), P('Brotzeit')]);
  assert.deepEqual([0, 1, 12].map(n => passendeLaenge(mitTag, n).split(':')[0]), ['Tagesausflug', 'Kurz', 'Lang']);
  assert.deepEqual(ausVorlagen(mitTag, 'Tagesausflug').map(l => l.dinge.map(d => d.text)), [['Brotzeit']]);
});
test('Ein einzelner Tag ist auch ein Zeitraum', () => {
  for (const s of ['Tagesausflug am 3.8.2027', 'am 3.8.', '3.8.']) assert.deepEqual(leseReisezeit(s, '2027-01-01'), Z('2027-08-03', '2027-08-03'), s);
  assert.equal(leseReisezeit('3.8. bis 10.8.', '2027-01-01').bis, '2027-08-10');
  assert.equal(leseReisezeit('Treffpunkt 3.8. um 10', '2027-01-01'), null);
});
test('Erkenntnisse: nur erkennbar Unpassendes fällt zurück, „immer“ nie', () => {
  const r = 'Seeland, August 2026', l = ['Im Seeland kein Bargeld am Automaten', 'Dicke Socken doppelt', 'IMMER Badesachen, auch im Winter', 'Sonnencreme reicht nicht', 'Beim Tagesausflug früher los', 'Bettwäsche mitbringen'].map(text => ({ text, reise: r }));
  const p = (ort, zeit) => relevant(l, { ort, zeit }).passt.map(x => l.findIndex(y => y.text === x.text)).join('');
  assert.equal(p('Bergdorf', Z('2027-08-01', '2027-08-05')), '2135');
  assert.equal(p('Bergdorf', Z('2026-12-28', '2027-01-03')), '215');
  assert.equal(p('Neustadt', Z('2027-08-01', '2027-08-01')), '2134');
  assert.equal(p('Seelander Hütte', Z('2027-08-01', '2027-08-05')), '01235');
  assert.equal(p('Bergdorf', null), '21345');
  const x = relevant(l, { ort: 'Bergdorf', zeit: null }); assert.equal(x.passt.length + x.weitere.length, l.length);
});
test('Beschreibung: aus dem Dokument gelesen, holt passende Erkenntnisse nach vorn', () => {
  assert.equal(beschreibung(['3.8.2027 bis 10.8.2027', 'Wandern mit Zelt'], '2027-01-01'), 'Wandern mit Zelt');
  const l = ['Dicke Socken doppelt', 'Zum Wandern im Winter Grödel', 'Im Zelt wird es kalt'].map(text => ({ text, reise: 'Seeland' })), zeit = Z('2027-08-01', '2027-08-05');
  assert.deepEqual(relevant(l, { ort: 'Bergdorf', zeit, was: 'Wir wollen wandern' }).passt.map(x => l.findIndex(y => y.text === x.text)), [1, 0, 2]);
  assert.deepEqual(relevant(l, { ort: 'Bergdorf', zeit }).passt.map(x => l.findIndex(y => y.text === x.text)), [0, 2]);
});
test('Feste Listen kommen aus „Immer“ und fehlen nie, außer das Dokument hat keine Listen', () => {
  const namen = standardListen(deuteVorlagen([H('Immer'), P('Mia:'), P('a'), P('Alex:'), P('Gemeinsam:')]));
  assert.deepEqual(namen, ['Mia', 'Alex']);
  assert.deepEqual(ergaenzeListen([{ name: 'alex', nr: 3 }], namen).map(l => [l.name, !!l.fehlt]), [['Mia', true], ['alex', false]]);
  assert.deepEqual(ergaenzeListen([{ name: 'Liste', nr: -1 }], namen).length, 1);
  assert.equal(listenName(' Keller: unten '), 'Keller unten');
});
