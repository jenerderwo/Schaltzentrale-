// Testfälle für die Freitext-Erkennung. Ausführen: node tests/parse.test.js
// Bezugstag: Montag, 14.12.2026. Neue Fälle hier ergänzen, wenn David eine Formulierung meldet (Regel auch in der Spezifikation eintragen).
import { parse } from '../logik/parse.js';
const H = new Date(2026, 11, 14);
const F = [
 // [Eingabe, Titel, Datum, Uhrzeit, bis, Serie]
 ['Montag Abend essen mit Alex', 'Essen mit Alex', '2026-12-21', '19:00'],
 ['Montagabend essen mit Alex', 'Essen mit Alex', '2026-12-21', '19:00'],
 ['Essen mit Alex Montag abends', 'Essen mit Alex', '2026-12-21', '19:00'],
 ['morgen früh Bäcker', 'Bäcker', '2026-12-15', '08:00'],
 ['heute Abend Wäsche', 'Wäsche', '2026-12-14', '19:00'],
 ['Alex anrufen heute', 'Alex anrufen', '2026-12-14', null],
 ['um 18 Uhr Paket abholen', 'Paket abholen', '2026-12-14', '18:00'],
 ['Paket abholen 18:30', 'Paket abholen', '2026-12-14', '18:30'],
 ['übermorgen 18:30 Probe mit Kim', 'Probe mit Kim', '2026-12-16', '18:30'],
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
 // Aus der unabhängigen Prüfung vom 23.12.2026
 ['Zahnarzt 10.30 Uhr', 'Zahnarzt', '2026-12-14', '10:30'],
 ['Zahnarzt 21.12. 10.30 Uhr', 'Zahnarzt', '2026-12-21', '10:30'],
 ['Milch 1.5 l kaufen', 'Milch 1.5 l kaufen', null, null],
 ['Arzt 30.2.', 'Arzt 30.2.', null, null],
 ['Rechnung 25 Uhr', 'Rechnung 25 Uhr', null, null],
 ['Samstag 26.12. Kino', 'Kino', '2026-12-26', null],
 ['Samstag, den 2. Januar Kino', 'Kino', '2027-01-02', null],
 ['in drei Tagen Paket holen', 'Paket holen', '2026-12-17', null],
 ['in einer Woche Paket holen', 'Paket holen', '2026-12-21', null],
 ['Zahnarzt 21.12 um 9', 'Zahnarzt', '2026-12-21', '09:00'],
 ['bis Fr Bericht', 'Bericht', '2026-12-18', null, true],
 ['jeden Mo Müll', 'Müll', null, null, false, 'every monday'],
 ['Fr 15 Uhr', '', '2026-12-18', '15:00'],
 ['Leim holen Mi', 'Leim holen', '2026-12-16', null],
 ['Fr abends Kino', 'Kino', '2026-12-18', '19:00'],
 ['Sa 26.12. Kino', 'Kino', '2026-12-26', null],
 ['So geht das nicht', 'So geht das nicht', null, null],
 ['Mo, 21.12. um 9 Zahnarzt', 'Zahnarzt', '2026-12-21', '09:00'],
 ['Kurs 3.1.27 18.15', 'Kurs', '2027-01-03', '18:15'],
];
let fail = 0;
// [Eingabe, Datum, Uhrzeit] am Montag um 19:30
const ABEND = [['8 Uhr Wecker stellen', '2026-12-15', '08:00'], ['20 Uhr Anruf', '2026-12-14', '20:00'], ['heute 8 Uhr Notiz', '2026-12-14', '08:00'], ['Abend Wäsche', '2026-12-14', '19:00'], ['Freitag 8 Uhr Arzt', '2026-12-18', '08:00']];
for (const [ein, datum, zeit] of ABEND) { const r = parse(ein, new Date(2026, 11, 14, 19, 30)); if (r.datum !== datum || r.zeit !== zeit) { fail++; console.log('FEHLER abends', ein, JSON.stringify(r)); } }
for (const [ein, titel, datum, zeit, bis = false, serie = null] of F) {
  const r = parse(ein, H);
  const ok = r.titel === titel && r.datum === datum && r.zeit === zeit && r.bis === bis && r.serie === serie;
  if (!ok) { fail++; console.log('FEHLER', JSON.stringify(ein), '→', JSON.stringify(r)); }
}
console.log(F.length + ABEND.length - fail + ' von ' + (F.length + ABEND.length) + ' Testfällen ok');
process.exit(fail ? 1 : 0);
