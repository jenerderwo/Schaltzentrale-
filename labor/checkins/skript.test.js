// Führt skript.gs mit einer nachgebauten Tabelle aus.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
function lade(zeilen, kennung = 'X') {
  const werte = [['Datum', 'Art', 'Werte', 'Beschreibung'], ...zeilen];
  const blatt = {
    getLastRow: () => werte.length, getMaxRows: () => 1000, insertRowsAfter() {},
    getRange: (z, s, h = 1, b = 1) => ({ getValues: () => werte.slice(z - 1, z - 1 + h).map(r => r.slice(s - 1, s - 1 + b)), setNumberFormats() {}, setValues(n) { n.forEach((r, i) => { werte[z - 1 + i] ||= []; r.forEach((w, j) => { werte[z - 1 + i][s - 1 + j] = w; }); }); } })
  };
  const c = vm.createContext({
    EINSTELLUNGEN: { labor: kennung ? { checkins: kennung } : {} }, Date, SpreadsheetApp: { flush() {}, openById: () => ({ getSpreadsheetTimeZone: () => 'x', getSheetByName: () => blatt }) },
    LockService: { getScriptLock: () => ({ waitLock() {}, releaseLock() {} }) }, Utilities: { formatDate: d => new Date(d.getTime() + 3600e3).toISOString().slice(0, 10) }
  });
  vm.runInContext(fs.readFileSync(new URL('./skript.gs', import.meta.url), 'utf8'), c);
  return { werte, ruf: a => structuredClone(JSON.parse(JSON.stringify(c.labor_checkins(a)))), pruefen: () => c.labor_checkins_pruefen() };
}
const S = (datum, was, werte) => ({ art: 'schreiben', datum, was, werte });
test('liest nur drei Spalten, die Texte nie', () => {
  const s = lade([[new Date('2026-12-13T00:00:00+01:00'), 'abends', 'Stimmung 6', 'Gut: GEHEIM']]);
  assert.deepEqual(s.ruf({}), { zeilen: [['2026-12-13', 'abends', 'Stimmung 6']] });
  assert.match(s.pruefen(), /OK \(1/);
});
test('neuer Eintrag in der Schreibweise des Check-in-Ablaufs', () => {
  const s = lade([]);
  s.ruf(S('2026-12-14', 'morgens', 'Schlaf 7 · Stimmung 6'));
  assert.deepEqual([...s.werte[1]], ['2026-12-14', 'morgens', 'Schlaf 7 · Stimmung 6', 'Schlaf: 7\nStimmung: 6']);
});
test('vorhandener Eintrag: Zahlen neu, Worte und fehlende Zahlen bleiben, keine zweite Zeile', () => {
  const s = lade([['2026-12-14', 'morgens', 'Schlaf 5 · Stimmung 6 · Energie 4', 'Schlaf: 5 (kurz)\nStimmung: 6\nEnergie: 4\nWichtigstes heute: Leim']]);
  for (let i = 0; i < 2; i++) s.ruf(S('2026-12-14', 'morgens', 'Schlaf 8 · Stimmung 7'));
  assert.equal(s.werte.length, 2);
  assert.deepEqual(s.werte[1].slice(2), ['Schlaf 8 · Stimmung 7 · Energie 4', 'Schlaf: 8 (kurz)\nStimmung: 7\nEnergie: 4\nWichtigstes heute: Leim']);
});
test('Freitext hinter der Zahl, Leerzeilen und halbe Werte bleiben', () => {
  const s = lade([['2026-12-14', 'morgens', 'Schlaf 7 · Stimmung 6,5', 'Schlaf: 7, oft wach gelegen\nStimmung: 6,5 (müde)\n\nEnergie: ging so\nWichtigstes heute: 3 Dinge']]);
  s.ruf(S('2026-12-14', 'morgens', 'Schlaf 7,5 · Stimmung 10 · Energie 4'));
  assert.deepEqual(s.werte[1].slice(2), ['Schlaf 7,5 · Stimmung 10 · Energie 4', 'Schlaf: 7,5, oft wach gelegen\nStimmung: 10 (müde)\n\nEnergie: 4, ging so\nWichtigstes heute: 3 Dinge']);
});
test('Unsinn und fehlende Einstellung werden abgelehnt', () => {
  const s = lade([]);
  for (const a of [S('heute', 'morgens', 'Schlaf 7'), S('2026-12-14', 'mittags', 'Schlaf 7'), S('2026-12-14', 'morgens', '=HYPERLINK("x")'), S('2026-12-14', 'morgens', ''), S('2026-12-14', 'morgens', 'Schlaf 11')]) assert.throws(() => s.ruf(a));
  assert.equal(s.werte.length, 1);
  assert.throws(() => lade([], '').ruf({}), /Kennung/);
});
