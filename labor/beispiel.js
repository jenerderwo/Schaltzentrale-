// Erfundene Daten für Vorschau und Tests. Aufbau wie im Betrieb (werkzeug.daten()).
import { tagPlus } from '../logik/aufgaben.js';
export function beispiel() {
  const h = tagPlus(0), m = tagPlus(1), d = n => tagPlus(n);
  const termin = (id, titel, von, bis, mehr) => ({ id, kalender: 0, titel, beginn: von, ende: bis, ganztags: von.length === 10, ort: '', text: '', farbe: '', ...mehr });
  const aufgabe = (id, inhalt, faellig, mehr) => ({ id, inhalt, faellig, notiz: '', serie: false, ...mehr });
  return {
    heute: h, zeit: Date.now(),
    termine: [
      termin('t1', 'Unterricht', h + 'T08:00', h + 'T12:15', { ort: 'Schule' }),
      termin('t2', 'Werkstatt', h + 'T14:00', h + 'T17:30', { text: '[Weg] ab 13:20 · 40 Min · Linie 5' }),
      termin('t3', 'Probe', h + 'T19:30', h + 'T21:30', { ort: 'Musterweg 1' }),
      termin('t4', 'Ferienbeginn', h, m),
      termin('t5', 'Zahnarzt', m + 'T10:00', m + 'T10:45', { ort: 'Praxis' })
    ],
    aufgaben: [
      aufgabe('a1', 'Saiten bestellen', d(-2)), aufgabe('a2', 'Rechnung schreiben', h), aufgabe('a3', 'Alex anrufen', h + 'T18:00'),
      aufgabe('a4', 'Blumen gießen', m, { serie: true }), aufgabe('a5', 'Steuer vorbereiten', d(6), { notiz: 'Frist: bis Ende des Monats' }),
      aufgabe('a6', 'Regal bauen', ''), aufgabe('a7', 'Leim nachkaufen', d(3)), aufgabe('a8', 'Hals schleifen', d(1) + 'T15:00')
    ],
    routinen: [], tage: {}, standards: [], hinweise: [{ text: 'Paket kommt heute.', mailId: '' }],
    kacheln: { uebersicht: [{ gruppe: 'Planung', kacheln: [{ name: 'Kalender', info: 'Termine', url: 'https://example.com' }] }], werkstatt: [] },
    radio: { songs: [], vorrat: [] }
  };
}
