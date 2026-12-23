// Alle Experimente. bereich: in welchem Reiter die Kachel erscheint ('uebersicht', 'werkstatt' oder 'urlaub').
// name und kurz stehen auch in modul.js; hier noch einmal, damit die Liste ohne Laden der Experimente erscheint (tests/labor.test.js vergleicht).
export const EXPERIMENTE = [
  { id: 'urlaub', name: 'Urlaub', kurz: 'Eure gemeinsame Packliste aus dem Google-Dokument, mit Abhaken und Countdown.', bereich: 'urlaub', karte: true },
  { id: 'aufgefallen', name: 'Aufgefallen', kurz: 'Prüft heute und morgen auf Fehler und Engstellen, zum Beispiel eine Abfahrt nach Terminbeginn.', bereich: 'uebersicht', karte: true },
  { id: 'wegzeit', name: 'Wegzeit', kurz: 'Stoppt mit zwei Antippern, wie lange deine Wege wirklich dauern, und prüft damit deine Standardwege.', bereich: 'uebersicht', karte: true },
  { id: 'geschmack', name: 'Musik-Rückblick', kurz: 'Zeigt, was dir an Musik gerade gefällt und wohin sich dein Geschmack bewegt.', bereich: 'uebersicht' },
  { id: 'werkstattbuch', name: 'Werkstattbuch', kurz: 'Aufträge, Sammelbestellungen und Rechnungsangaben, die voneinander wissen.', bereich: 'werkstatt', karte: true }
];
