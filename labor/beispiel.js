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
    radio: musik(h)
  };
}
/** Erfundener Hörverlauf über acht Wochen, bei jedem Aufruf gleich. */
function musik(heute) {
  const arten = ['warm', 'roh', 'hypnotisch', 'Raum hörbar', 'tanzbar', 'leise-karg', 'Bläser', 'instrumental', 'schräg'], songs = [];
  let z = 7;
  const w = n => (z = (z * 1103 + 12345) % 65536) % n;
  for (let i = 0; i < 160; i++) {
    const tag = new Date(heute + 'T12:00'); tag.setDate(tag.getDate() - 56 + Math.floor(i * 57 / 160));
    const e = [arten[w(9)], arten[w(9)], arten[w(9)]].filter((x, n, l) => l.indexOf(x) === n);
    const reaktion = e.includes('warm') && w(3) ? 'Like' : e.includes('schräg') && w(2) ? 'entfernt' : ['gehört', 'gehört', 'übersprungen', 'Like', 'gehört'][w(5)];
    songs.push([tag.toLocaleDateString('sv-SE'), 'Radio', i + 1, 'Band ' + (w(60) + 1), 'Lied ' + (i + 1), 'Album', e.join('; '), 'nein', reaktion, ['Profil', 'Profil', 'Rand', 'Nachzug'][w(4)], '', 1.2, 'spotify:track:beispiel' + i, '']);
  }
  return {
    songs: [['Datum', 'Playlist', 'Nr.', 'Künstler', 'Titel', 'Album', 'Eigenschaften', 'Einstreu', 'Reaktion', 'Herkunft', 'Richtung', 'Score', 'Spotify-Kennung', 'Reaktion geprüft am'], ...songs],
    vorrat: [['Künstler', 'Titel', 'Album', 'Eigenschaften', 'Herkunft', 'Richtung', 'Spotify-URI', 'Angelegt', 'Status', 'Lauf'], ['Band 99', 'Neues Lied', 'Album', 'warm; roh', 'Profil', '', 'spotify:track:beispielneu', heute, 'offen', '1']],
    notizen: [['Datum', 'Künstler', 'Werk', 'Song', 'Eigenschaften', 'Richtung', 'Quelle', 'Spotify-Kennung'], [heute, 'Band 3', '', '', 'Raum hörbar', 'positiv', 'Beispiel', '']],
    gewichte: [['Eigenschaft', 'Gewicht', 'Startwert', 'Achse'], ...arten.map((a, i) => [a, 0, i % 3 ? 0.3 : 0, 'Klang'])]
  };
}
