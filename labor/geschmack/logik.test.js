import test from 'node:test';
import assert from 'node:assert/strict';
import { gemocht, paare, richtung, treffer, ueberblick, wiederentdecken, wochen } from './logik.js';

const K = ['Datum', 'Künstler', 'Titel', 'Eigenschaften', 'Reaktion', 'Spotify-Kennung', 'Herkunft'];
const heute = '2027-03-10';
const s = (Datum, k, e, r) => [Datum, k, 'T ' + Datum, e, r, 'spotify:track:x', 'Profil'];
const songs = [K, s('2027-01-01', 'Alt', 'roh', 'Like'), s('2027-03-01', 'Alt', 'warm; roh', 'gehört'), s('2027-03-09', 'Neu', 'warm; leise', 'Like'), s('2027-03-10', 'Neu 2', 'warm; laut', 'entfernt'), s('2027-03-11', 'Morgen', 'x', 'Like'), s('', 'Ohne Datum', 'x', 'Like')];

test('Überblick zählt nur den Zeitraum und nur wirklich neue Künstler', () => {
  assert.deepEqual(ueberblick({ songs, heute, tage: 30 }), { songs: 3, likes: 1, weg: 1, uebersprungen: 0, neueKuenstler: 2 });
  assert.deepEqual(ueberblick({ songs: [], heute, tage: 30 }), { songs: 0, likes: 0, weg: 0, uebersprungen: 0, neueKuenstler: 0 });
});
test('Richtung vergleicht mit dem damaligen Wissen', () => {
  const r = richtung({ songs, notizen: [], gewichte: [['Eigenschaft', 'Startwert'], ['roh', 0]] }, heute, 7), leise = r.find(x => x.name === 'leise');
  assert.ok(leise.wert > 0.27 && leise.veraenderung === leise.wert);
  assert.ok(r.find(x => x.name === 'laut').veraenderung < 0);
  assert.deepEqual(richtung({ songs: [], notizen: [], gewichte: [] }, heute, 7), []);
});
test('Trefferquote und Mindestzahl', () => {
  assert.deepEqual(treffer({ songs, heute, tage: 30, mindestens: 3 }), [{ name: 'warm', songs: 3, likes: 1, quote: 1 / 3 }]);
});
test('Paare: nur, wenn sie gemeinsam deutlich besser sind', () => {
  const S = [K, ...Array.from({ length: 5 }, () => s(heute, 'A', 'a; b', 'Like')), ...Array.from({ length: 5 }, () => s(heute, 'A', 'a', 'gehört')), ...Array.from({ length: 5 }, () => s(heute, 'A', 'b', 'gehört'))];
  assert.deepEqual(paare({ songs: S, heute, tage: 7 }).map(p => [p.a, p.b, p.quote, p.plus]), [['a', 'b', 1, 0.5]]);
});
test('Wochen: die letzte endet heute', () => {
  const w = wochen({ songs, heute, anzahl: 2 });
  assert.deepEqual(w.map(x => [x.bis, x.songs, x.likes]), [['2027-03-03', 1, 0], ['2027-03-10', 2, 1]]);
});
test('Wiederentdecken nimmt nur Älteres und wechselt täglich', () => {
  assert.equal(wiederentdecken({ songs, heute }).kuenstler, 'Alt');
  assert.equal(wiederentdecken({ songs: [K], heute }), null);
  assert.deepEqual(gemocht({ songs, heute, tage: 30 }).map(x => x.kuenstler), ['Neu']);
});
