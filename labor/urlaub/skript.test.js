// Führt skript.gs mit nachgebautem Google Docs aus.
import test from 'node:test';
import assert from 'node:assert/strict';
import { absatz, lade } from './docs-nachbau.js';

const packliste = () => ({ p: { titel: 'Packliste Seeland', um: 5, teile: [absatz('Mia:'), absatz(''), absatz('Kompass '), absatz('Drachen', { durch: true }), absatz(''), { getType: () => 'T' }, absatz('Keller:'), absatz('✓ Seil'), absatz('Kompass')] }, x: { titel: 'Tagebuch', um: 9, teile: [absatz('geheim')] } });
const text = d => d.teile.map(t => t.getText?.() ?? '#');

test('liest Absätze mit Durchstreichung, Nummern stimmen trotz Tabelle', () => {
  const r = lade(packliste()).ruf({ art: 'lesen', id: 'p' });
  assert.equal(r.absaetze.length, 9);
  assert.deepEqual(r.absaetze.map((a, i) => a.durch && i).filter(Boolean), [3]);
  assert.equal(r.absaetze[6].text, 'Keller:');
});
test('andere Dokumente bleiben zu', () => {
  const s = lade(packliste());
  assert.deepEqual(s.ruf({ art: 'lesen', id: 'x' }), { fehler: 'unbekannt' });
  assert.deepEqual(s.ruf({ art: 'dokumente' }).dokumente.map(d => d.id), ['p']);
});
test('abhaken trifft die richtige von zwei gleichen Zeilen, auch wenn sie verrutscht ist', () => {
  const d = packliste(), s = lade(d);
  d.p.teile.splice(1, 0, absatz('inzwischen neu'));
  const r = s.ruf({ art: 'lesen', id: 'p', befehle: [{ uuid: 'u', art: 'haken', roh: 'Kompass', nr: 8, liste: 'Keller', an: true }] });
  assert.deepEqual(r.ergebnisse, { u: 'ok' });
  assert.deepEqual(r.absaetze.filter(a => a.durch).map(a => a.text), ['Drachen', 'Kompass']);
  assert.equal(r.absaetze[9].durch, true);
  assert.equal(r.absaetze[3].durch, false);
});
test('geänderte Zeile wird nicht angefasst', () => {
  const d = packliste(), vorher = text(d.p);
  assert.deepEqual(lade(d).ruf({ art: 'lesen', id: 'p', befehle: [{ uuid: 'u', art: 'haken', roh: 'Kaffee', nr: 2, an: true }] }).ergebnisse, { u: 'weg' });
  assert.deepEqual(text(d.p), vorher);
});
test('wieder öffnen entfernt Durchstreichung und getippten Haken', () => {
  const d = packliste();
  const r = lade(d).ruf({ art: 'lesen', id: 'p', befehle: [{ uuid: 'a', art: 'haken', roh: 'Drachen', nr: 3, liste: 'Mia', an: false }, { uuid: 'b', art: 'haken', roh: '✓ Seil', nr: 7, liste: 'Keller', an: false }] });
  assert.deepEqual([r.absaetze[3].durch, r.absaetze[7].text], [false, 'Seil']);
});
test('neues Ding kommt ans Ende seiner Liste, ohne Durchstreichung, und nur einmal', () => {
  const d = packliste(), s = lade(d), b = { uuid: 'n', art: 'neu', titel: 'Mia:', nr: 0, text: 'Lampe' };
  s.ruf({ art: 'lesen', id: 'p', befehle: [b] });
  const r = s.ruf({ art: 'lesen', id: 'p', befehle: [b] });
  assert.deepEqual(text(d.p), ['Mia:', '', 'Kompass ', 'Drachen', 'Lampe', '', '#', 'Keller:', '✓ Seil', 'Kompass']);
  assert.equal(r.absaetze[4].durch, false);
});
test('leere Liste und Liste aus Kästchen', () => {
  const d = { p: { titel: 'Packliste', teile: [absatz('A:'), absatz(''), absatz('B:'), absatz('Zelt', { typ: 'L' })] } }, s = lade(d);
  s.ruf({ art: 'lesen', id: 'p', befehle: [{ uuid: '1', art: 'neu', titel: 'A:', nr: 0, text: 'eins' }, { uuid: '2', art: 'neu', titel: 'B:', nr: 2, text: 'zwei' }] });
  assert.deepEqual(text(d.p), ['A:', 'eins', '', 'B:', 'Zelt', 'zwei']);
  assert.equal(d.p.teile[5].typ, 'L');
  assert.equal(s.ruf({ art: 'lesen', id: 'p' }).absaetze[4].kasten, true);
});
test('nächste Reise: neues Dokument, gleicher Titel nicht zweimal, nur mit Suchwort im Titel', () => {
  const s = lade(packliste());
  assert.equal(s.ruf({ art: 'anlegen', titel: 'Packliste Neu 2027', absaetze: ['Mia:', 'Kompass'] }).id, 'neu');
  assert.equal(s.ruf({ art: 'anlegen', titel: 'Packliste Neu 2027', absaetze: [] }).fehler, 'gibt es schon');
  assert.equal(s.ruf({ art: 'anlegen', titel: 'Irgendwas', absaetze: [] }).fehler, 'titel');
  assert.deepEqual(s.angelegt, ['Packliste Neu 2027']);
  assert.deepEqual(s.ruf({ art: 'lesen', id: 'neu' }).absaetze.map(a => a.text), ['Mia:', 'Kompass']);
});
test('pruefen liest nur; Lesen sichert das Dokument nicht', () => {
  const d = packliste(), s = lade(d);
  assert.match(s.pruefen(), /^Urlaub: OK \(1 Packlisten, neueste mit 6 Zeilen\)$/);
  s.ruf({ art: 'lesen', id: 'p' });
  assert.equal(d.p.gesichert, undefined);
  assert.match(lade({}).pruefen(), /kein Dokument/);
});
const HAKEN = (roh, nr, m = {}) => ({ uuid: roh + nr, art: 'haken', roh, nr, liste: 'Mia', an: true, ...m });
const lesen = (s, ...befehle) => s.ruf({ art: 'lesen', id: 'p', befehle });
const durch = d => d.teile.map((t, i) => t.zeichen?.[0]?.d ? i : null).filter(i => i !== null);
test('gelöschte Zeile: Die gleichnamige auf einer anderen Liste bleibt unberührt', () => {
  const d = packliste(), s = lade(d);
  d.p.teile.splice(2, 1);
  assert.deepEqual(lesen(s, HAKEN('Kompass', 2, { einzig: false })).ergebnisse, { Kompass2: 'weg' });
  assert.deepEqual(durch(d.p), [2]);
});
test('auf eine andere Liste verschobene Zeile wird gefunden, wenn es sie nur einmal gab', () => {
  const d = packliste(), s = lade(d), [z] = d.p.teile.splice(3, 1);
  z.editAsText().setStrikethrough(false); d.p.teile.push(z);
  assert.equal(lesen(s, HAKEN('Drachen', 3, { einzig: true })).ergebnisse.Drachen3, 'ok');
  assert.deepEqual(durch(d.p), [8]);
});
test('getippter Haken kam inzwischen dazu, und an, aus, an hintereinander', () => {
  const d = packliste(), s = lade(d);
  const r = lesen(s, HAKEN('Seil', 7, { liste: 'Keller' }), HAKEN('✓ Seil', 7, { uuid: 'aus', liste: 'Keller', an: false }), HAKEN('✓ Seil', 7, { uuid: 'an', liste: 'Keller' }));
  assert.deepEqual(r.ergebnisse, { Seil7: 'ok', aus: 'ok', an: 'ok' });
  assert.deepEqual([r.absaetze[7].text, r.absaetze[7].durch], ['Seil', true]);
});
test('zweimal gesendet überschreibt nicht, was andere dazwischen geändert haben', () => {
  const d = packliste(), s = lade(d), b = HAKEN('Kompass', 2), n = { uuid: 'n', art: 'neu', titel: 'Mia:', nr: 0, text: 'Lampe' };
  lesen(s, b, n);
  d.p.teile[2].editAsText().setStrikethrough(false); d.p.teile.splice(4, 1);
  assert.deepEqual(lesen(s, b, n).ergebnisse, { Kompass2: 'ok', n: 'ok' });
  assert.deepEqual([d.p.teile[2].zeichen[0].d, text(d.p).includes('Lampe')], [false, false]);
});
test('Sichern scheitert: nichts gilt als erledigt', () => {
  const d = packliste(), extra = { sichernScheitert: true }, s = lade(d, {}, extra), b = HAKEN('Kompass', 2);
  assert.throws(() => lesen(s, b));
  d.p.teile[2].editAsText().setStrikethrough(false); extra.sichernScheitert = false;
  assert.equal(lesen(s, b).absaetze[2].durch, true);
});
test('umbenannte Liste und Dokument ohne Überschrift: Getipptes geht nicht verloren', () => {
  const d = packliste(), s = lade(d), n = { uuid: 'n', art: 'neu', titel: 'Keller:', liste: 'Keller', nr: 6, text: 'Lampe' };
  d.p.teile[6].setText('Schuppen:');
  assert.equal(lesen(s, n).ergebnisse.n, 'auf:Schuppen');
  assert.deepEqual(text(d.p).slice(6), ['Schuppen:', '✓ Seil', 'Kompass', 'Lampe']);
  const e = { p: { titel: 'Packliste', teile: [absatz('Zelt')] } };
  assert.equal(lesen(lade(e), { ...n, titel: '', nr: -1 }).ergebnisse.n, 'ok');
  assert.deepEqual(text(e.p), ['Zelt', 'Lampe']);
});
test('Dauerprobe: Bei 400 zufälligen Verläufen geht kein Text verloren und nur Gemeintes wird durchgestrichen', () => {
  let saat = 7;
  const wuerfel = n => (saat = (saat * 1103515245 + 12345) % 2147483648) % n;
  const NAMEN = ['Zelt', 'Seil', 'Lampe', 'Kompass', '✓ Karte', 'x Decke', '- Ball', 'Hut 2X'], nackt = t => t.replace(/^(✓|x|-) /, '');
  for (let lauf = 0; lauf < 400; lauf++) {
    const teile = [];
    for (const l of ['Mia:', 'Alex:', 'Keller:']) { teile.push(absatz(l)); for (let i = wuerfel(5); i >= 0; i--) teile.push(absatz(NAMEN[wuerfel(8)], { typ: wuerfel(4) ? 'P' : 'L' }), ...wuerfel(3) ? [] : [absatz('')]); }
    const d = { p: { titel: 'Packliste', teile } }, s = lade(d);
    for (let runde = 0; runde < 4; runde++) {
      const gesehen = lesen(s).absaetze, dinge = gesehen.map((a, nr) => ({ roh: a.text.trim(), nr })).filter(a => a.roh && !a.roh.endsWith(':'));
      if (!dinge.length) break;
      const ziel = dinge[wuerfel(dinge.length)], kopf = gesehen.slice(0, ziel.nr).findLast(a => a.text.endsWith(':'))?.text || 'Mia:';
      const b = [HAKEN(ziel.roh, ziel.nr, { uuid: 'h' + runde, liste: kopf.slice(0, -1), an: !!wuerfel(3), einzig: dinge.filter(x => x.roh === ziel.roh).length === 1 }), { uuid: 'n' + runde, art: 'neu', titel: kopf, liste: kopf.slice(0, -1), nr: 0, text: 'neu ' + runde }];
      // Jemand anders löscht, verschiebt, benennt um oder schreibt dazu, bevor der Befehl ankommt.
      for (let k = wuerfel(4); k > 0; k--) {
        const i = wuerfel(d.p.teile.length), art = wuerfel(4);
        if (art === 0 && d.p.teile.length > 2) d.p.teile.splice(i, 1);
        if (art === 1) d.p.teile.splice(wuerfel(d.p.teile.length), 0, ...d.p.teile.splice(i, 1));
        if (art === 2) d.p.teile[i].setText(d.p.teile[i].getText() + '!');
        if (art === 3) d.p.teile.splice(i, 0, absatz('fremd ' + wuerfel(99)));
      }
      const vorher = d.p.teile.map(t => [t, t.getText(), t.zeichen.map(z => z.d).join()]);
      const r = lesen(s, ...b);
      if (wuerfel(2)) lesen(s, ...b);
      let bewegt = 0;
      for (const [t, alt, strich] of vorher) {
        assert.ok(d.p.teile.includes(t), 'Zeile fehlt: ' + alt);
        if (t.getText() !== alt) assert.ok(!b[0].an && t.getText() === nackt(alt), `${alt} → ${t.getText()}`);
        if (t.getText() !== alt || t.zeichen.map(z => z.d).join() !== strich) { bewegt++; assert.equal(nackt(alt.trim()), nackt(ziel.roh)); }
      }
      assert.ok(bewegt <= 1);
      if (r.ergebnisse['h' + runde] === 'weg') assert.equal(bewegt, 0);
      assert.ok(text(d.p).includes('neu ' + runde));
      assert.ok(d.p.teile.length <= vorher.length + 1);
      assert.deepEqual(vorher.map(x => x[0]), d.p.teile.filter(t => vorher.some(x => x[0] === t)), 'Reihenfolge');
    }
  }
});
test('frisch angelegt: lesbar und gelistet, obwohl Drives Suche es noch nicht findet', () => {
  const s = lade({ ...packliste(), t: { titel: 'Packliste', art: 'spreadsheet', teile: [] } });
  s.ruf({ art: 'anlegen', titel: 'Packliste Neu 2027', absaetze: ['Mia:', 'Kompass'] });
  assert.equal(s.ruf({ art: 'lesen', id: 'neu' }).titel, 'Packliste Neu 2027');
  assert.ok(s.ruf({ art: 'dokumente' }).dokumente.some(d => d.id === 'neu'));
  assert.equal(s.ruf({ art: 'lesen', id: 't' }).fehler, 'unbekannt');
});
test('weitere Liste hinter der letzten, das erste Ding landet gleich darauf; auch hinter Aufzählungspunkten', () => {
  for (const typ of ['P', 'L']) {
    const d = { p: { titel: 'Packliste', teile: [absatz('Mia:'), absatz('Zelt', { typ, durch: true })] } }, s = lade(d);
    const r = s.ruf({ art: 'lesen', id: 'p', befehle: [{ uuid: '1', art: 'neu', liste: 'Keller', neueListe: 'Keller', titel: 'Mia:', nr: 0, text: 'Keller:' }, { uuid: '2', art: 'neu', liste: 'Keller', titel: 'Keller:', nr: 1, text: 'Seil' }] });
    assert.deepEqual(r.ergebnisse, { 1: 'ok', 2: 'ok' });
    assert.deepEqual(text(d.p), ['Mia:', 'Zelt', 'Keller:', 'Seil']);
    assert.deepEqual(r.absaetze.map(a => a.durch), [false, true, false, false]);
  }
});
test('Dateien für Unterlagen: passende und neue getrennt, nichts doppelt, keine Packlisten, Anführungszeichen harmlos', () => {
  const abfragen = [], d = { a: { titel: 'Ticket.pdf', inhalt: 'nach Seeland', mime: 'application/pdf', um: 5 }, b: { titel: 'Foto.jpg', mime: 'image/jpeg', um: 9 }, c: { titel: 'Seeland.json', mime: 'application/json' }, p: { titel: 'Packliste Seeland' }, e: { titel: 'Alt.pdf', mime: 'application/pdf', um: 1 } };
  const r = lade(d, {}, { abfragen }).ruf({ art: 'dateien', worte: ['See"land\\', 'Seeland'] });
  assert.deepEqual([r.passt, r.neu].map(l => l.map(x => x.titel)), [['Ticket.pdf'], ['Foto.jpg', 'Alt.pdf']]);
  assert.ok(abfragen[0].startsWith('(fullText contains "Seeland" or fullText contains "Seeland") and trashed = false'));
  assert.deepEqual(lade(d).ruf({ art: 'dateien' }).passt, []);
});
test('lange Links kommen ungekürzt an', () => {
  const d = packliste(), zeile = 'Hotel: https://a.de/' + 'x'.repeat(400);
  assert.ok(lade(d).ruf({ art: 'lesen', id: 'p', befehle: [{ uuid: 'l', art: 'neu', titel: 'Mia:', nr: 0, text: zeile }] }).absaetze.some(a => a.text === zeile));
});
