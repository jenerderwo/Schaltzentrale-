import test from 'node:test';
import assert from 'node:assert/strict';
import { tagesplan, zeitleiste, hm } from '../logik/tag.js';
const D = '2026-12-17';
const T = (titel, von, bis, text = '', mehr = {}) => ({ id: titel, titel, beginn: D + 'T' + von, ende: D + 'T' + bis, ganztags: false, ort: '', text, farbe: '', ...mehr });
const kurz = p => p.zeilen.filter(z => !z.vorlaeufig).map(z => `${z.art} ${hm(z.von)}-${hm(z.bis)} ${z.titel}`);

test('erkennt Arten, lässt Ausfälle weg, trennt Flexibles und Ganztägiges', () => {
  const p = tagesplan([
    T('Bandprobe', '19:00', '21:00', '', { ort: 'Proberaum, Freiburg' }), T('Psychologie', '09:50', '12:15', 'Schule – aus WebUntis'), T('Bio', '08:00', '09:30', '', { farbe: '7' }),
    T('Fällt aus: Sport', '13:00', '14:00'), T('Morgen vorbereiten', '20:00', '20:10', '[Routine – niedrig] So–Do'), T('Fenster putzen', '10:00', '11:00', '[flexibel] irgendwann'),
    { ...T('Urlaub', '', ''), ganztags: true, beginn: '2026-12-10', ende: '2026-12-18' }, { ...T('Gestern', '', ''), ganztags: true, beginn: '2026-12-16', ende: D }], D);
  assert.deepEqual(kurz(p), ['schule 8:00-9:30 Bio', 'schule 9:50-12:15 Psychologie', 'termin 19:00-21:00 Bandprobe', 'routine 20:00-20:10 Morgen vorbereiten']);
  assert.equal(p.zeilen[2].sub, 'Proberaum');
  assert.deepEqual([p.flexibel, p.ganztags], [['Fenster putzen'], ['Urlaub']]);
});
test('Wege: eingetragene Zeile vor Standardweg, Wecker 12 Minuten vor der ersten Abfahrt am Vormittag', () => {
  const standards = [{ von: 'Zuhause', nach: 'Schule', beginn: '08:00', nachEnde: '', abfahrt: '07:20', wegzeit: 40, notiz: '' }, { von: 'Halle', nach: 'Zuhause', beginn: '', nachEnde: '', abfahrt: '', wegzeit: 45, notiz: 'Rad' }];
  const bio = text => T('Bio', '08:00', '09:30', 'Schule – aus WebUntis' + text), halle = T('Training', '16:00', '18:00', '[Weg] 30 Min', { ort: 'Halle, Stadt' });
  const alles = p => p.zeilen.map(z => `${z.art} ${hm(z.von)}-${hm(z.bis)} ${z.titel}${z.vorlaeufig ? ' ?' : ''}`);
  assert.deepEqual(alles(tagesplan([bio(''), halle], D, { standards })), ['abfahrt 7:20-8:00 Zuhause → Schule ?', 'schule 8:00-9:30 Bio', 'weg 15:30-16:00 Schule → Halle', 'termin 16:00-18:00 Training', 'weg 18:00-18:45 Halle → Zuhause ?']);
  const p = tagesplan([bio('<br>[Weg] ab 7:13 · 50 Min · Bus vom Markt')], D, { standards });
  assert.equal(alles(p)[0], 'abfahrt 7:13-8:03 Zuhause → Schule');
  assert.deepEqual([p.zeilen[0].wecker, p.zeilen[0].sub, p.offen.map(w => w.art)], [421, 'Bus vom Markt · 50 Min.', ['Danach']]);
  assert.match(p.hinweise[0], /erst um 8:03 da/);
});
test('Fahrt aus der Fahrplan-App', () => {
  const p = tagesplan([T('Fahrt von Freiburg, Nordplatz nach Freiburg, Südstraße', '15:19', '15:40', '15:19 von Freiburg, Nordplatz Stadtbahn 4 Richtung Messe -> 15:25 Freiburg, Hauptbahnhof\n15:30 von Freiburg, Hauptbahnhof Stadtbahn 3 Richtung Haid -&gt; 15:40 Freiburg, Südstraße')], D);
  const z = p.zeilen[0];
  assert.equal(z.titel, 'Stadtbahn 4 → Stadtbahn 3 · nach Südstraße');
  assert.equal(z.sub, 'ab Nordplatz · an 15:40 Südstraße');
  assert.equal(z.details.length, 2);
  assert.equal(z.wecker, undefined);
});
test('Termine über Mitternacht werden am Tag abgeschnitten', () => {
  const nacht = { ...T('Bei Alex', '18:00', '10:00'), ende: '2026-12-18T10:00' };
  assert.deepEqual(kurz(tagesplan([nacht], D)), ['termin 18:00-24:00 Bei Alex']);
  assert.deepEqual(kurz(tagesplan([nacht], '2026-12-18')), ['termin 0:00-10:00 Bei Alex']);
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
test('Nach Hause geht es ohne feste Abfahrt gleich los, auch wenn dort später etwas ansteht', () => {
  const p = tagesplan([T('Training', '16:00', '18:00', '', { ort: 'Halle' }), T('Aufräumen', '20:00', '20:10', '[Routine – niedrig]\n[Weg] 45 Min')], D);
  assert.deepEqual(p.zeilen.map(z => hm(z.von) + ' ' + z.titel), ['16:00 Training', '18:00 Halle → Zuhause', '20:00 Aufräumen']);
});
