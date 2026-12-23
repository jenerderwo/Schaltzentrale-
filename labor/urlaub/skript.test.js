// Führt skript.gs mit nachgebautem Google Docs aus.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const TYP = { PARAGRAPH: 'P', LIST_ITEM: 'L', TABLE: 'T' };
function absatz(text, { durch = false, typ = 'P', glyph = null, heading = 'N' } = {}) {
  const a = {
    zeichen: [...text].map(z => ({ z, d: durch, u: false })), typ, heading,
    getType: () => typ, asParagraph: () => a, asListItem: () => a, getText: () => a.zeichen.map(x => x.z).join(''), getHeading: () => a.heading, getGlyphType: () => glyph,
    setText(t) { a.zeichen = [...t].map(z => ({ z, d: a.zeichen[0]?.d || false, u: false })); return a; },
    copy: () => absatz(a.getText(), { durch: a.zeichen[0]?.d, typ, glyph }),
    editAsText: () => {
      const t = { getText: a.getText, isStrikethrough: i => a.zeichen[i].d, setStrikethrough(w) { a.zeichen.forEach(x => { x.d = w; }); return t; }, setUnderline(w) { a.zeichen.forEach(x => { x.u = w; }); return t; }, setBold: () => t, deleteText(v, b) { a.zeichen.splice(v, b - v + 1); return t; } };
      return t;
    }
  };
  return a;
}
function lade(docs, einstellungen = {}) {
  const angelegt = [];
  const datei = (id, d) => ({ getId: () => id, getName: () => d.titel, isTrashed: () => !!d.papierkorb, getLastUpdated: () => new Date(d.um || 0) });
  const doc = id => { const d = docs[id]; const body = {
    getNumChildren: () => d.teile.length, getChild: i => d.teile[i],
    insertParagraph(i, t) { const p = typeof t === 'string' ? absatz(t, { durch: d.teile[i - 1]?.zeichen.at(-1)?.d }) : t; d.teile.splice(i, 0, p); return p; },
    insertListItem(i, t) { d.teile.splice(i, 0, t); return t; }, appendParagraph(t) { const p = absatz(t); d.teile.push(p); return p; } };
  return { getId: () => id, getName: () => d.titel, getUrl: () => 'https://docs.google.com/document/d/' + id, getBody: () => body, saveAndClose() { d.gesichert = (d.gesichert || 0) + 1; } }; };
  const c = vm.createContext({
    console: { error() {} }, EINSTELLUNGEN: einstellungen,
    LockService: { getScriptLock: () => ({ tryLock: () => true, releaseLock() {} }) },
    DriveApp: { searchFiles: q => { const l = Object.entries(docs).filter(([, d]) => d.titel.includes(/contains "([^"]*)"/.exec(q)[1])); return { hasNext: () => l.length > 0, next: () => datei(...l.shift()) }; }, getFileById: id => { if (!docs[id]) throw new Error('weg'); return datei(id, docs[id]); } },
    DocumentApp: { ElementType: TYP, ParagraphHeading: { NORMAL: 'N' }, openById: doc, create(titel) { docs.neu = { titel, teile: [absatz('')] }; angelegt.push(titel); return doc('neu'); } }
  });
  vm.runInContext(fs.readFileSync(new URL('./skript.gs', import.meta.url), 'utf8'), c);
  return { ruf: a => JSON.parse(JSON.stringify(c.labor_urlaub(a))), pruefen: () => c.labor_urlaub_pruefen(), angelegt };
}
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
  const r = s.ruf({ art: 'lesen', id: 'p', befehle: [{ uuid: 'u', art: 'haken', roh: 'Kompass', nr: 8, an: true }] });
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
  const r = lade(d).ruf({ art: 'lesen', id: 'p', befehle: [{ uuid: 'a', art: 'haken', roh: 'Drachen', nr: 3, an: false }, { uuid: 'b', art: 'haken', roh: '✓ Seil', nr: 7, an: false }] });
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
