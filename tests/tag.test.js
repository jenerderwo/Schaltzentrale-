import test from 'node:test';
import assert from 'node:assert/strict';
import { tagesplan, zeitleiste, leseWeg, hm } from '../logik/tag.js';
const D = '2026-12-17';
const T = (titel, von, bis, text = '', mehr = {}) => ({ id: titel, titel, beginn: D + 'T' + von, ende: D + 'T' + bis, ganztags: false, ort: '', text, farbe: '', ...mehr });
const kurz = p => p.zeilen.map(z => `${z.art} ${hm(z.von)}-${hm(z.bis)} ${z.titel}`);

test('erkennt Arten, lässt Ausfälle weg, trennt Flexibles und Ganztägiges', () => {
  const p = tagesplan([
    T('Void Probe', '19:00', '21:00', '', { ort: 'Proberaum, Freiburg' }), T('Psychologie', '09:50', '12:15', 'Schule – aus WebUntis'), T('Bio', '08:00', '09:30', '', { farbe: '7' }),
    T('Fällt aus: Sport', '13:00', '14:00'), T('Morgen vorbereiten', '20:00', '20:10', '[Routine – niedrig] So–Do'), T('Fenster putzen', '10:00', '11:00', '[flexibel] irgendwann'),
    { ...T('Urlaub', '', ''), ganztags: true, beginn: '2026-12-10', ende: '2026-12-18' }, { ...T('Gestern', '', ''), ganztags: true, beginn: '2026-12-16', ende: D }], D);
  assert.deepEqual(kurz(p), ['schule 8:00-9:30 Bio', 'schule 9:50-12:15 Psychologie', 'termin 19:00-21:00 Void Probe', 'routine 20:00-20:10 Morgen vorbereiten']);
  assert.equal(p.zeilen[2].sub, 'Proberaum');
  assert.deepEqual([p.flexibel, p.ganztags], [['Fenster putzen'], ['Urlaub']]);
});
test('Wege aus der Beschreibung, Wecker 12 Minuten vor der ersten Abfahrt am Vormittag', () => {
  const p = tagesplan([T('Bio', '08:00', '09:30', 'Schule – aus WebUntis<br>[Weg] ab 7:13 · 47 Min · Bus vom Schiff\n[Danach] 60 Min'), T('Void', '16:00', '18:00', '[Weg] 30 Min'), T('X', '18:30', '19:00', '[Weg] übersprungen')], D);
  assert.deepEqual(kurz(p), ['abfahrt 7:13-8:00 Weg: Bio', 'schule 8:00-9:30 Bio', 'weg 9:30-10:30 Weg nach „Bio“', 'weg 15:30-16:00 Weg: Void', 'termin 16:00-18:00 Void', 'termin 18:30-19:00 X']);
  assert.equal(p.zeilen[0].wecker, 421);
  assert.equal(p.zeilen[0].sub, 'Bus vom Schiff · 47 Min.');
  assert.equal(leseWeg('kein Weg'), null);
});
test('Fahrt aus der Fahrplan-App', () => {
  const p = tagesplan([T('Fahrt von Freiburg, Berliner Allee nach Freiburg, Munzinger Straße', '15:19', '15:40', '15:19 von Freiburg, Berliner Allee Stadtbahn 4 Richtung Messe -> 15:25 Freiburg, Rathaus im Stühlinger\n15:30 von Freiburg, Rathaus im Stühlinger Stadtbahn 3 Richtung Haid -&gt; 15:40 Freiburg, Munzinger Straße')], D);
  const z = p.zeilen[0];
  assert.equal(z.titel, 'Stadtbahn 4 → Stadtbahn 3 · nach Munzinger Straße');
  assert.equal(z.sub, 'ab Berliner Allee · an 15:40 Munzinger Straße');
  assert.equal(z.details.length, 2);
  assert.equal(z.wecker, undefined);
});
test('Termine über Mitternacht werden am Tag abgeschnitten', () => {
  const nacht = { ...T('Bei Sonja', '18:00', '10:00'), ende: '2026-12-18T10:00' };
  assert.deepEqual(kurz(tagesplan([nacht], D)), ['termin 18:00-24:00 Bei Sonja']);
  assert.deepEqual(kurz(tagesplan([nacht], '2026-12-18')), ['termin 0:00-10:00 Bei Sonja']);
  assert.deepEqual(tagesplan([nacht], '2026-12-19').zeilen, []);
});
test('Zeitleiste: Lücken, Zustand und Jetzt-Linie', () => {
  const z = tagesplan([T('A', '08:00', '09:00'), T('B', '10:00', '12:00'), T('C', '11:00', '11:30')], D).zeilen;
  const s = j => zeitleiste(z, j).map(x => `${x.titel}:${x.zustand}${x.linie === undefined ? '' : '|' + x.linie}`);
  assert.deepEqual(s(570), ['A:vorbei', '1 Std. frei:jetzt|50', 'B:kommt', 'C:kommt', '10 Std. frei:kommt']);
  assert.equal(s(400)[0], 'A:kommt|0');
  assert.equal(s(1400).at(-1), '10 Std. frei:vorbei|100');
  assert.deepEqual(zeitleiste([], 600), []);
});
