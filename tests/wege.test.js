import test from 'node:test';
import assert from 'node:assert/strict';
import { alsStandard, fahrtFuer, heimLohnt, istOffen, leseWeg, min, schreibeWeg, setzeZeile, standardFuer, wegeDesTages } from '../logik/wege.js';
import { anwenden } from '../logik/befehle.js';
const T = (key, art, von, bis, mehr = {}) => ({ key, art, titel: key, von: min(von), bis: min(bis), ort: '', text: '', ...mehr });
const S = (von, nach, mehr = {}) => ({ von, nach, beginn: '', nachEnde: '', abfahrt: '', wegzeit: 0, notiz: '', ...mehr });
const REGELN = [{ wenn: 'werk', ort: 'Werkstatt' }, { wenn: 'alex', ort: 'Alex', nurOhneOrt: true }];
const kurz = w => w.map(x => `${x.art}: ${x.von} → ${x.nach}`);
const schule = T('Bio', 'schule', '08:00', '15:00'), werk = T('Werk', 'termin', '16:00', '18:00');

test('Wege zwischen Orten, gleicher Ort braucht keinen', () => {
  const tag = [schule, T('Mathe', 'schule', '15:00', '15:05'), werk, T('Putzen', 'routine', '20:00', '20:10')];
  assert.deepEqual(kurz(wegeDesTages(tag, {}, REGELN)), ['Weg: Zuhause → Schule', 'Weg: Schule → Werkstatt', 'Weg: Werkstatt → Zuhause']);
  assert.deepEqual(kurz(wegeDesTages([schule], { start: 'Alex' }, REGELN)), ['Weg: Alex → Schule', 'Danach: Schule → Zuhause']);
  assert.deepEqual(kurz(wegeDesTages([T('Essen mit Alex', 'termin', '19:00', '21:00')], { ende: 'Alex' }, REGELN)), ['Weg: Zuhause → Alex']);
});
test('Zwischendurch nach Hause teilt den Weg', () => {
  assert.deepEqual(kurz(wegeDesTages([schule, werk], { zuhause: ['Werk'] }, REGELN)), ['Weg: Zuhause → Schule', 'Danach: Schule → Zuhause', 'Weg: Zuhause → Werkstatt', 'Danach: Werkstatt → Zuhause']);
});
test('Standard: genauester zuerst; mit Abfahrt nur für diese Uhrzeiten', () => {
  const standards = [S('Schule', 'Werkstatt', { wegzeit: 30 }), S('Schule', 'Werkstatt', { beginn: '16:00', nachEnde: '15:00', abfahrt: '15:11' })];
  const weg = ende => wegeDesTages([{ ...schule, bis: min(ende) }, werk], {}, REGELN)[1];
  assert.equal(standardFuer(weg('15:00'), standards).abfahrt, '15:11');
  assert.equal(standardFuer(weg('13:00'), standards).wegzeit, 30);
  assert.deepEqual(alsStandard(weg('15:00'), { abfahrt: '15:19', wegzeit: 25, notiz: '' }), S('Schule', 'Werkstatt', { beginn: '16:00', nachEnde: '15:00', abfahrt: '15:19', wegzeit: 25 }));
  assert.deepEqual(alsStandard(weg('15:00'), { abfahrt: '', wegzeit: 25, notiz: '' }), S('Schule', 'Werkstatt', { wegzeit: 25 }));
});
test('Heim-Vorschlag nur, wenn mindestens 30 Minuten zu Hause bleiben', () => {
  const standards = [S('Schule', 'Zuhause', { wegzeit: 60 }), S('Zuhause', 'Werkstatt', { wegzeit: 45 })];
  const weg = ende => wegeDesTages([{ ...schule, bis: min(ende) }, werk], {}, REGELN)[1];
  assert.equal(heimLohnt(weg('15:00'), standards), null);
  assert.deepEqual(heimLohnt(weg('13:00'), standards), { luecke: 180, zuhause: 75 });
});
test('Eine Fahrt im Kalender oder eine eingetragene Zeile klärt den Weg', () => {
  const fahrt = T('F', 'fahrt', '15:19', '15:40'), tag = [schule, fahrt, werk], [hin, weiter] = wegeDesTages(tag, {}, REGELN);
  assert.equal(fahrtFuer(weiter, tag), fahrt);
  assert.deepEqual([istOffen(hin, tag), istOffen(weiter, tag)], [true, false]);
  hin.speicher.text = '[Weg] übersprungen';
  assert.equal(istOffen(hin, tag), false);
  schule.text = '';
});
test('Zeilen lesen, schreiben und ersetzen', () => {
  const r = { abfahrt: '07:13', wegzeit: 47, notiz: 'Bus · Bäcker' };
  assert.equal(schreibeWeg(r), 'ab 7:13 · 47 Min · Bus · Bäcker');
  assert.deepEqual(leseWeg(schreibeWeg(r)), r);
  assert.equal(setzeZeile('A\n[Weg] alt\nB', 'Weg', 'neu'), 'A\n[Weg] neu\nB');
  assert.equal(setzeZeile('A<br>B', 'Danach', 'x'), 'A<br>B<br>[Danach] x');
  assert.equal(setzeZeile('', 'Weg', 'x'), '[Weg] x');
});
test('Befehle wirken sofort auf den Stand', () => {
  const s = { termine: [{ id: 'i', beginn: 'b1', titel: 'T', text: '' }, { id: 'i', beginn: 'b2', titel: 'T', text: '' }], standards: [S('A', 'B', { wegzeit: 1 })], routinen: [{ id: 'r' }] };
  const n = anwenden(s, [{ art: 'faelltaus', termin: { id: 'i', beginn: 'b2' } }, { art: 'weg', termin: { id: 'i', beginn: 'b1' }, zeile: 'Weg', angabe: 'x' }, { art: 'standard', weg: S('A', 'B', { wegzeit: 2 }) }, { art: 'erledigt', id: 'r' }, { art: 'tag', datum: 'd', angabe: { start: 'Q' } }, { art: 'hinweisweg', key: 'k', um: 'z' }]);
  assert.deepEqual(n.termine.map(t => t.titel + t.text), ['T[Weg] x', 'Fällt aus: T']);
  assert.deepEqual([n.standards.map(x => x.wegzeit), n.routinen, n.tage, n.hinweiseWeg], [[2], [], { d: { start: 'Q' } }, { k: 'z' }]);
});
test('Kurzer Termin mitten in einem langen am selben Ort: der Heimweg beginnt nach dem langen', () => {
  const lang = T('Werkstatt', 'termin', '14:00', '18:00'), kurz = { ...T('Kunde', 'termin', '17:00', '17:15'), ort: '' }, regeln = [{ wenn: 'werkstatt', ort: 'W' }, { wenn: 'kunde', ort: 'W' }];
  const heim = text => wegeDesTages([lang, { ...kurz, text }], {}, regeln).at(-1);
  assert.equal(heim('').herkunft, lang);
  assert.equal(heim('[Danach] 20 Min').herkunft.titel, 'Kunde');
});
