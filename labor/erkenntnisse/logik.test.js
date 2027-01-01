// Prüft die Deutung und spielt das Schreiben mit dem echten Skript-Teil der Packliste und nachgebautem Google Docs durch.
import test from 'node:test';
import assert from 'node:assert/strict';
import { absatz, lade } from '../urlaub/docs-nachbau.js';
import { befehle, deute, istErkenntnisDokument, mitWartenden, reiseName, suche } from './logik.js';

const H = text => absatz(text, { heading: 'H' }), P = text => absatz(text, { typ: 'L', glyph: '•' });
const dokument = () => ({ e: { titel: 'Urlaub – Packlisten und Erkenntnisse', teile: [H('Urlaub: Listen und Erkenntnisse'), absatz('Für Mia und Alex.'), H('Erkenntnisse aus vergangenen Urlauben'), absatz('Neue Reisen kommen hier darunter.'), H('Seeland, August 2026'), P('Lampe: immer mitnehmen'), P('Alter Punkt'), H('Listen zum Kopieren'), H('Immer'), absatz('Mia:'), P('Ladekabel')] } });
const b = (reise, text, n) => ({ uuid: 'u' + n, kopf: 'k' + n, reise, text });
const lesen = (s, l = []) => s.ruf({ art: 'lesen', id: 'e', befehle: l });

test('liest nur den Abschnitt, nicht die Listen danach', () => {
  const g = deute(lesen(lade(dokument())).absaetze);
  assert.equal(g.abschnitt.nr, 2);
  assert.deepEqual(g.reisen.map(r => [r.name, r.punkte.map(p => p.text)]), [['Seeland, August 2026', ['Lampe: immer mitnehmen', 'Alter Punkt']]]);
});
test('Durchgestrichenes zählt nicht, ohne Abschnitt und leer geht es auch', () => {
  assert.deepEqual(deute([{ text: 'Erkenntnisse', titel: true }, { text: 'A:' }, { text: 'x', durch: true }, { text: 'y' }]).reisen[0].punkte.map(p => p.text), ['y']);
  assert.deepEqual(deute([{ text: 'Immer', titel: true }]), { abschnitt: null, reisen: [] });
  assert.deepEqual(deute(), { abschnitt: null, reisen: [] });
});
test('neuer Punkt landet bei seiner Reise', () => {
  const s = lade(dokument()), g = deute(lesen(s).absaetze), r = lesen(s, befehle(g, [b('Seeland, August 2026', 'Regenschirm', 1)]));
  assert.deepEqual(r.ergebnisse, { u1: 'ok' });
  assert.deepEqual(deute(r.absaetze).reisen[0].punkte.at(-1).text, 'Regenschirm');
  assert.equal(r.absaetze.at(-1).text, 'Ladekabel');
});
test('neue Reise: Überschrift nur einmal, steht oben, Punkte darunter; zweimal geschickt ändert nichts', () => {
  const s = lade(dokument()), g = deute(lesen(s).absaetze), l = befehle(g, [b('Bergdorf', 'eins', 1), b('bergdorf', 'zwei', 2)]);
  assert.equal(l.length, 3);
  lesen(s, l);
  const r = deute(lesen(s, l).absaetze);
  assert.deepEqual(r.reisen.map(x => [x.name, x.punkte.map(p => p.text)]), [['Bergdorf', ['eins', 'zwei']], ['Seeland, August 2026', ['Lampe: immer mitnehmen', 'Alter Punkt']]]);
});
test('Wartendes ist schon zu sehen', () => {
  const g = deute(lesen(lade(dokument())).absaetze);
  assert.deepEqual(mitWartenden(g, [b('Bergdorf', 'eins', 1), b('Seeland, August 2026', 'alter punkt', 2)]).map(r => [r.name, r.punkte.length]), [['Bergdorf', 1], ['Seeland, August 2026', 2]]);
  assert.equal(g.reisen.length, 1);
});
test('Namen', () => {
  assert.equal(reiseName('  See: land  '), 'See land');
  assert.equal(reiseName('x'.repeat(60)).length, 39);
  assert.ok(istErkenntnisDokument('Urlaub – Packlisten und Erkenntnisse') && !istErkenntnisDokument('Packliste Seeland'));
});
test('ändern: alter Punkt durchgestrichen, neuer bei derselben Reise; löschen nur gestrichen', () => {
  const d = dokument(), s = lade(d), g = deute(lesen(s).absaetze), [lampe, alt] = g.reisen[0].punkte, name = g.reisen[0].name;
  const l = [{ ...b(name, 'Zwei Lampen', 1), alt: lampe }, { uuid: 'u2', reise: name, alt }];
  assert.deepEqual(mitWartenden(g, l)[0].punkte.map(p => p.text), ['Zwei Lampen']);
  const r = lesen(s, befehle(g, l));
  assert.deepEqual(r.ergebnisse, { 'u1-alt': 'ok', u1: 'ok', u2: 'ok' });
  assert.deepEqual(deute(r.absaetze).reisen[0].punkte.map(p => p.text), ['Zwei Lampen']);
  assert.deepEqual(r.absaetze.slice(5, 8).map(a => [a.text, a.durch]), [['Lampe: immer mitnehmen', true], ['Alter Punkt', true], ['Zwei Lampen', false]]);
});
test('Suche über Text und Reise', () => {
  const reisen = deute(lesen(lade(dokument())).absaetze).reisen;
  assert.deepEqual(suche(reisen, 'LAMPE seeland').map(x => x.punkt.text), ['Lampe: immer mitnehmen']);
  assert.deepEqual([suche(reisen, '  ').length, suche(reisen, 'seeland').length, suche(reisen, 'xyz').length], [0, 2, 0]);
});
