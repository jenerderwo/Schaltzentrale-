import test from 'node:test';
import assert from 'node:assert/strict';
import { gruppen, inDerNaehe, suchbegriffe, vorschlaege } from './orte.js';
import { alsText, auswahl, filtere, jeNacht, karte, nachtHinweis, naechte, pruefe, suche } from './logik.js';
const U = (name, m) => ({ name, kurz: '', ort: '', link: '', von: '', bis: '', preis: null, wieder: 'ja', gut: '', schlecht: '', ...m });
test('Nächte und Preis je Nacht', () => {
  const u = U('a', { von: '2026-08-03', bis: '2026-08-08', preis: 402 });
  assert.deepEqual([naechte(u), jeNacht(u)], [5, 80]);
  assert.deepEqual([naechte(U('a')), jeNacht(U('a', { preis: 10 })), jeNacht(U('a', { von: '2026-01-01', bis: '2026-01-01', preis: 5 }))], [0, null, null]);
});
test('Hinweis unter dem Preis', () => {
  const f = { preis: '402', von: '2026-08-03', bis: '2026-08-08' };
  assert.match(nachtHinweis(f), /^Das sind 80\s€ pro Nacht bei 5 Nächten\.$/);
  assert.match(nachtHinweis({ ...f, bis: '2026-08-04' }), /bei 1 Nacht\./);
  assert.match(nachtHinweis({ ...f, bis: '' }), /An- und Abreise/);
  assert.match(nachtHinweis({ ...f, bis: '2026-08-01' }), /An- und Abreise/);
  assert.deepEqual([nachtHinweis({ ...f, preis: '' }), nachtHinweis({ ...f, preis: 'viel' })], ['', '']);
});
test('Suche: alle Wörter, „nein“ unten, Neuestes zuerst', () => {
  const l = [U('Alt', { von: '2020-01-01', gut: 'ruhig, Sauna' }), U('Nie', { wieder: 'nein', von: '2026-01-01' }), U('Neu', { von: '2025-01-01', ort: 'Seeland' })];
  assert.deepEqual(suche(l).map(u => u.name), ['Neu', 'Alt', 'Nie']);
  assert.deepEqual(suche(l, 'SAUNA ruhig').map(u => u.name), ['Alt']);
  assert.deepEqual(suche(l, 'sauna seeland'), []);
});
test('Eingaben prüfen', () => {
  const f = { name: ' Hütte ', ort: '', link: '', von: '', bis: '', preis: '', wieder: '', gut: '', schlecht: '', merkmale: [] };
  assert.deepEqual(pruefe(f).u, U('Hütte', { wieder: 'vielleicht', merkmale: [] }));
  assert.deepEqual(pruefe({ ...f, merkmale: ['Küche', 'Erfunden'] }).u.merkmale, ['Küche']);
  assert.match(pruefe({ ...f, name: ' ' }).fehler, /heißt/);
  assert.match(pruefe({ ...f, link: 'javascript:alert(1)' }).fehler, /https/);
  assert.match(pruefe({ ...f, preis: 'viel' }).fehler, /Zahl/);
  assert.match(pruefe({ ...f, von: '2026-02-02', bis: '2026-02-01' }).fehler, /Abreise/);
  assert.equal(pruefe({ ...f, preis: '320,50 €' }).u.preis, 320.5);
});
test('Beschreibung: gesichert, gefunden, verschickt; ältere Einträge ohne sie gehen weiter', () => {
  const f = { name: 'Hütte', kurz: ' Haus am Waldrand ', ort: '', link: '', von: '', bis: '', preis: '', wieder: 'ja', gut: '', schlecht: '' };
  const { u } = pruefe(f), alt = U('Alt'); delete alt.kurz;
  assert.equal(u.kurz, 'Haus am Waldrand');
  assert.deepEqual(suche([alt, u], 'waldrand').map(x => x.name), ['Hütte']);
  assert.deepEqual(suche([alt, u], 'undefined'), []);
  assert.equal(alsText(u), 'Hütte\nHaus am Waldrand');
  assert.equal(alsText(alt), 'Alt');
});
test('Karte und Text', () => {
  assert.equal(karte(U('Hütte & See', { ort: 'Dorf' })), 'https://www.google.com/maps/search/?api=1&query=H%C3%BCtte%20%26%20See%2C%20Dorf');
  assert.equal(alsText(U('Hütte', { gut: 'ruhig' })), 'Hütte\nGut: ruhig');
});
test('Ort: nur Ortsnamen suchen, keine Straße', () => {
  assert.deepEqual(suchbegriffe('Seeweg 5, 12345 Musterdorf, Italien'), { namen: ['Musterdorf', 'Italien'], plz: '12345', teile: ['musterdorf', 'italien'] });
  assert.deepEqual(suchbegriffe('Musterdorf bei Großstadt').namen, ['Musterdorf bei Großstadt', 'Musterdorf', 'Großstadt']);
  assert.deepEqual(suchbegriffe('Waldstraße 12').namen, []);
  assert.deepEqual(suchbegriffe('').namen, []);
});
test('Gleichnamige Orte: Land, Region oder Postleitzahl entscheiden', () => {
  const o = (name, country, admin1, postcodes) => ({ name, country, admin1, postcodes, latitude: 1, longitude: 2 });
  const r = { results: [o('Neudorf', 'Deutschland', 'Nordland', ['11111']), o('Neudorf', 'Österreich', 'Tal'), o('Neudorf', 'Deutschland', 'Südland', ['22222'])] };
  const erster = text => vorschlaege(r, suchbegriffe(text))[0].text;
  assert.equal(erster('Neudorf'), 'Neudorf, Nordland, Deutschland');
  assert.equal(erster('Neudorf, Österreich'), 'Neudorf, Tal, Österreich');
  assert.equal(erster('22222 Neudorf'), 'Neudorf, Südland, Deutschland');
  assert.deepEqual(vorschlaege({}, suchbegriffe('x')), []);
});
test('Gleicher Punkt, eine Markierung; ohne Punkt keine', () => {
  const g = gruppen([U('a', { pos: { lat: 47.1, lon: 8.2 } }), U('b', { pos: { lat: 47.1001, lon: 8.2 } }), U('c', { pos: null }), U('d')]);
  assert.deepEqual(g.map(p => p.wer.map(u => u.name)), [['a', 'b']]);
});
test('Filter: Bewertung eine davon, Merkmale alle, Preis je Nacht', () => {
  const m = (...x) => ({ merkmale: x }), l = [U('a', { wieder: 'ja', ...m('Küche', 'Ruhig'), preis: 100, von: '2026-01-01', bis: '2026-01-03' }), U('b', { wieder: 'nein', ...m('Küche') }), U('c', { wieder: 'vielleicht', preis: 90, von: '2026-01-01', bis: '2026-01-02' }), U('d', { wieder: 'wunsch' })];
  const namen = f => filtere(l, { wieder: [], merkmale: [], preis: 0, ...f }).map(u => u.name).join('');
  assert.deepEqual([namen({}), namen({ wieder: ['ja', 'nein'] }), namen({ merkmale: ['Küche', 'Ruhig'] }), namen({ preis: 60 }), namen({ preis: 90 }), namen({ wieder: ['nein'], preis: 90 })], ['abcd', 'ab', 'a', 'a', 'ac', '']);
  assert.deepEqual(auswahl(l), { wieder: { ja: 1, vielleicht: 1, nein: 1, wunsch: 1 }, merkmale: ['Ruhig', 'Küche'], grenzen: [60, 80] });
});
test('In der Nähe: Luftlinie, nächste zuerst, ohne Punkt nicht dabei', () => {
  const berlin = { lat: 52.52, lon: 13.405 }, l = [U('Hamburg', { pos: { lat: 53.551, lon: 9.994 } }), U('Potsdam', { pos: { lat: 52.4, lon: 13.06 } }), U('ohne')];
  const r = inDerNaehe(l, berlin);
  assert.deepEqual(r.map(x => x.u.name), ['Potsdam', 'Hamburg']);
  assert.ok(Math.abs(r[1].km - 255) <= 2 && Math.abs(r[0].km - 27) <= 1);
  assert.equal(inDerNaehe(l, berlin, 1).length, 1);
});
