import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { ankunftText, countdown, fuerKarte, liveAnfrage, liveSinnvoll, naechster, wegeAm, zuSpaet } from './logik.js';
import { orteAus, rat, stunden, vorhersageUrl, wetterFuer } from './wetter.js';
import { auswahl, findeAbfahrt, lage, linieNorm, strecke } from './fahrplan.js';
const H = '2027-01-05', M = '2027-01-06';

// ---------- Wege ----------
const T = (id, titel, von, bis, mehr = {}, tag = H) => ({ id, titel, beginn: `${tag}T${von}`, ende: `${tag}T${bis}`, ganztags: false, ort: titel, text: '', farbe: '', ...mehr });
const TEXT = '13:10 von Musterstadt, Nordplatz, Bstg. 2 Bus 14 Richtung Südtor -> 13:20 Musterstadt, Markt (5 Halte)\nGehe zu Bstg. 1\n13:24 von Musterstadt, Markt Stadtbahn 4 Richtung Messe -> 13:40 Musterstadt, Hafen';
const TAG = { termine: [T('a', 'Amt', '09:00', '10:00', { text: '[Weg] ab 8:20 · 30 Min' }), T('f', 'Fahrt von Nordplatz nach Hafen', '13:10', '13:40', { text: TEXT, ort: '' }), T('h', 'Hafen', '13:50', '15:00', { text: '[Danach] 25 Min' })] };

test('Wege und Fahrten mit Ziel; Heimweg ohne Ziel', () => {
  const l = wegeAm(TAG, H);
  assert.deepEqual(l.map(w => [w.von, w.bis, w.ziel?.titel, w.teile.length]), [[500, 530, 'Amt', 0], [790, 820, 'Hafen', 2], [900, 925, undefined, 0]]);
  assert.deepEqual(wegeAm({}, H), []);
});
test('Nächster Weg: kommt, unterwegs, morgen, keiner', () => {
  const h = wegeAm(TAG, H), m = wegeAm({ termine: [T('m', 'Bad', '08:00', '09:00', { text: '[Weg] ab 7:30 · 20 Min' }, M)] }, M);
  const c = jetzt => { const n = naechster(h, m, jetzt), x = countdown(n, jetzt); return [n.tag, n.unterwegs, x.gross, x.klein]; };
  assert.deepEqual(c(488), ['heute', false, '12 Min.', 'bis zur Abfahrt um 8:20']);
  assert.deepEqual(c(800), ['heute', true, 'noch 20 Min.', 'Unterwegs, Ankunft 13:40']);
  assert.deepEqual(c(820), ['heute', false, '1 Std. 20 Min.', 'bis zum Losgehen um 15:00']);
  assert.deepEqual(c(1000), ['morgen', false, '7:30', 'Morgen zuerst, Weckzeit 7:18']);
  assert.equal(naechster(h, [], 1000), null);
  const n = naechster(h, m, 800);
  assert.equal(countdown(n, 800, 826).klein, 'Unterwegs, Ankunft 13:46');
  assert.equal(countdown(n, 800, null).gross, 'Unterwegs');
});
test('Karte: heute ab drei Stunden vorher, morgen ab 15 Uhr', () => {
  const n = (tag, von) => ({ tag, weg: { von } });
  assert.deepEqual([fuerKarte(n('heute', 960), 779), fuerKarte(n('heute', 960), 780), fuerKarte(n('heute', 960), 970), fuerKarte(n('morgen', 440), 899), fuerKarte(n('morgen', 440), 900), fuerKarte(null, 900)], [false, true, true, false, true, false]);
});
test('Live nur bei Fahrten und nur kurz vorher', () => {
  const h = wegeAm(TAG, H), n = j => naechster(h, [], j);
  assert.deepEqual([[488], [729], [730], [815]].map(([j]) => liveSinnvoll(n(j), j)), [false, false, true, true]);
  assert.deepEqual(liveAnfrage(h[1], H).liste, [{ halt: 'Musterstadt, Nordplatz', datum: H, zeit: '13:08' }, { halt: 'Musterstadt, Markt', datum: H, zeit: '13:22' }]);
});
test('Ankunft und Zuspätkommen', () => {
  const w = wegeAm(TAG, H)[1];
  assert.equal(ankunftText(845), 'Ich bin voraussichtlich um 14:05 Uhr da.');
  assert.match(zuSpaet(w, 845), /15 Min\. zu spät zu „Hafen“ \(13:50\)/);
  assert.equal(zuSpaet(w, 830), ''); assert.equal(zuSpaet(w, null), '');
});

// ---------- Fahrplan ----------
const A = (linie, soll, ist = '', mehr = {}) => ({ linie, richtung: '', soll: `${H}T${soll}`, ist: ist && `${H}T${ist}`, faelltAus: false, ...mehr });
const teile = strecke(TEXT), stand = (a, b) => lage(teile, [a, b], H);
test('Haltestellen mit Ort, ohne Steig', () => {
  assert.deepEqual(teile.map(t => [t.vonVoll, t.nachVoll, t.linie]), [['Musterstadt, Nordplatz', 'Musterstadt, Markt', 'Bus 14'], ['Musterstadt, Markt', 'Musterstadt, Hafen', 'Stadtbahn 4']]);
});
test('Linien vergleichen', () => {
  for (const [a, b] of [['Bus 14', '14'], ['Stadtbahn 4', '4'], ['S-Bahn S1', 'S1'], ['RE 7', 'RE7'], ['S1 (12345)', 'S1']]) assert.equal(linieNorm(a), linieNorm(b));
  assert.notEqual(linieNorm('Bus 14'), linieNorm('4'));
});
test('Abfahrt finden: Zeit, Linie, bei zwei Richtungen nur eindeutig', () => {
  assert.equal(findeAbfahrt(teile[0], [A('14', '13:12'), A('11', '13:10')], H), null);
  assert.equal(findeAbfahrt(teile[0], [A('14', '13:11')], H).linie, '14');
  const zwei = [A('14', '13:10', '', { richtung: 'Nordheim' }), A('14', '13:10', '', { richtung: 'Musterstadt Südtor' })];
  assert.equal(findeAbfahrt(teile[0], zwei, H), zwei[1]);
  assert.equal(findeAbfahrt({ ...teile[0], richtung: '' }, zwei, H), null);
  assert.equal(findeAbfahrt(teile[0], null, H), null);
});
test('Lage: pünktlich, später, knapp, verpasst, Ausfall, unbekannt', () => {
  const faelle = [
    [stand([A('14', '13:10', '13:10')], [A('4', '13:24', '13:24')]), 'puenktlich', 820],
    [stand([A('14', '13:10', '13:12')], [A('4', '13:24', '13:24')]), 'spaeter', 820],
    [stand([A('14', '13:10', '13:13')], [A('4', '13:24', '13:24')]), 'knapp', 820],
    [stand([A('14', '13:10', '13:15')], [A('4', '13:24', '13:24')]), 'anschluss', null],
    [stand([A('14', '13:10', '13:15')], [A('4', '13:24', '13:30')]), 'spaeter', 826],
    [stand([A('14', '13:10', '13:10')], [A('4', '13:24', '', { faelltAus: true })]), 'ausfall', null],
    [stand([A('14', '13:10')], [A('4', '13:24')]), 'plan', 820],
    [stand([A('14', '13:10', '13:10')], null), 'plan', 820],
    [stand([A('14', '13:10', '13:09')], [A('4', '13:24', '13:24')]), 'spaeter', 820],
    [stand(null, null), 'unbekannt', null], [stand([], []), 'unbekannt', null]
  ];
  for (const [s, soll, an] of faelle) assert.deepEqual([s.stand, s.ankunft], [soll, an], s.text);
  assert.match(faelle[2][0].text, /1 Minute Zeit/);
});
test('Fußweg beim Umstieg zählt mit', () => {
  const t = strecke('10:00 von A Bus 1 Richtung X -> 10:10 B\n10:10 von B -> 10:14 C\n10:15 von C Bus 2 Richtung Y -> 10:30 D');
  assert.deepEqual(t.map(x => x.fuss), [false, true, false]);
  assert.equal(lage(t, [[A('1', '10:00', '10:02')], null, [A('2', '10:15', '10:15')]], H).stand, 'anschluss');
});
test('Andere Verbindungen: Ausfälle und Vergangenes weg, zu spät markiert', () => {
  const v = (ab, an, mehr = {}) => ({ teile: [{ linie: '11', fuss: false, von: 'A', nach: 'B', abSoll: `${H}T${ab}`, abIst: '', anSoll: `${H}T${an}`, anIst: '', faelltAus: false, ...mehr }] });
  const l = auswahl([v('13:30', '14:10'), v('13:00', '13:30'), v('13:20', '13:45'), v('13:21', '13:40', { faelltAus: true }), { teile: [] }], H, { ab: 790, ziel: 830 });
  assert.deepEqual(l.map(x => [x.ab, x.zuSpaet]), [[800, false], [810, true]]);
  assert.deepEqual(auswahl(null, H, { ab: 0 }), []);
});

// ---------- Wetter ----------
const antwort = (werte = {}) => { const time = Array.from({ length: 24 }, (_, i) => `${H}T${String(i).padStart(2, '0')}:00`), feld = (x, e) => time.map((_, i) => werte[x]?.[i] ?? e);
  return { hourly: { time, temperature_2m: feld('t', 8), apparent_temperature: feld('g', 6), precipitation_probability: feld('p', 0), precipitation: feld('r', 0), snowfall: feld('s', 0), weather_code: feld('c', 2), wind_gusts_10m: feld('b', 20) } }; };
const wetter = (werte, von = 490, bis = 530) => wetterFuer(stunden(antwort(werte)), H, von, bis);
test('Regen gilt für die Stunde davor', () => {
  assert.equal(wetter({ p: { 9: 80 }, r: { 9: 1 } }).art, 'regen');   // 8 bis 9 Uhr
  assert.equal(wetter({ p: { 8: 80 }, r: { 8: 1 } }).art, 'trocken'); // 7 bis 8 Uhr
  assert.equal(wetter({ p: { 9: 80 } }).text, '8°, Regen wahrscheinlich (80 %)');
  assert.equal(wetter({ p: { 9: 35 } }).art, 'vielleicht');
});
test('Schnee, Glätte, Gewitter, Sturm', () => {
  const kalt = Object.fromEntries(Array.from({ length: 24 }, (_, i) => [i, -1]));
  assert.equal(wetter({ t: kalt, s: { 9: 1 }, p: { 9: 90 }, r: { 9: .8 }, c: { 9: 73 } }).text, '−1°, Schnee');
  assert.equal(wetter({ t: kalt, r: { 3: .5 } }).art, 'glatt');       // nachts nass, morgens Frost
  assert.equal(wetter({ t: kalt }).art, 'trocken');
  assert.equal(wetter({ c: { 8: 66 } }).art, 'glatt');
  assert.equal(wetter({ c: { 9: 95 }, p: { 9: 60 } }).art, 'gewitter');
  assert.match(wetter({ b: { 9: 72.4 } }).text, /Böen bis 72 km\/h/);
});
test('Fehlende Werte und fehlende Stunden', () => {
  assert.equal(wetterFuer([], H, 490, 530), null);
  assert.equal(wetterFuer(stunden(antwort()), '2027-01-09', 490, 530), null);
  assert.deepEqual(stunden({}), []); assert.deepEqual(stunden(null), []);
  const r = antwort(); r.hourly.precipitation_probability = undefined;
  assert.equal(wetterFuer(stunden(r), H, 490, 490).text, '8°, trocken');
});
test('Rat des Tages', () => {
  const w = (zeit, x) => ({ zeit, wetter: wetter(x) });
  assert.equal(rat([]), ''); assert.equal(rat([{ zeit: '8:00', wetter: null }]), '');
  assert.equal(rat([w('8:10', {}), w('17:00', { t: { 8: 12 } })]), 'Gutes Fahrradwetter: alle Wege trocken, 8° bis 12°.');
  assert.match(rat([w('8:10', {}), w('17:00', { p: { 9: 80 } })]), /Nässe mit, auf dem Weg um 17:00/);
  assert.match(rat([w('8:10', { p: { 9: 80 } }), w('17:00', { p: { 9: 80 } })]), /auf allen Wegen/);
  assert.match(rat([w('8:10', { g: { 8: -7 } })]), /wie −7°/);
});
test('Nur gerundete Orte gehen hinaus', () => {
  const o = orteAus({ results: [{ name: 'Stuttgart', latitude: 48.78232, longitude: 9.17702, elevation: 252, admin1: 'Baden-Württemberg', country_code: 'DE' }, { name: 'kaputt' }] });
  assert.deepEqual(o, [{ name: 'Stuttgart', zusatz: 'Baden-Württemberg, DE', breite: 48.8, laenge: 9.2, hoehe: 252 }]);
  assert.match(vorhersageUrl(o[0]), /latitude=48\.8&longitude=9\.2&elevation=252&/);
  assert.deepEqual(orteAus({}), []);
});

// ---------- Google-Skript, mit nachgebauter Auskunft ----------
function skript(antworten) {
  const gefragt = [], speicher = {};
  const g = vm.createContext({ console: { error() {} }, CacheService: { getScriptCache: () => ({ get: k => speicher[k] || null, put: (k, v) => { speicher[k] = v; } }) },
    Utilities: { formatDate: d => new Date(d.getTime() + 36e5).toISOString().slice(0, 16) },
    UrlFetchApp: { fetchAll: l => l.map(x => { gefragt.push(x.url); const a = antworten(new URL(x.url)); return { getResponseCode: () => a === null ? 503 : 200, getContentText: () => typeof a === 'string' ? a : JSON.stringify(a) }; }) } });
  vm.runInContext(fs.readFileSync(new URL('./skript.gs', import.meta.url), 'utf8'), g);
  return { frage: a => JSON.parse(JSON.stringify(g.labor_unterwegs(a))), gefragt, pruefen: () => g.labor_unterwegs_pruefen() };
}
const HALT = { locations: [{ id: 'x:1', name: 'Falsch', type: 'stop', matchQuality: 900 }, { id: 'x:2', name: 'Richtig', type: 'stop', matchQuality: 800, isBest: true }, { id: 'x:3', type: 'poi', isBest: true }] };
const EREIGNIS = { departureTimePlanned: '2027-01-05T12:10:00Z', departureTimeEstimated: '2027-01-05T12:13:36Z', realtimeStatus: ['MONITORED'], transportation: { number: '14', name: 'Bus 14', destination: { name: 'Südtor' } }, location: { properties: { platformName: 'Steig 2', plannedPlatformName: 'Steig 1' } } };
test('Skript: beste Haltestelle, Ortszeit, Ausfall, Zwischenspeicher', () => {
  const s = skript(u => u.pathname.endsWith('STOPFINDER_REQUEST') ? HALT : { stopEvents: [EREIGNIS, { ...EREIGNIS, realtimeStatus: ['TRIP_CANCELLED'] }, { ...EREIGNIS, isCancelled: true, departureTimeEstimated: undefined }] });
  const a = { art: 'live', liste: [{ halt: 'Musterstadt, Markt', datum: H, zeit: '13:08' }, null] }, r = s.frage(a);
  assert.deepEqual(r.live[0][0], { linie: '14', richtung: 'Südtor', soll: '2027-01-05T13:10', ist: '2027-01-05T13:13', faelltAus: false, steig: 'Steig 2', steigGeplant: 'Steig 1' });
  assert.deepEqual(r.live[0].map(x => x.faelltAus), [false, true, true]); assert.equal(r.live[1], null);
  const u = new URL(s.gefragt[1]);
  assert.deepEqual(['name_dm', 'itdDate', 'itdTime'].map(k => u.searchParams.get(k)), ['x:2', '20270105', '1308']);
  s.frage(a); assert.equal(s.gefragt.length, 2);
});
test('Skript: Ausfall des Dienstes und kaputte Antworten', () => {
  const a = { art: 'live', liste: [{ halt: 'A', datum: H, zeit: '13:08' }] };
  assert.deepEqual(skript(() => null).frage(a), { live: [null] });
  assert.deepEqual(skript(() => '<html>').frage(a), { live: [null] });
  assert.deepEqual(skript(() => ({ locations: [] })).frage({ art: 'verbindungen', von: 'A', nach: 'B', datum: H, zeit: '10:00' }), { verbindungen: null });
  assert.match(skript(() => null).pruefen(), /antwortet nicht/);
});
test('Skript: Verbindungen', () => {
  const leg = { origin: { name: 'Steig 1', type: 'platform', parent: { name: 'Markt' }, departureTimePlanned: '2027-01-05T12:10:00Z' }, destination: { name: 'Hafen', type: 'stop', arrivalTimePlanned: '2027-01-05T12:30:00Z' }, transportation: { number: '4', product: { class: 4 } } };
  const r = skript(u => u.pathname.endsWith('STOPFINDER_REQUEST') ? HALT : { journeys: [{ legs: [leg, { ...leg, transportation: { product: { class: 100 } } }] }] }).frage({ art: 'verbindungen', von: 'A', nach: 'B', datum: H, zeit: '13:00' });
  assert.deepEqual(r.verbindungen[0].teile.map(t => [t.linie, t.fuss, t.von, t.abSoll]), [['4', false, 'Markt', '2027-01-05T13:10'], ['', true, 'Markt', '2027-01-05T13:10']]);
});
