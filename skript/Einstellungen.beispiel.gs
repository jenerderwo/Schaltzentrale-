/**
 * Vorlage. Die echte Datei „Einstellungen“ liegt nur im privaten Google-Skript und im Drive-Ordner,
 * nie in diesem öffentlichen Repository.
 */
const EINSTELLUNGEN = {
  heuteSeite: 'https://example.com/heute',
  kalender: ['name@example.com'],
  hinweisOrdner: 'DRIVE-ORDNER-ID',
  hoerkatalog: 'GOOGLE-TABELLEN-ID', // nur für das Radio
  startorte: ['Zuhause'], // Vorschläge für Start und Ende des Tages
  orte: [{ wenn: 'text im titel, klein geschrieben', ort: 'Werkstatt' }],
  standardwege: [{ von: 'Zuhause', nach: 'Schule', beginn: '08:00', nachEnde: '', abfahrt: '07:20', wegzeit: 40, notiz: '' }],
  ausgeblendeteProjekte: ['TODOIST-PROJEKT-ID'],
  kacheln: {
    uebersicht: [{ gruppe: 'Planung', kacheln: [{ name: 'Kalender', info: 'Termine', url: 'https://calendar.google.com' }] }],
    werkstatt: []
  }
};
