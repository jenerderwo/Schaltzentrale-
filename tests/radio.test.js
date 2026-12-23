// Testfälle T1–T11 aus der Spezifikation (Nachtrag 15) und die Buchführung des Radios. Alle Daten sind erfunden.
import test from 'node:test';
import assert from 'node:assert/strict';
import { berechne, norm, tagNr } from '../logik/gewichte.js';
import { alsZeile, anwendenRadio, laufendesAuffuellen, plane, verlauf, vielleichtGespielt } from '../logik/radio.js';

const SK = ['Datum', 'Playlist', 'Nr.', 'Künstler', 'Titel', 'Album', 'Eigenschaften', 'Einstreu', 'Reaktion', 'Herkunft', 'Richtung', 'Score', 'Spotify-Kennung', 'Reaktion geprüft am'];
const NK = ['Datum', 'Künstler', 'Werk', 'Song', 'Eigenschaften', 'Richtung'];
const VK = ['Künstler', 'Titel', 'Album', 'Eigenschaften', 'Herkunft', 'Richtung', 'Spotify-URI', 'Angelegt', 'Status', 'Lauf'];
const TAG0 = '2027-01-01';
const plus = n => new Date(Date.parse(TAG0) + n * 864e5).toISOString().slice(0, 10);
const song = (o = {}) => SK.map(k => ({ Datum: TAG0, Playlist: 'Bus', 'Künstler': 'A', Titel: 'T', Eigenschaften: 'x', Reaktion: 'gehört', Herkunft: 'Profil', ...o })[k] ?? '');
const vorrat = (kuenstler, herkunft = 'Profil', eigenschaften = 'x', titel = 'Lied') => [kuenstler, titel, '', eigenschaften, herkunft, '', `spotify:track:${kuenstler}-${titel}`, TAG0, 'offen', '1'];
const start = werte => [['Eigenschaft', 'Startwert'], ...Object.entries(werte)];
const daten = o => ({ songs: [SK, ...o.songs || []], notizen: [NK, ...o.notizen || []], gewichte: o.gewichte || start({}), vorrat: [VK, ...o.vorrat || []] });
const nach = (tage, o) => berechne({ ...daten(o), heute: plus(tage) });
const x = (tage, o) => nach(tage, { songs: [song(o)] }).gewicht.get('x') || 0;
const wahl = (o, mehr = {}) => plane({ daten: daten(o), heute: plus(mehr.tag || 0), anzahl: 1, ...mehr }).liste;
const viele = (n, h, p = h) => Array.from({ length: n }, (_, i) => vorrat(`${p}${i}`, h));
// n gespielte Radio-Songs, lange her; die letzten `neu` von neuen Künstlern, die übrigen vom selben Künstler
const gespielt = (n, neu = 0) => Array.from({ length: n }, (_, i) => song({ Datum: plus(-60), Playlist: 'Radio', 'Künstler': i >= n - neu ? 'neu' + i : 'alt', Titel: 'g' + i }));

test('T1 bis T3: Like, keine Reaktion und entfernt verblassen wie bisher', () => {
  assert.deepEqual([0, 12, 24, 48].map(t => x(t, { Reaktion: 'Like' })), [0.3, 0.15, 0.075, 0.075]);
  assert.deepEqual([0, 14, 15].map(t => x(t, { Reaktion: 'keine' })), [-0.05, -0.022, 0]);
  assert.equal(x(0, { Reaktion: 'keine', Herkunft: 'Rand' }), 0);
  assert.deepEqual([0, 12, 48].map(t => x(t, { Reaktion: 'entfernt' })), [-0.15, -0.075, -0.009]);
  assert.deepEqual(['gehört', 'übersprungen'].map(r => x(0, { Reaktion: r })), [0, 0]);
});
test('T4 zweimal entfernt sperrt den Künstler, ein späteres Like hebt das auf', () => {
  const weg = tage => [song({ Reaktion: 'entfernt' }), song({ Reaktion: 'entfernt', Titel: 'U', Datum: plus(tage) })];
  assert.deepEqual([nach(40, { songs: weg(30) }).gesperrt.has('a'), nach(40, { songs: weg(31) }).gesperrt.has('a')], [true, false]);
  assert.equal(nach(40, { songs: [...weg(30), song({ Reaktion: 'Like', Titel: 'V', Datum: plus(35) })] }).gesperrt.size, 0);
  assert.equal(wahl({ songs: weg(30), vorrat: [vorrat('A')] }, { tag: 40 }).length, 0);
});
test('T5 Künstlerpause: am Tag 4 gesperrt, am Tag 5 frei; Einstreu ausgenommen', () => {
  const o = { songs: [song()], vorrat: [vorrat('A')] };
  assert.deepEqual([wahl(o, { tag: 4 }).length, wahl(o, { tag: 5 }).length], [0, 1]);
  assert.equal(wahl({ songs: [song()], vorrat: [vorrat('A', 'Einstreu')] }, { tag: 1 }).length, 1);
});
test('T6 Punktzahl = Summe / Wurzel(Anzahl) + Zufall bis 0,3', () => {
  const f = 0.5 ** ((tagNr(TAG0) - tagNr('2026-12-12')) / 30);
  const [l] = wahl({ gewichte: start({ a: 0.6 / f, b: 0.4 / f, c: 0, d: -0.2 / f }), vorrat: [vorrat('N', 'Profil', 'a; b; c; d')] });
  assert.ok(l.score >= 0.399 && l.score <= 0.701, String(l.score));
});
test('T7 Rand braucht einen Faden und darf keine Abneigung enthalten', () => {
  const f = 0.5 ** ((tagNr(TAG0) - tagNr('2026-12-12')) / 30);
  const geht = werte => { const n = werte.map((_, i) => 'e' + i); return wahl({ gewichte: start(Object.fromEntries(werte.map((w, i) => [n[i], w / f]))), vorrat: [vorrat('N', 'Rand', n.join('; '))] }).length; };
  assert.deepEqual([geht([0.6, 0.1, 0, 0.4]), geht([0.6, 0, -0.3]), geht([0.25, 0])], [1, 0, 0]);
});
test('T8 Reichweite des Randes', () => {
  const r = Reaktion => nach(0, { songs: [song({ Herkunft: 'Rand', Reaktion })] }).reichweite;
  assert.deepEqual([r('Like'), r('entfernt'), r('gehört')], [0.65, 0.55, 0.6]);
});
test('T9 der Platz bestimmt den Topf, ein leerer Topf wird ersetzt', () => {
  const o = { songs: gespielt(30, 15), gewichte: start({ x: 1 }) };
  assert.equal(wahl({ ...o, vorrat: [vorrat('P'), vorrat('R', 'Rand')] })[0].herkunft, 'Rand');
  assert.equal(wahl({ ...o, vorrat: [vorrat('P')] })[0].herkunft, 'Profil');
  assert.equal(wahl({ songs: gespielt(28, 15), vorrat: [vorrat('P'), vorrat('E', 'Einstreu'), vorrat('E2', 'Einstreu')] })[0].kuenstler, 'E');
});
test('T10 mindestens 10 der letzten 27 von neuen Künstlern', () => {
  // „alt“ ist bekannt und hat die bessere Punktzahl
  const o = neu => ({ songs: gespielt(26, neu), gewichte: start({ gut: 5 }), vorrat: [vorrat('alt', 'Profil', 'gut'), vorrat('frisch')] });
  // Der erste „alt“-Song war selbst neu und fällt bei 26 Songs noch ins Fenster, deshalb 8 und 9 weitere.
  assert.deepEqual([wahl(o(8))[0].kuenstler, wahl(o(9))[0].kuenstler], ['frisch', 'alt']);
});
test('T11 nur Angespieltes zählt, Geplantes bleibt offen', () => {
  let d = daten({ vorrat: viele(40, 'Profil') });
  const plan = plane({ daten: d, heute: TAG0 }).liste;
  assert.equal(plan.length, 25);
  d = anwendenRadio(d, plan.slice(0, 3).map((l, i) => ({ art: 'gespielt', zeile: alsZeile(l, i === 2 ? 'entfernt' : 'gehört', TAG0, i + 1) })));
  assert.equal(d.vorrat.filter(z => z[8] === 'offen').length, 37);
  const neu = plane({ daten: d, heute: TAG0, anzahl: 40 });
  assert.equal(neu.verfuegbar, 37);
  assert.ok(neu.liste.every(l => !plan.slice(0, 3).some(p => p.uri === l.uri)));
});
test('Mischung einer vollen Runde: 3 Einstreu, 4 Rand, 4 Nachzug mit höchstens 2 je Künstler, sonst niemand doppelt', () => {
  const o = { gewichte: start({ x: 2 }), songs: [song({ 'Künstler': 'Lieb', Reaktion: 'Like' }), song({ 'Künstler': 'Mag', Titel: 'M', Reaktion: 'Like' })],
    vorrat: [...viele(30, 'Profil'), ...viele(8, 'Rand'), ...viele(5, 'Einstreu'), ...[1, 2, 3, 4].flatMap(i => [vorrat('Lieb', 'Nachzug', 'x', 'L' + i), vorrat('Mag', 'Nachzug', 'x', 'M' + i)])] };
  const l = plane({ daten: daten(o), heute: plus(1), anzahl: 27 }).liste, zahl = h => l.filter(k => k.herkunft === h).length;
  assert.deepEqual(['Einstreu', 'Rand', 'Nachzug', 'Profil'].map(zahl), [3, 4, 4, 16]);
  assert.deepEqual([5, 12, 19, 22].map(i => l[i].kuenstler).sort(), ['Lieb', 'Lieb', 'Mag', 'Mag']);
  assert.notEqual(l[5].kuenstler, l[12].kuenstler);
  assert.equal(new Set(l.map(k => k.uri)).size, 27);
});
test('Lieblingssongs, Gesperrtes, Doppeltes und schon Gespieltes kommen nicht', () => {
  const gesperrt = vorrat('S'); gesperrt[8] = 'gesperrt';
  const doppelt = vorrat('D'); doppelt[6] += '2';
  const r = plane({ daten: daten({ songs: [song({ 'Künstler': 'G', Titel: 'Lied - Remastered 2011', Datum: plus(-60) })], vorrat: [gesperrt, vorrat('D'), doppelt, vorrat('G'), vorrat('L')] }), heute: TAG0, ohne: new Set(['spotify:track:L-Lied']) });
  assert.deepEqual(r.liste.map(l => l.kuenstler), ['D']);
  assert.equal(norm('Björk – Jóga [Live]'), 'bjork j ga');
});
test('Reaktionen: eine Zeile je Song; „gehört“ löscht kein Like, außer David nimmt es zurück', () => {
  const l = { uri: 'u', kuenstler: 'K', titel: 'T', herkunft: 'Rand', score: 1 }, b = (r, m) => ({ art: 'gespielt', zeile: alsZeile(l, r, TAG0, 1), ...m });
  const nachher = (...bs) => anwendenRadio(daten({}), bs).songs.slice(1).map(z => z[8]);
  assert.deepEqual(nachher(b('gehört'), b('Like'), b('gehört')), ['Like']);
  assert.deepEqual(nachher(b('Like'), b('gehört', { zurueck: true })), ['gehört']);
  assert.deepEqual(nachher(b('Like'), b('entfernt')), ['entfernt']);
});
test('Nach gesperrtem Handy kommen nur die Songs der eigenen Liste infrage', () => {
  const l = ['a', 'b', 'c', 'd'].map(uri => ({ uri })), u = (v, j) => vielleichtGespielt(l, v, j).map(x => x.uri).join('');
  assert.deepEqual([u('a', 'c'), u('b', 'b'), u('b', 'fremd'), u('b', undefined), u('c', 'a'), u('?', 'a')], ['ab', '', 'bcd', 'bcd', 'cd', '']);
});
test('Verlauf: neueste zuerst, Suche über Künstler, Titel und Album', () => {
  const s = [SK, song({ 'Künstler': 'Björk', Titel: 'Eins' }), song({ 'Künstler': 'Low', Titel: 'Zwei', Album: 'Things' })];
  assert.deepEqual(verlauf(s).map(v => v.titel), ['Zwei', 'Eins']);
  assert.deepEqual([verlauf(s, 'bjork ei').length, verlauf(s, 'low things').length, verlauf(s, 'low eins').length], [1, 1, 0]);
});
test('Ein Auffüll-Lauf gilt 25 Minuten als laufend', () => {
  const l = status => [['Kennung', 'Start', 'Status'], ['1', '2027-01-01T10:00:00+01:00', status]], um = m => Date.parse('2027-01-01T10:00:00+01:00') + m * 60000;
  assert.deepEqual([laufendesAuffuellen(l('läuft'), um(24))?.Kennung, laufendesAuffuellen(l('läuft'), um(26)), laufendesAuffuellen(l('fertig (45)'), um(5)), laufendesAuffuellen(null, 0)], ['1', null, null, null]);
});
