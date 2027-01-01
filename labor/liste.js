// Alle Experimente. bereich: in welchem Reiter die Kachel erscheint ('uebersicht', 'werkstatt' oder 'urlaub').
// direkt: Name des Unterreiters. Das Experiment steht dann fest in seinem Reiter statt hinter einer Kachel (Reihenfolge wie hier).
// vonAnfang: auf jedem Gerät einmal von selbst eingeschaltet.
// name und kurz stehen auch in modul.js; hier noch einmal, damit die Liste ohne Laden der Experimente erscheint (tests/labor.test.js vergleicht).
export const EXPERIMENTE = [
  { id: 'unterwegs', name: 'Unterwegs', kurz: 'Dein nächster Weg auf einen Blick: wann du losmusst, welches Wetter dich erwartet und ob der Bus pünktlich ist.', bereich: 'uebersicht', karte: true, skript: true },
  { id: 'erfassen', name: 'Erfassen', kurz: 'Mehrere Aufgaben auf einmal sprechen, tippen oder aus anderen Apps teilen.', bereich: 'uebersicht' },
  { id: 'suche', name: 'Suche', kurz: 'Findet Aufgaben, Termine, Kacheln und Songs, auch mit Tippfehler.', bereich: 'uebersicht' },
  { id: 'woche', name: 'Wochenblick', kurz: 'Zeigt, welche Tage voll sind und wo Luft ist, und verteilt Aufgaben um.', bereich: 'uebersicht', karte: true, skript: true },
  { id: 'abendrunde', name: 'Abendrunde', kurz: 'Führt dich abends durch Aufräumen, Einpacken und Check-in und endet mit einem Blick auf morgen.', bereich: 'uebersicht', karte: true },
  { id: 'aufraeumen', name: 'Aufräumen', kurz: 'Geht liegen gebliebene Aufgaben einzeln mit dir durch.', bereich: 'uebersicht', karte: true },
  { id: 'griffbereit', name: 'Griffbereit', kurz: 'Deine wichtigsten Kacheln direkt auf „Heute“, passend zur Uhrzeit.', bereich: 'uebersicht', karte: true },
  { id: 'einpacken', name: 'Einpacken', kurz: 'Sagt dir abends und vor dem Losgehen, was du mitnehmen musst.', bereich: 'uebersicht', karte: true },
  { id: 'aufgefallen', name: 'Aufgefallen', kurz: 'Prüft heute und morgen auf Fehler und Engstellen, zum Beispiel eine Abfahrt nach Terminbeginn.', bereich: 'uebersicht', karte: true },
  { id: 'listen', name: 'Listen', kurz: 'Deine Wunschliste nach Preis und ein geführter Weg, Sachen zu verkaufen.', bereich: 'uebersicht', karte: true, skript: true },
  { id: 'erledigungen', name: 'Handy-Erledigungen', kurz: 'Führt dich Schritt für Schritt durch kleine Handy-Erledigungen wie den Stundenplan am Freitag.', bereich: 'uebersicht', karte: true },
  { id: 'merken', name: 'Wo ist was?', kurz: 'Merkt sich in einem Satz, wo etwas liegt und wer was geliehen hat, und findet es wieder.', bereich: 'uebersicht' },
  { id: 'luecke', name: 'Passt jetzt', kurz: 'Schlägt Aufgaben vor, die in deine freie Zeit bis zum nächsten Termin passen.', bereich: 'uebersicht', karte: true },
  { id: 'checkins', name: 'Check-ins', kurz: 'Zahlen in zehn Sekunden eintragen und den Verlauf ansehen.', bereich: 'uebersicht', karte: true, skript: true },
  { id: 'ruhe', name: 'Ruhige Uhr', kurz: 'Im Unterricht nur Uhrzeit, Restzeit und was danach kommt, sonst nichts.', bereich: 'uebersicht', karte: true },
  { id: 'wegzeit', name: 'Wegzeit', kurz: 'Stoppt mit zwei Antippern, wie lange deine Wege wirklich dauern, und prüft damit deine Standardwege.', bereich: 'uebersicht', karte: true },
  { id: 'geschmack', name: 'Musik-Rückblick', kurz: 'Zeigt, was dir an Musik gerade gefällt und wohin sich dein Geschmack bewegt.', bereich: 'uebersicht' },
  { id: 'takt', name: 'Metronom', kurz: 'Metronom mit stillen Takten, langsam steigendem Tempo und gemerkten Stücken.', bereich: 'uebersicht' },
  { id: 'werkstattbuch', name: 'Werkstattbuch', kurz: 'Aufträge, Sammelbestellungen und Rechnungsangaben, die voneinander wissen.', bereich: 'werkstatt', karte: true },
  { id: 'leimuhr', name: 'Leimuhr', kurz: 'Sagt, wann die Zwingen ab können und wann die Leimstelle belastbar ist, für mehrere Teile zugleich.', bereich: 'werkstatt', karte: true },
  { id: 'stimmen', name: 'Stimmgerät', kurz: 'Stimmt über das Mikrofon und misst die Oktavreinheit, mit der Verschiebung am Steg in Millimetern.', bereich: 'werkstatt' },
  { id: 'saiten', name: 'Saitenspannung', kurz: 'Sagt, wie fest sich ein Satz anfühlt, und sucht Stärken für andere Stimmungen und Mensuren.', bereich: 'werkstatt' },
  { id: 'werkrechner', name: 'Werkrechner', kurz: 'Acht kleine Rechner für die Werkbank, von der Saitenlage bis zum Kondensator.', bereich: 'werkstatt' },
  { id: 'holzluft', name: 'Holz und Luft', kurz: 'Schätzt aus dem Wetter, wie trocken die Werkstatt wird, und wie viel Holz sich dadurch bewegt.', bereich: 'werkstatt', karte: true },
  { id: 'klopfton', name: 'Klopfton', kurz: 'Hört Klopftöne, vergleicht vorher und nachher und schätzt, wie steif ein Deckenholz ist.', bereich: 'werkstatt' },
  { id: 'urlaub', name: 'Packliste', kurz: 'Eure gemeinsame Packliste aus dem Google-Dokument, mit Abhaken und Countdown.', bereich: 'urlaub', karte: true, skript: true, direkt: 'Packliste', vonAnfang: true },
  { id: 'unterkuenfte', name: 'Unterkünfte', kurz: 'Hält fest, wo ihr gut geschlafen habt, was es gekostet hat und ob ihr wieder hinwollt.', bereich: 'urlaub', direkt: 'Unterkünfte', vonAnfang: true },
  { id: 'erkenntnisse', name: 'Erkenntnisse', kurz: 'Hält fest, was ihr aus einer Reise gelernt habt, als Grundlage für die nächsten Listen und Pläne.', bereich: 'urlaub', direkt: 'Erkenntnisse', vonAnfang: true },
  { id: 'urlaubsmodus', name: 'Urlaubsmodus', kurz: 'Räumt vor der Reise deine Aufgaben aus dem Weg und lässt Abläufe bis zur Rückkehr ruhen.', bereich: 'urlaub', karte: true, skript: true, direkt: 'Urlaubsmodus' }
];
