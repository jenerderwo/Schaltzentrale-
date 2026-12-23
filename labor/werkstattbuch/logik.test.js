import test from 'node:test';
import assert from 'node:assert/strict';
import * as l from './logik.js';
const H = '2027-01-11'; // Montag

test('Beträge lesen und schreiben', () => {
  assert.deepEqual(['1.234,50', '12.50', '12 €', '4,9', '0,05', '12,-', 'x', '', '1,234'].map(l.cent), [123450, 1250, 1200, 490, 5, 1200, null, null, null]);
  assert.equal(l.euro(123405), '1.234,05 €'); assert.equal(l.euro(5), '0,05 €');
});
test('Auftrag aus Freitext', () => {
  const a = l.leseAuftrag('Tele von Kim Muster: neuer Sattel bis Freitag 80 €', H);
  assert.deepEqual([a.instrument, a.kunde, a.arbeit, a.frist, a.preis], ['Tele', 'Kim Muster', 'Neuer Sattel', '2027-01-15', 8000]);
  const b = l.leseAuftrag('Bünde abrichten für Frau Beispiel, Tel 0151 0000000, bis 3.2. 149,50 Euro', H);
  assert.deepEqual([b.kunde, b.arbeit, b.frist, b.preis, b.telefon], ['Frau Beispiel', 'Bünde abrichten', '2027-02-03', 14950, '0151 0000000']);
});
test('Auftrag: keine falschen Treffer', () => {
  const a = l.leseAuftrag('Neue Saiten 10.46 und Riss am Steg leimen', H);
  assert.equal(a.frist, null); assert.equal(a.kunde, ''); assert.match(a.arbeit, /10\.46.*am Steg leimen/);
  assert.equal(l.leseAuftrag('Neuer Sattel für Strat', H).kunde, '');
  assert.deepEqual(l.leseAuftrag('Bass: Buchse wackelt', H).instrument, 'Bass');
  assert.equal(l.leseAuftrag('', H).arbeit, '');
  assert.equal(l.leseAuftrag('Hals schleifen heute', H).frist, H);
});
test('Artikel aus Freitext', () => {
  const s = l.beispielStand(H);
  const a = l.leseArtikel('2x Poti 500k 4,90 € bei Amazon für Kim', s);
  assert.deepEqual([a.name, a.menge, a.preis, a.haendler, a.bezug], ['Poti 500k', 2, 490, 'amazon', { art: 'auftrag', id: 'b1' }]);
  assert.deepEqual(l.leseArtikel('Gurt 12,90 für Alex', s).bezug, { art: 'person', name: 'Alex' });
  const c = l.leseArtikel('Kondensator 0,047 uF', s);
  assert.deepEqual([c.preis, c.menge, c.haendler, c.bezug.art], [null, 1, 'thomann', 'selbst']);
  assert.equal(l.leseArtikel('Saiten 10 für mich', s).bezug.art, 'selbst');
});
const stand = (artikel, auftraege = []) => ({ ...structuredClone(l.LEER), auftraege, artikel: artikel.map((a, i) => ({ id: 'x' + i, name: 'T' + i, menge: 1, status: 'korb', haendler: 'thomann', bezug: { art: 'selbst' }, seit: H, ...a })) });
const T = l.LEER.haendler[0];
test('Korb: sammeln, reif, Frist um', () => {
  assert.equal(l.korb(stand([]), T, H).lage, 'leer');
  assert.equal(l.korb(stand([{ preis: 1000 }]), T, H).lage, 'sammeln');
  assert.equal(l.korb(stand([{ preis: 1450, menge: 2 }]), T, H).lage, 'reif');
  assert.equal(l.korb(stand([{ preis: 2899 }]), T, H).fehlt, 1);
  assert.equal(l.korb(stand([{ preis: 1000, seit: '2027-01-05' }]), T, H).lage, 'sammeln');
  assert.equal(l.korb(stand([{ preis: 1000, seit: '2027-01-04' }]), T, H).lage, 'entscheiden');
  assert.equal(l.korb(stand([{ preis: 1000, haendler: 'amazon', seit: '2026-01-01' }]), l.LEER.haendler[1], H).lage, 'sammeln');
  assert.equal(l.korb(stand([{ preis: 9900, status: 'bestellt' }]), T, H).lage, 'leer');
});
test('Korb: ein dringender Auftrag zieht die Bestellung vor', () => {
  const s = stand([{ preis: 500, bezug: { art: 'auftrag', id: 'a' } }], [{ id: 'a', kunde: 'K', status: 'offen', frist: '2027-01-14', seit: H }]);
  const k = l.korb(s, T, H);
  assert.equal(k.frist.tag, '2027-01-10'); assert.equal(k.frist.grund, 'auftrag'); assert.equal(k.lage, 'entscheiden');
});
test('Lückenfüller: günstigste Mischung, nie zu wenig', () => {
  const f = [{ name: 'A', preis: 690 }, { name: 'B', preis: 350 }, { name: 'C', preis: 890 }];
  const r = l.fuellen(1000, f);
  assert.equal(r[0].summe, 1040); assert.deepEqual(r[0].teile.map(t => t.name + t.menge), ['A1', 'B1']);
  assert.ok(r.every(x => x.summe >= 1000));
  assert.deepEqual(l.fuellen(1000, []), []); assert.deepEqual(l.fuellen(0, f), []); assert.deepEqual(l.fuellen(99999, f), []);
});
test('Lückenfüller stimmt mit stumpfem Durchprobieren überein', () => {
  for (let n = 0; n < 200; n++) {
    const p = [1, 2, 3].map(i => ({ name: 'F' + i, preis: 100 + (n * 137 * i) % 900 })), ziel = 50 + (n * 311) % 2500;
    let best = Infinity;
    for (let a = 0; a <= 4; a++) for (let b = 0; a + b <= 4; b++) for (let c = 0; a + b + c <= 4; c++) { const s = a * p[0].preis + b * p[1].preis + c * p[2].preis; if (s >= ziel) best = Math.min(best, s); }
    assert.equal(l.fuellen(ziel, p)[0]?.summe ?? Infinity, best);
  }
});
test('Abrechnung teilt den Versand auf den Cent genau', () => {
  const s = stand([{ preis: 1000 }, { preis: 500, bezug: { art: 'person', name: 'Alex' } }, { preis: 250, menge: 2, bezug: { art: 'person', name: 'Sam' } }]);
  const g = l.abrechnung(s.artikel, s, 500);
  assert.equal(g.reduce((n, x) => n + x.betrag, 0), 2500);
  assert.deepEqual(g.map(x => x.versand), [168, 166, 166]);
  assert.match(l.nachricht(g[2]), /2x T2: 5,00 €[\s\S]*Zusammen 6,66 €/);
});
test('Abrechnung ohne eigene Artikel verteilt trotzdem alles', () => {
  const s = stand([{ preis: 500, bezug: { art: 'person', name: 'Alex' } }, { preis: 500, bezug: { art: 'person', name: 'Sam' } }, { preis: 500, bezug: { art: 'person', name: 'Jo' } }]);
  assert.equal(l.abrechnung(s.artikel, s, 500).reduce((n, x) => n + x.betrag, 0), 2000);
});
test('Auftrag wartet auf Teile, bis sie da sind', () => {
  let s = l.beispielStand(H); const a = () => s.auftraege[0];
  assert.match(l.lageText(a(), s, H), /Wartet auf Poti 500k \(noch nicht bestellt\)/);
  s = l.bestellt(s, 'thomann', H); assert.equal(l.lageText(a(), s, H), 'Wartet auf Poti 500k');
  s = l.angekommen(s, 'thomann'); assert.equal(l.lageText(a(), s, H), 'In Arbeit');
  assert.equal(s.artikel.find(x => x.id === 'c3').status, 'korb');
});
test('Anstehend und Reihenfolge', () => {
  const s = l.beispielStand(H), t = l.anstehend(s, H).map(x => x.text);
  assert.equal(t.length, 2); assert.match(t[0], /Thomann: Frist erreicht, es fehlen 6,30 €/); assert.match(t[1], /Konzertgitarre · Robin Beispiel: fällig morgen/);
  assert.deepEqual(l.sortiert(s.auftraege).map(a => a.id), ['b2', 'b1', 'b3']);
  assert.deepEqual(l.anstehend(l.LEER, H), []);
});
test('Gelöschter Auftrag lässt bestellte Teile stehen', () => {
  const s = l.auftragWeg(l.beispielStand(H), 'b1');
  assert.equal(s.artikel.length, 3); assert.equal(s.artikel[0].bezug.art, 'selbst');
});
test('Rechnung aus erkanntem Text', () => {
  const r = l.leseRechnung('Rechnung\nKim Muster\nMusterweg 1\n12345 Musterstadt\nkim@example.com\nTel: 0151 0000000\nNeuer Sattel 80,00 €\nSaiten 10-46 ..... 9,90\nSumme 89,90 €');
  assert.deepEqual([r.name, r.strasse, r.plz, r.ort, r.mail, r.telefon, r.summe], ['Kim Muster', 'Musterweg 1', '12345', 'Musterstadt', 'kim@example.com', '0151 0000000', 8990]);
  assert.deepEqual(r.posten, [{ text: 'Neuer Sattel', preis: 8000 }, { text: 'Saiten 10-46', preis: 990 }]);
  const p = l.rechnungPruefen(r); assert.deepEqual(p.hinweise, []); assert.equal(p.netto + p.steuer, 8990); assert.equal(p.netto, 7555);
  assert.match(l.rechnungPruefen({ ...r, summe: 9000 }).hinweise[0], /ergeben 89,90 €.*90,00 €/);
});
test('Rechnung: einzeilige Anschrift, beschriftete Felder, leerer Text', () => {
  const r = l.leseRechnung('Name: Robin Beispiel\nAdresse: Beispielstraße 12a, 54321 Bad Beispiel\nEinstellen 45 €');
  assert.deepEqual([r.name, r.strasse, r.plz, r.ort, r.posten[0].preis], ['Robin Beispiel', 'Beispielstraße 12a', '54321', 'Bad Beispiel', 4500]);
  assert.equal(l.rechnungPruefen(l.leseRechnung('')).hinweise.length, 4);
});
test('Rechnung aus einem Auftrag', () => {
  const s = l.beispielStand(H), r = l.rechnungAus(s.auftraege[0], s);
  assert.deepEqual([r.plz, r.ort, l.rechnungPruefen(r).gesamt], ['12345', 'Musterstadt', 7480]);
  assert.match(l.rechnungText(r), /2x Poti 500k: 9,80 €/);
});
test('Sicherung geht hin und zurück, Unpassendes wird abgelehnt', () => {
  const s = l.beispielStand(H);
  assert.deepEqual(l.ausSicherung(JSON.stringify(s)), s);
  for (const x of ['', 'null', '{}', '[]', '{"fassung":1}', JSON.stringify({ ...s, artikel: [{ id: 'a' }] })]) assert.equal(l.ausSicherung(x), null);
});

test('Auftrag: Name vor dem Doppelpunkt, Arbeit nach dem Namen, Spanne als Frist', () => {
  const f = t => { const { kunde, instrument, arbeit, frist, preis } = l.leseAuftrag(t, H); return [kunde, instrument, arbeit, frist, preis]; };
  assert.deepEqual(f('Kim: Tele einstellen 60€'), ['Kim', 'Tele', 'Einstellen', null, 6000]);
  assert.deepEqual(f('Ukulele von Toni Sattel 45 € bis in zwei Wochen'), ['Toni', 'Ukulele', 'Sattel', l.plusTage(H, 14), 4500]);
  assert.deepEqual(f('Tele von Kim Steg: neuer Sattel in 3 Tagen'), ['Kim Steg', 'Tele', 'Neuer Sattel', l.plusTage(H, 3), null]);
  assert.deepEqual(f('Sattel für Frau Steg').slice(0, 3), ['Frau Steg', '', 'Sattel']);
  assert.deepEqual(f('E-Gitarre: Buchse wackelt').slice(0, 3), ['', 'E-Gitarre', 'Buchse wackelt']);
  assert.deepEqual(f('Bünde: abrichten').slice(0, 2), ['', 'Bünde']);
});
test('Artikel: Preis mit Punkt, aber kein Saitensatz', () => {
  const f = t => { const { name, preis } = l.leseArtikel(t); return [name, preis]; };
  assert.deepEqual(f('Buchse 6.90'), ['Buchse', 690]);
  assert.deepEqual(f('Saiten 10.46'), ['Saiten 10.46', null]);
  assert.deepEqual(f('Saiten 10.46 6.90'), ['Saiten 10.46', 690]);
});
