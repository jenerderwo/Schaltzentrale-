/**
 * Check-ins: liest nur Datum, Art und Zahlen aus dem Logbuch, die geschriebenen Texte bleiben in der Tabelle.
 * Schreibt nur, wenn David in der App auf „Eintragen“ oder „Übertragen“ tippt, in derselben Schreibweise wie der Check-in-Ablauf.
 */
function labor_checkins(anfrage) {
  const id = (EINSTELLUNGEN.labor || {}).checkins;
  if (!id) throw new Error('In den Einstellungen fehlt die Kennung der Tabelle „Logbuch“.');
  const buch = SpreadsheetApp.openById(id), blatt = buch.getSheetByName('Check-ins');
  if (!blatt) throw new Error('Der Reiter „Check-ins“ fehlt.');
  const zone = buch.getSpreadsheetTimeZone();
  if (anfrage.art !== 'schreiben') return { zeilen: labor_checkins_zeilen(blatt, zone) };
  if (!/^\d{4}-\d\d-\d\d$/.test(anfrage.datum) || !['morgens', 'abends'].includes(anfrage.was)
    || !anfrage.werte.split(' · ').every(function (t) { return /^(Schlaf|Stimmung|Energie|Belastung) (10|[1-9](,\d)?)$/.test(t); })) throw new Error('Der Check-in ist unvollständig.');
  const sperre = LockService.getScriptLock();
  sperre.waitLock(20000);
  try {
    const da = labor_checkins_zeilen(blatt, zone).findIndex(function (z) { return z[0] === anfrage.datum && z[1] === anfrage.was; });
    const zahlen = anfrage.werte.split(' · ').map(function (t) { return t.replace(' ', ': '); });
    if (da < 0) {
      const nr = blatt.getLastRow() + 1;
      if (nr > blatt.getMaxRows()) blatt.insertRowsAfter(blatt.getMaxRows(), 50);
      const ziel = blatt.getRange(nr, 1, 1, 4);
      ziel.setNumberFormats([['yyyy-mm-dd', '@', '@', '@']]);
      ziel.setValues([[anfrage.datum, anfrage.was, anfrage.werte, zahlen.join('\n')]]);
    } else {
      // Vorhandener Check-in: nur die Zahlen ersetzen, alles Geschriebene bleibt stehen.
      const ziel = blatt.getRange(da + 2, 3, 1, 2), alt = String(ziel.getValues()[0][1] || '').split('\n');
      if (alt.length === 1 && !alt[0]) alt.pop();
      zahlen.forEach(function (z) {
        const wort = z.split(':')[0] + ':', i = alt.findIndex(function (a) { return a.startsWith(wort); });
        if (i < 0) { alt.unshift(z); return; }
        // Nur die Zahl am Anfang ersetzen, alles dahinter hat David geschrieben.
        const rest = alt[i].slice(wort.length).replace(/^\s*\d{1,2}([.,]\d)?(?!\d)/, '');
        alt[i] = z + (rest === alt[i].slice(wort.length) && rest.trim() ? ', ' + rest.trim() : rest);
      });
      ziel.setValues([[labor_checkins_mischen(String(ziel.getValues()[0][0] || ''), anfrage.werte), alt.join('\n')]]);
    }
    SpreadsheetApp.flush();
  } finally {
    sperre.releaseLock();
  }
  return { ok: true };
}
/** Zahlen, die in der App fehlen, bleiben aus dem alten Eintrag erhalten. */
function labor_checkins_mischen(alt, neu) {
  const r = {};
  (alt + ' · ' + neu).split(' · ').forEach(function (t) { const m = /^(\S+) (.+)$/.exec(t.trim()); if (m) r[m[1]] = m[2]; });
  return ['Schlaf', 'Stimmung', 'Energie', 'Belastung'].filter(function (k) { return r[k]; }).map(function (k) { return k + ' ' + r[k]; }).join(' · ');
}
function labor_checkins_zeilen(blatt, zone) {
  if (blatt.getLastRow() < 2) return [];
  return blatt.getRange(2, 1, blatt.getLastRow() - 1, 3).getValues().map(function (z) {
    return [z[0] instanceof Date ? Utilities.formatDate(z[0], zone, 'yyyy-MM-dd') : String(z[0]), String(z[1]), String(z[2])];
  });
}
function labor_checkins_pruefen() {
  if (!(EINSTELLUNGEN.labor || {}).checkins) return 'Check-ins: Kennung der Tabelle „Logbuch“ fehlt in den Einstellungen';
  return 'Check-ins: OK (' + labor_checkins({ art: 'lesen' }).zeilen.length + ' Einträge)';
}
