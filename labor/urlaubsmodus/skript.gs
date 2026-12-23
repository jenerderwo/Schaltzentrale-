/**
 * Urlaubsmodus: setzt nur die Skripteigenschaft ABLAUF_PAUSE_BIS (letzter Ruhetag JJJJ-MM-TT, leer = keine Pause).
 * Was dann ruht, entscheiden die Abläufe in der Datei „Ablaeufe“.
 */
function labor_urlaubsmodus(anfrage) {
  const ablage = PropertiesService.getScriptProperties();
  if (anfrage.art === 'setzen') {
    const bis = String(anfrage.bis || ''), heute = Utilities.formatDate(new Date(), ZEITZONE, 'yyyy-MM-dd');
    if (!bis) ablage.deleteProperty('ABLAUF_PAUSE_BIS');
    else if (/^\d{4}-\d\d-\d\d$/.test(bis) && bis >= heute) ablage.setProperty('ABLAUF_PAUSE_BIS', bis);
    else return { fehler: 'datum' };
  }
  return { bis: ablage.getProperty('ABLAUF_PAUSE_BIS') || '', eingerichtet: !!ablage.getProperty('ABLAUF_TABELLE') };
}

/** Liest nur. */
function labor_urlaubsmodus_pruefen() {
  const r = labor_urlaubsmodus({});
  return 'Urlaubsmodus: OK (' + (r.bis ? 'Pause bis ' + r.bis : 'keine Pause') + (r.eingerichtet ? '' : ', Abläufe noch nicht eingerichtet') + ')';
}
