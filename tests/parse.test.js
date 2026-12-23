// Testfälle für die Freitext-Erkennung. Ausführen: node tests/parse.test.js
// Bezugstag: Montag, 14.12.2026. Neue Fälle hier ergänzen, wenn David eine Formulierung meldet (Regel auch in der Spezifikation eintragen).
import { parse } from '../logik/parse.js';
const H = new Date(2026, 11, 14);
const F = [
 // [Eingabe, Titel, Datum, Uhrzeit, bis, Serie]
 ['Montag Abend essen mit Sonja', 'Essen mit Sonja', '2026-12-21', '19:00'],
 ['Montagabend essen mit Sonja', 'Essen mit Sonja', '2026-12-21', '19:00'],
 ['Essen mit Sonja Montag abends', 'Essen mit Sonja', '2026-12-21', '19:00'],
 ['morgen früh Bäcker', 'Bäcker', '2026-12-15', '08:00'],
 ['heute Abend Wäsche', 'Wäsche', '2026-12-14', '19:00'],
 ['Sonja anrufen heute', 'Sonja anrufen', '2026-12-14', null],
 ['um 18 Uhr Paket abholen', 'Paket abholen', '2026-12-14', '18:00'],
 ['Paket abholen 18:30', 'Paket abholen', '2026-12-14', '18:30'],
 ['übermorgen 18:30 Probe mit Pierre', 'Probe mit Pierre', '2026-12-16', '18:30'],
 ['Zahnarzt am 21.12. um 9:30', 'Zahnarzt', '2026-12-21', '09:30'],
 ['Zahnarzt 3.1. um 8', 'Zahnarzt', '2027-01-03', '08:00'],
 ['Gitarre abholen Freitag 15 Uhr', 'Gitarre abholen', '2026-12-18', '15:00'],
 ['Freitagnachmittag Holz bestellen', 'Holz bestellen', '2026-12-18', '15:00'],
 ['in 3 Tagen Paket zurückschicken', 'Paket zurückschicken', '2026-12-17', null],
 ['Steuer machen', 'Steuer machen', null, null],
 ['Rechnung schreiben bis Montag', 'Rechnung schreiben', '2026-12-21', null, true],
 ['bis 30. Dezember Geschenke kaufen', 'Geschenke kaufen', '2026-12-30', null, true],
 ['Hals fertig schleifen bis 30.12.', 'Hals fertig schleifen', '2026-12-30', null, true],
 ['Antrag abgeben bis Ende Januar', 'Antrag abgeben', '2027-01-31', null, true],
 ['Steuer bis Ende Februar 2027', 'Steuer', '2027-02-28', null, true],
 ['Reifen wechseln Anfang März', 'Reifen wechseln', '2027-03-01', null],
 ['Miete prüfen bis Monatsende', 'Miete prüfen', '2026-12-31', null, true],
 ['Bericht bis Ende der Woche', 'Bericht', '2026-12-18', null, true],
 ['am 24. Dezember Oma besuchen', 'Oma besuchen', '2026-12-24', null],
 ['Kündigung bis zum 5. Jan', 'Kündigung', '2027-01-05', null, true],
 ['Zeit bis zur Probe nutzen', 'Zeit bis zur Probe nutzen', null, null],
 ['jeden Montag 19 Uhr Bandprobe', 'Bandprobe', null, '19:00', false, 'every monday'],
];
let fail = 0;
for (const [ein, titel, datum, zeit, bis = false, serie = null] of F) {
  const r = parse(ein, H);
  const ok = r.titel === titel && r.datum === datum && r.zeit === zeit && r.bis === bis && r.serie === serie;
  if (!ok) { fail++; console.log('FEHLER', JSON.stringify(ein), '→', JSON.stringify(r)); }
}
console.log(F.length - fail + ' von ' + F.length + ' Testfällen ok');
process.exit(fail ? 1 : 0);
