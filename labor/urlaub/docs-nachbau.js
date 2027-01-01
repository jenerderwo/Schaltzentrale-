import fs from 'node:fs';
import vm from 'node:vm';

// Nachgebautes Google Docs für die Tests. Der Merker (Cache) und absichtliche Störungen liegen in „extra“.
const TYP = { PARAGRAPH: 'P', LIST_ITEM: 'L', TABLE: 'T' };
export function absatz(text, { durch = false, typ = 'P', glyph = null, heading = 'N' } = {}) {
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
export function lade(docs, einstellungen = {}, extra = {}) {
  const angelegt = [], merker = {};
  const datei = (id, d) => ({ getId: () => id, getName: () => d.titel, getMimeType: () => d.mime || 'application/vnd.google-apps.' + (d.art || 'document'), isTrashed: () => !!d.papierkorb, getLastUpdated: () => new Date(d.um || 0), getDateCreated: () => new Date(d.um || 0), getUrl: () => 'https://drive.google.com/file/d/' + id + '/view?usp=drivesdk' });
  const doc = id => { const d = docs[id]; const body = {
    getNumChildren: () => d.teile.length, getChild: i => d.teile[i],
    insertParagraph(i, t) { const p = typeof t === 'string' ? absatz(t, { durch: d.teile[i - 1]?.zeichen.at(-1)?.d }) : t; d.teile.splice(i, 0, p); return p; },
    insertListItem(i, t) { d.teile.splice(i, 0, t); return t; }, appendParagraph(t) { const p = absatz(t); d.teile.push(p); return p; } };
  return { getId: () => id, getName: () => d.titel, getUrl: () => 'https://docs.google.com/document/d/' + id, getBody: () => body, saveAndClose() { if (extra.sichernScheitert) throw new Error('Docs'); d.gesichert = (d.gesichert || 0) + 1; } }; };
  const c = vm.createContext({
    console: { error() {} }, EINSTELLUNGEN: einstellungen,
    CacheService: { getScriptCache: () => ({ get: k => merker[k] ?? null, put: (k, w) => { merker[k] = w; } }) },
    LockService: { getScriptLock: () => ({ tryLock: () => true, releaseLock() {} }) },
    DriveApp: { searchFiles: q => { extra.abfragen?.push(q); const l = Object.entries(docs).filter(([, d]) => /modifiedDate/.test(q) ? /pdf|image/.test(d.mime || '') : /fullText/.test(q) ? [...q.matchAll(/fullText contains "([^"]*)"/g)].some(m => (d.titel + (d.inhalt || '')).includes(m[1])) : !d.unauffindbar && d.titel.includes(/contains "([^"]*)"/.exec(q)[1])); return { hasNext: () => l.length > 0, next: () => datei(...l.shift()) }; }, getFileById: id => { if (!docs[id]) throw new Error('weg'); return datei(id, docs[id]); } },
    DocumentApp: { ElementType: TYP, ParagraphHeading: { NORMAL: 'N' }, openById: doc, create(titel) { docs.neu = { titel, unauffindbar: true, teile: [absatz('')] }; angelegt.push(titel); return doc('neu'); } }
  });
  vm.runInContext(fs.readFileSync(new URL('./skript.gs', import.meta.url), 'utf8'), c);
  return { ruf: a => JSON.parse(JSON.stringify(c.labor_urlaub(a))), pruefen: () => c.labor_urlaub_pruefen(), angelegt };
}
