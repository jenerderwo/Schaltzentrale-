import test from 'node:test';
import assert from 'node:assert/strict';
import * as L from './logik.js';

test('Preise lesen', () => {
  const f = { 'Hobel ~180 €': 180, '1.250,50 €': 1250.5, '€ 12,99': 12.99, '12.99 EUR': 12.99, '40 € VB': 40, '7,5 Euro': 7.5, '1 200 €': 1200, '15,- €': 15, 'ab 3 Eurobechern': null, 'Seite 40': null, '': null };
  for (const [t, n] of Object.entries(f)) assert.equal(L.leseEuro(t), n, t);
  assert.equal(L.leseEuro(undefined), null);
  assert.deepEqual(['45', '45,50', '~45 €', 'viel', '', '1.200'].map(L.leseBetrag), [45, 45.5, 45, null, null, 1200]);
});
test('Wunsch lesen und schreiben', () => {
  const w = L.leseWunsch({ id: '1', inhalt: 'Beispiel: Hobelset ~180 €', text: '- Händler: https://a.example/x\n- Alternative: https://b.example', seit: '2026-12-01' });
  assert.deepEqual([w.name, w.preis, w.links], ['Beispiel: Hobelset', 180, ['https://a.example/x', 'https://b.example']]);
  assert.deepEqual([L.leseWunsch({ inhalt: 'Lampe ~35' }).preis, L.leseWunsch({ inhalt: 'Lampe' }).preis, L.leseWunsch({ inhalt: 'Buch 12,90 €' }).preis], [35, null, 12.9]);
  assert.deepEqual(L.schreibeWunsch({ name: ' Lampe ~30 €', preis: 35, link: 'https://a.example', notiz: 'rot' }), { inhalt: 'Lampe ~35 €', text: '- Händler: https://a.example\n- Details: rot' });
  assert.deepEqual(L.schreibeWunsch({ name: 'Lampe', preis: null }), { inhalt: 'Lampe', text: '' });
  const t = L.leseWunsch({ inhalt: '[Tolle Lampe](https://a.example/l)', text: '' });
  assert.deepEqual([t.name, t.links], ['Tolle Lampe', ['https://a.example/l']]);
});
const W = (name, preis, seit = '2026-12-01') => ({ id: name, name, preis, links: [], seit });
test('nach Preis: günstigste zuerst, ohne Preis am Ende, Grenzen gehören zur unteren Stufe', () => {
  const g = L.nachPreis([W('d', 300), W('x', null), W('a', 25), W('b', 26), W('n', 0)]);
  assert.deepEqual(g.map(x => [x.titel, x.liste.map(w => w.name).join()]), [['bis 25 €', 'n,a'], ['bis 50 €', 'b'], ['über 250 €', 'd'], ['noch ohne Preis', 'x']]);
  assert.deepEqual(L.nachPreis([]), []);
});
test('Bedenkzeit wächst mit dem Preis', () => {
  const h = '2026-12-23';
  assert.equal(L.bedenkzeit(W('a', 20), h).reif, true);
  assert.deepEqual(L.bedenkzeit(W('a', 200), h), { tage: 30, rest: 8, reif: false });
  assert.equal(L.bedenkzeit(W('a', null), h), null);
});
test('Noch gewollt? nach einem halben Jahr, „behalten“ fängt neu an', () => {
  const l = [W('alt', 1, '2026-01-01'), W('neu', 1), W('ohne', 1, '')];
  assert.deepEqual(L.nochGewollt(l, '2026-12-23').map(w => w.name), ['alt']);
  assert.deepEqual(L.nochGewollt(l, '2026-12-23', { alt: '2026-12-01' }), []);
});
test('schon auf der Liste', () => {
  const l = [{ ...W('Lampe, rot', 1), links: ['https://a.example'] }];
  assert.ok(L.schonDa(l, { name: 'lampe rot' })); assert.ok(L.schonDa(l, { name: 'x', link: 'https://a.example' })); assert.equal(L.schonDa(l, { name: 'Lampe' }), null);
});
const TEXT = '- Fotos: https://drive.example/f\n- Letzter Preis: 40 € VB\n- Online: 02.11.–30.11.2026 (Kleinanzeigen), dann abgelaufen\n- Anzeigentext:\n  Verkaufe Gerät.\n  Versand möglich.';
test('Artikel: die Schreibweise lesen und unverändert zurückschreiben', () => {
  const a = L.leseArtikel({ id: '1', inhalt: 'Effektgerät', text: 'eigene Zeile\n' + TEXT });
  assert.deepEqual([a.preis, a.vb, a.online, a.anzeige], [40, true, { von: '2026-11-02', bis: '2026-11-30', wo: 'Kleinanzeigen' }, 'Verkaufe Gerät.\nVersand möglich.']);
  const neu = L.schreibeArtikel(a).text;
  assert.equal(neu, 'eigene Zeile\n' + TEXT);
  assert.deepEqual(L.leseArtikel({ id: '1', inhalt: 'Effektgerät', text: neu }), a);
  assert.equal(L.leseArtikel({ inhalt: 'x', text: '- Online: 20.12.–10.01.2027' }).online.von, '2026-12-20');
  assert.deepEqual(L.schreibeArtikel(L.leseArtikel({ inhalt: 'nackt' })).text, '');
});
const A = (name, preis, m = {}) => ({ id: name, name, fotos: 'f', preis, vb: false, mindestens: null, online: null, anzeige: 't', rest: [], ...m });
test('Zustand', () => {
  const h = '2026-12-23', on = (von, bis = '') => A('a', 1, { online: { von, bis, wo: '' } });
  assert.deepEqual([L.zustand(A('a', 1), h), L.zustand(A('a', null), h), L.zustand(on('2026-12-01'), h), L.zustand(on('2026-10-01'), h), L.zustand(on('2026-11-02', '2026-11-30'), h), L.zustand(on('2026-11-02', '2026-12-23'), h)], ['bereit', 'entwurf', 'online', 'abgelaufen', 'abgelaufen', 'online']);
});
test('Verlängern: nur in den letzten acht Tagen', () => {
  const on = von => A('a', 1, { online: { von, bis: '', wo: '' } });
  assert.deepEqual(['2026-10-31', '2026-11-01', '2026-10-25', '2026-10-24'].map(v => L.verlaengerbar(on(v), '2026-12-23')), [7, 8, 1, null]);
  assert.equal(L.verlaengerbar(A('a', 1), '2026-12-23'), null);
});
test('Preis senken: erst nach zwei Wochen, nie unter die Grenze', () => {
  const o = { von: '2026-12-01', bis: '', wo: '' }, h = '2026-12-23';
  assert.equal(L.preisSenken(A('a', 80, { online: o }), h), 70);
  assert.equal(L.preisSenken(A('a', 80, { online: o, mindestens: 75 }), h), 75);
  assert.equal(L.preisSenken(A('a', 80, { online: o, mindestens: 80 }), h), null);
  assert.equal(L.preisSenken(A('a', 1, { online: o }), h), null);
  assert.equal(L.preisSenken(A('a', 80, { online: o }), h, '2026-12-20'), null);
  assert.equal(L.preisSenken(A('a', 80, { online: o }), h, '2026-12-05'), 70);
  assert.equal(L.preisSenken(A('a', 80, { online: { ...o, von: '2026-12-15' } }), h), null);
});
test('Heute was verkaufen: Fertiges vor Unfertigem, Teureres zuerst, Online bleibt außen vor', () => {
  const h = '2026-12-23', l = [A('entwurf', 500, { anzeige: '' }), A('klein', 10), A('groß', 90), A('läuft', 999, { online: { von: '2026-12-20', bis: '', wo: '' } })];
  assert.equal(L.heuteVerkaufen(l, h).artikel.name, 'groß');
  assert.equal(L.heuteVerkaufen(l, h, ['groß', 'klein']).grund, 'Es fehlt noch: Anzeigentext');
  assert.equal(L.heuteVerkaufen([], h), null);
  assert.equal(L.heuteVerkaufen([l[3]], h), null);
});
test('Wunsch durch Verkäufe bezahlen: so wenige wie möglich, dann knapp', () => {
  const l = [A('a', 50), A('b', 60), A('c', 100, { vb: true }), A('d', 30)];
  assert.deepEqual(L.bezahltDurch(80, l).artikel.map(a => a.name), ['c']);
  assert.deepEqual(L.bezahltDurch(105, l).artikel.map(a => a.name).sort(), ['a', 'b']);
  assert.equal(L.bezahltDurch(1000, l), null);
  assert.equal(L.bezahltDurch(null, l), null);
  assert.equal(L.bezahltDurch(10, []), null);
});
test('Anzeigentext erfindet nichts', () => {
  assert.equal(L.anzeigentext({ name: 'Lampe' }), 'Verkaufe Lampe.\nPrivatverkauf, keine Garantie, keine Rücknahme.');
  assert.equal(L.anzeigentext({ name: 'Lampe', zustand: 'gut', details: '40 cm hoch', grund: 'zu groß!', versand: true, abholung: 'Musterstadt' }), 'Verkaufe Lampe, Zustand: gut.\n40 cm hoch.\nVerkaufsgrund: zu groß!\nAbholung in Musterstadt oder Versand möglich.\nPrivatverkauf, keine Garantie, keine Rücknahme.');
});
test('wartende Änderungen', () => {
  const e = [{ id: '1', liste: 'wunsch', inhalt: 'a', text: '' }, { id: '2', liste: 'wunsch', inhalt: 'b', text: '' }];
  const r = L.mitWartenden(e, [{ art: 'erledigt', id: '1' }, { art: 'aendern', id: '2', inhalt: 'c', text: 't' }, { art: 'neu', uuid: 'u', liste: 'verkauf', inhalt: 'n' }], '2026-12-23');
  assert.deepEqual(r.map(x => [x.id, x.inhalt]), [['2', 'c'], ['neu:u', 'n']]);
  assert.equal(e[1].inhalt, 'b');
});
test('Zeitangaben', () => assert.deepEqual(['2026-12-23', '2026-12-22', '2026-12-13', '2026-11-20', '2026-06-01', '2024-01-01'].map(d => L.vorWieLange(d, '2026-12-23')), ['heute', 'gestern', 'vor 10 Tagen', 'vor 5 Wochen', 'vor 7 Monaten', 'vor 3 Jahren']));
test('Geteiltes deuten', () => {
  const d = (titel, text, link) => { const r = L.deuteGeteiltes({ titel, text, link }); return [r.ziel, r.name, r.link, r.preis]; };
  assert.deepEqual(d('Japansäge 240 mm | Dictum', 'https://www.dictum.com/de/saege?utm_source=x&nr=7'), ['wunsch', 'Japansäge 240 mm | Dictum', 'https://www.dictum.com/de/saege?nr=7', null]);
  assert.deepEqual(d('Amazon.de: Stirnlampe', 'https://www.amazon.de/Stirnlampe-Hell/dp/B0ABCDEFGH/ref=sr_1?tag=x'), ['wunsch', 'Stirnlampe', 'https://www.amazon.de/dp/B0ABCDEFGH', null]);
  assert.deepEqual(d('', 'Schau mal: Lampe für 39,90 € https://laden.example/l.'), ['wunsch', 'Schau mal: Lampe', 'https://laden.example/l', 39.9]);
  assert.deepEqual(d('Hütte am See', '', 'https://www.booking.com/hotel/x.html'), ['unterkunft', 'Hütte am See', 'https://www.booking.com/hotel/x.html', null]);
  assert.deepEqual(d('Artikel über Leim', 'https://zeitung.example/leim'), ['aufgabe', 'Artikel über Leim', 'https://zeitung.example/leim', null]);
  assert.deepEqual(d('', 'Alex anrufen'), ['aufgabe', 'Alex anrufen', '', null]);
  assert.deepEqual(d('', '', 'javascript:alert(1)'), ['aufgabe', 'Ohne Titel', '', null]);
  assert.equal(L.deuteGeteiltes().name, 'Ohne Titel');
  assert.deepEqual(L.wunschAus({ titel: 'Lampe - eBay', link: 'https://www.ebay.de/itm/1' }), { liste: 'wunsch', inhalt: 'Lampe', text: '- Händler: https://www.ebay.de/itm/1' });
});
test('Preis ändern behält den Link aus dem Titel', () => {
  const e = { id: '1', inhalt: '[Hobel](https://a.example/x)', text: '' }, r = L.mitPreis(e, 95);
  assert.deepEqual(r, { inhalt: 'Hobel ~95 €', text: '- Händler: https://a.example/x' });
  assert.deepEqual(L.mitPreis({ id: '1', ...r }, 90), { inhalt: 'Hobel ~90 €', text: r.text });
  assert.equal(L.mitPreis({ ...e, text: 'Notiz' }, 95).text, '- Händler: https://a.example/x\nNotiz');
});
test('Verkaufen: Unlesbares und Zusätze überstehen das Sichern', () => {
  const text = '- Online: noch nicht\n- Letzter Preis: 1 Kasten Bier\n- Mindestens: 30 € für Freunde', a = L.leseArtikel({ id: '1', inhalt: 'Hobel', text });
  assert.deepEqual([a.preis, a.online, a.mindestens], [null, null, 30]);
  assert.equal(L.schreibeArtikel(a).text, text);
  const neu = L.schreibeArtikel({ ...a, preis: 40, mindestens: 25 }).text;
  assert.equal(neu, '- Online: noch nicht\n- Letzter Preis: 1 Kasten Bier\n- Letzter Preis: 40 €\n- Mindestens: 25 €');
  assert.equal(L.leseArtikel({ id: '1', inhalt: 'Hobel', text: neu }).preis, 40);
});
