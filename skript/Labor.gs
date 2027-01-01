/**
 * Schaltzentrale – Teile der Experimente aus dem Labor. Nicht von Hand ändern: entsteht mit „node labor/buendeln.mjs“
 * aus labor/<id>/skript.gs. Echte Kennungen stehen in „Einstellungen“ unter labor.
 */

// ==================== checkins ====================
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

// ==================== listen ====================
/**
 * Listen: Wunschliste und Verkaufen aus dem Todoist-Projekt „Listen“ (Spezifikation I2).
 * EINSTELLUNGEN.labor.listen = { projekt: 'KENNUNG', wunsch: 'ABSCHNITT-KENNUNG', verkauf: 'ABSCHNITT-KENNUNG' }
 * Benutzt todoist(…) aus Code.gs. Schreibt nur in diese beiden Abschnitte.
 */
function labor_listen(anfrage) {
  const e = (EINSTELLUNGEN.labor || {}).listen;
  if (!e || !e.projekt) return { fehler: 'einstellung' };
  const ergebnisse = {}, befehle = anfrage.befehle || [];
  if (befehle.length) {
    const da = {};
    labor_listen_lesen_(e).forEach(function (x) { da[x.id] = x; });
    const senden = [];
    befehle.forEach(function (b) {
      const alt = da[b.id];
      if (b.art === 'neu' && e[b.liste] && String(b.inhalt || '').trim()) {
        senden.push({ type: 'item_add', uuid: b.uuid, temp_id: b.uuid, args: { content: b.inhalt.trim(), description: b.text || '', project_id: e.projekt, section_id: e[b.liste] } });
      } else if (b.art === 'erledigt') {
        if (alt) senden.push({ type: 'item_close', uuid: b.uuid, args: { id: b.id } }); else ergebnisse[b.uuid] = 'ok'; // ist schon weg
      } else if (b.art === 'aendern' && alt) {
        if (alt.inhalt === b.inhalt && alt.text === b.text) ergebnisse[b.uuid] = 'ok';
        // Wurde der Eintrag inzwischen in Todoist geändert, nichts überschreiben.
        else if (alt.inhalt !== b.vorher.inhalt || alt.text !== b.vorher.text) ergebnisse[b.uuid] = 'weg';
        else {
          senden.push({ type: 'item_update', uuid: b.uuid, args: { id: b.id, content: b.inhalt, description: b.text } });
          da[b.id] = { id: b.id, inhalt: b.inhalt, text: b.text };
        }
      } else ergebnisse[b.uuid] = 'weg';
    });
    if (senden.length) {
      const status = todoist('/sync', { method: 'post', payload: { commands: JSON.stringify(senden) } }).sync_status || {};
      senden.forEach(function (s) {
        const st = status[s.uuid];
        if (st === 'ok') ergebnisse[s.uuid] = 'ok';
        else if (st && st.http_code < 500 && st.http_code !== 429) ergebnisse[s.uuid] = 'weg';
      });
    }
  }
  return { eintraege: labor_listen_lesen_(e), ergebnisse: ergebnisse };
}

function labor_listen_lesen_(e) {
  let alle = [], weiter = '';
  do {
    const seite = todoist('/tasks?limit=200&project_id=' + encodeURIComponent(e.projekt) + (weiter ? '&cursor=' + encodeURIComponent(weiter) : ''));
    alle = alle.concat(seite.results);
    weiter = seite.next_cursor;
  } while (weiter);
  return alle.filter(function (t) { return t.section_id === e.wunsch || t.section_id === e.verkauf; }).map(function (t) {
    return { id: t.id, liste: t.section_id === e.wunsch ? 'wunsch' : 'verkauf', inhalt: t.content, text: t.description || '', seit: t.added_at ? ortszeit(t.added_at).slice(0, 10) : '' };
  });
}

/** Liest nur. Wird aus „pruefen“ aufgerufen. */
function labor_listen_pruefen() {
  const r = labor_listen({});
  if (r.fehler) return 'Listen: Einstellung EINSTELLUNGEN.labor.listen fehlt';
  const n = function (l) { return r.eintraege.filter(function (x) { return x.liste === l; }).length; };
  return 'Listen: OK (' + n('wunsch') + ' Wünsche, ' + n('verkauf') + ' Artikel zum Verkaufen)';
}

// ==================== unterwegs ====================
/**
 * Labor „unterwegs“: fragt die Fahrplanauskunft Baden-Württemberg (EFA-BW, Angebot von MobiData BW / NVBW) ab.
 * Nur lesend, nur Haltestellen und Uhrzeiten gehen hinaus. Antworten werden zwischengespeichert, wie es die Bedingungen verlangen.
 * anfrage: { art: 'live', liste: [{ halt, datum, zeit } | null] } oder { art: 'verbindungen', von, nach, datum, zeit }
 */
const LABOR_UNTERWEGS_EFA = 'https://www.efa-bw.de/nvbw/';

function labor_unterwegs(anfrage) {
  if (anfrage.art === 'live') return labor_unterwegs_live((anfrage.liste || []).slice(0, 6));
  if (anfrage.art === 'verbindungen') return labor_unterwegs_verbindungen(anfrage);
  return { fehler: 'unbekannt' };
}

/** Mehrere Abfragen auf einmal. ab: { schluessel, pfad, werte, sekunden } → je Abfrage die gekürzte Antwort oder null */
function labor_unterwegs_holen(abfragen, kuerzen) {
  const speicher = CacheService.getScriptCache(), ergebnis = [], offen = [];
  abfragen.forEach(function (a, i) {
    ergebnis[i] = null;
    if (!a) return;
    const alt = speicher.get('unterwegs:' + a.schluessel);
    if (alt) ergebnis[i] = JSON.parse(alt); else offen.push({ a: a, i: i });
  });
  if (!offen.length) return ergebnis;
  const antworten = UrlFetchApp.fetchAll(offen.map(function (o) {
    const werte = Object.assign({ outputFormat: 'rapidJSON', coordOutputFormat: 'WGS84[dd.ddddd]' }, o.a.werte);
    return { url: LABOR_UNTERWEGS_EFA + o.a.pfad + '?' + Object.keys(werte).map(function (k) { return k + '=' + encodeURIComponent(werte[k]); }).join('&'), muteHttpExceptions: true };
  }));
  antworten.forEach(function (r, n) {
    const o = offen[n];
    if (r.getResponseCode() !== 200) { console.error('EFA ' + o.a.pfad + ': ' + r.getResponseCode()); return; }
    try {
      ergebnis[o.i] = kuerzen(JSON.parse(r.getContentText()));
      const text = JSON.stringify(ergebnis[o.i]);
      if (ergebnis[o.i] !== null && text.length < 90000) speicher.put('unterwegs:' + o.a.schluessel, text, o.a.sekunden);
    } catch (err) {
      console.error('EFA ' + o.a.pfad + ': unerwartete Antwort');
    }
  });
  return ergebnis;
}

/** Namen → { id, name } der am besten passenden Haltestelle oder null */
function labor_unterwegs_halte(namen) {
  return labor_unterwegs_holen(namen.map(function (n) {
    return n && { schluessel: 'halt:' + String(n).slice(0, 150), pfad: 'XML_STOPFINDER_REQUEST', werte: { type_sf: 'any', name_sf: String(n).slice(0, 150), anyObjFilter_sf: 2 }, sekunden: 21600 };
  }), function (r) {
    const halte = (r.locations || []).filter(function (l) { return l.type === 'stop' && l.id; });
    halte.sort(function (a, b) { return (b.isBest === true) - (a.isBest === true) || (b.matchQuality || 0) - (a.matchQuality || 0); });
    return halte.length ? { id: halte[0].id, name: halte[0].name } : null;
  });
}

function labor_unterwegs_zeit(iso) {
  return iso ? Utilities.formatDate(new Date(iso), 'Europe/Berlin', "yyyy-MM-dd'T'HH:mm") : '';
}
function labor_unterwegs_aus(o) {
  const stand = [].concat(o.realtimeStatus || [], ((o.location || {}).properties || {}).realtimeStatus || []);
  return o.isCancelled === true || stand.indexOf('TRIP_CANCELLED') >= 0 || stand.indexOf('DEPARTURE_CANCELLED') >= 0;
}

function labor_unterwegs_live(liste) {
  const halte = labor_unterwegs_halte(liste.map(function (x) { return x && x.halt; }));
  const abfahrten = labor_unterwegs_holen(liste.map(function (x, i) {
    if (!x || !halte[i]) return null;
    return { schluessel: 'ab:' + [halte[i].id, x.datum, x.zeit].join('|'), pfad: 'XML_DM_REQUEST', sekunden: 60,
      werte: { mode: 'direct', type_dm: 'stop', name_dm: halte[i].id, itdDate: String(x.datum).replace(/-/g, ''), itdTime: String(x.zeit).replace(':', ''), useRealtime: 1, depType: 'stopEvents', limit: 40 } };
  }), function (r) {
    return (r.stopEvents || []).map(function (e) {
      const t = e.transportation || {}, p = (e.location || {}).properties || {};
      return { linie: t.number || t.disassembledName || t.name || '', richtung: (t.destination || {}).name || '', soll: labor_unterwegs_zeit(e.departureTimePlanned), ist: labor_unterwegs_zeit(e.departureTimeEstimated),
        faelltAus: labor_unterwegs_aus(e), steig: p.platformName || p.platform || '', steigGeplant: p.plannedPlatformName || '' };
    });
  });
  return { live: abfahrten };
}

function labor_unterwegs_verbindungen(a) {
  const halte = labor_unterwegs_halte([a.von, a.nach]);
  if (!halte[0] || !halte[1]) return { verbindungen: null };
  const r = labor_unterwegs_holen([{ schluessel: 'vb:' + [halte[0].id, halte[1].id, a.datum, a.zeit].join('|'), pfad: 'XML_TRIP_REQUEST2', sekunden: 60,
    werte: { type_origin: 'any', name_origin: halte[0].id, type_destination: 'any', name_destination: halte[1].id, itdDate: String(a.datum).replace(/-/g, ''), itdTime: String(a.zeit).replace(':', ''), itdTripDateTimeDepArr: 'dep', calcNumberOfTrips: 5, useRealtime: 1, genC: 0 } }], function (r) {
    return (r.journeys || []).map(function (j) {
      return { teile: (j.legs || []).map(function (l) {
        const t = l.transportation || {}, o = l.origin || {}, d = l.destination || {}, name = function (x) { return (x.parent || {}).name && x.type === 'platform' ? x.parent.name : x.name || ''; };
        const klasse = (t.product || {}).class;
        return { linie: t.name || t.disassembledName || t.number || '', fuss: !t.product || klasse === 99 || klasse === 100, von: name(o), nach: name(d),
          abSoll: labor_unterwegs_zeit(o.departureTimePlanned), abIst: labor_unterwegs_zeit(o.departureTimeEstimated), anSoll: labor_unterwegs_zeit(d.arrivalTimePlanned), anIst: labor_unterwegs_zeit(d.arrivalTimeEstimated),
          faelltAus: labor_unterwegs_aus(l) || labor_unterwegs_aus(o) };
      }) };
    });
  });
  return { verbindungen: r[0] };
}

/** Liest nur: eine bekannte Haltestelle und ihre nächsten Abfahrten. */
function labor_unterwegs_pruefen() {
  const jetzt = labor_unterwegs_zeit(new Date().toISOString());
  const r = labor_unterwegs_live([{ halt: 'Stuttgart Hauptbahnhof', datum: jetzt.slice(0, 10), zeit: jetzt.slice(11) }]).live[0];
  if (!r) return 'Unterwegs: Die Fahrplanauskunft antwortet nicht wie erwartet.';
  return 'Unterwegs: OK (' + r.length + ' Abfahrten am Stuttgarter Hauptbahnhof, ' + r.filter(function (a) { return a.ist; }).length + ' davon mit Echtzeit)';
}

// ==================== urlaub ====================
/**
 * Urlaub: gemeinsame Packliste. Das Google-Dokument ist die einzige Quelle.
 * Einstellungen (nur im privaten Skript): EINSTELLUNGEN.labor.urlaub = { suche: 'Packliste', dokumente: ['KENNUNG'] }
 * Geöffnet werden nur Dokumente, deren Titel den Suchtext enthält oder die dort stehen.
 */
function labor_urlaub(anfrage) {
  if (anfrage.art === 'dokumente') return { dokumente: labor_urlaub_dokumente_() };
  if (anfrage.art === 'anlegen') return labor_urlaub_anlegen_(anfrage);
  if (anfrage.art === 'dateien') return labor_urlaub_dateien_(anfrage);
  const sperre = LockService.getScriptLock();
  if (!sperre.tryLock(15000)) return { fehler: 'besetzt' };
  try {
    if (!labor_urlaub_erlaubt_(anfrage.id)) return { fehler: 'unbekannt' };
    const ergebnisse = {};
    let doc = DocumentApp.openById(anfrage.id);
    if ((anfrage.befehle || []).length) {
      // Kam die Antwort beim letzten Mal nicht an, schickt die App denselben Befehl noch einmal. Er darf nicht überschreiben, was andere seitdem geändert haben.
      const merker = CacheService.getScriptCache();
      anfrage.befehle.forEach(function (b) {
        const schon = merker.get('urlaub-' + b.uuid);
        if (schon) { ergebnisse[b.uuid] = schon; return; }
        try { ergebnisse[b.uuid] = labor_urlaub_befehl_(doc.getBody(), b); } catch (err) { console.error(err); } // ohne Ergebnis versucht es die App wieder
      });
      doc.saveAndClose();
      Object.keys(ergebnisse).forEach(function (u) { merker.put('urlaub-' + u, ergebnisse[u], 21600); });
      doc = DocumentApp.openById(anfrage.id); // frisch, samt dem, was andere inzwischen geschrieben haben
    }
    return { id: anfrage.id, titel: doc.getName(), url: doc.getUrl(), absaetze: labor_urlaub_absaetze_(doc.getBody()), ergebnisse: ergebnisse, zeile: 1000 }; // zeile: so lang darf eine neue sein
  } finally {
    sperre.releaseLock();
  }
}

function labor_urlaub_einstellung_() {
  const e = (EINSTELLUNGEN.labor || {}).urlaub || {};
  return { suche: e.suche || 'Packliste', dokumente: e.dokumente || [] };
}

/** Direkt nachgesehen statt gesucht: Drives Suche findet ein neues Dokument erst mit Verzögerung. */
function labor_urlaub_erlaubt_(id) {
  const e = labor_urlaub_einstellung_();
  let datei = null;
  try { datei = DriveApp.getFileById(String(id)); } catch (err) { return false; }
  return !datei.isTrashed() && datei.getMimeType() === 'application/vnd.google-apps.document' && (e.dokumente.indexOf(id) >= 0 || datei.getName().toLowerCase().indexOf(e.suche.toLowerCase()) >= 0);
}

/** Zuletzt bearbeitete zuerst */
function labor_urlaub_dokumente_() {
  const e = labor_urlaub_einstellung_(), gesehen = {};
  const merke = function (d) { if (!d.isTrashed()) gesehen[d.getId()] = { id: d.getId(), titel: d.getName(), geaendert: d.getLastUpdated().getTime() }; };
  const treffer = DriveApp.searchFiles('title contains "' + e.suche.replace(/["\\]/g, '') + '" and mimeType = "application/vnd.google-apps.document" and trashed = false');
  for (let i = 0; i < 30 && treffer.hasNext(); i++) merke(treffer.next());
  const neu = CacheService.getScriptCache().get('urlaub-neu');
  e.dokumente.concat(neu ? [neu] : []).forEach(function (id) { try { merke(DriveApp.getFileById(id)); } catch (err) { console.error(err); } });
  return Object.keys(gesehen).map(function (k) { return gesehen[k]; }).sort(function (a, b) { return b.geaendert - a.geaendert; });
}

/** Absätze und Listenpunkte der obersten Ebene; alles andere (Tabellen, Bilder) bleibt leer, damit die Nummern stimmen. */
function labor_urlaub_text_(teil) {
  const typ = teil.getType(), P = DocumentApp.ElementType;
  if (typ === P.PARAGRAPH) return teil.asParagraph();
  if (typ === P.LIST_ITEM) return teil.asListItem();
  return null;
}

/** Durchgestrichen gilt, wenn mehr als die Hälfte der sichtbaren Zeichen durchgestrichen ist. */
function labor_urlaub_durch_(absatz) {
  const t = absatz.editAsText(), s = t.getText();
  let ja = 0, alle = 0;
  for (let i = 0; i < Math.min(s.length, 200); i++) if (s[i].trim()) { alle++; if (t.isStrikethrough(i)) ja++; }
  return alle > 0 && ja * 2 > alle;
}

function labor_urlaub_absaetze_(body) {
  const r = [];
  for (let i = 0; i < Math.min(body.getNumChildren(), 1000); i++) {
    const a = labor_urlaub_text_(body.getChild(i));
    if (!a || !a.getText().trim()) { r.push({ text: '' }); continue; }
    const liste = a.getType() === DocumentApp.ElementType.LIST_ITEM;
    r.push({
      text: a.getText(),
      durch: labor_urlaub_durch_(a),
      titel: a.getHeading() !== DocumentApp.ParagraphHeading.NORMAL,
      // Googles Kästchen haben keine lesbare Art; ob sie angehakt sind, verrät Google Skripten nicht.
      kasten: liste && !a.getGlyphType()
    });
  }
  return r;
}

function labor_urlaub_kurz_(s) { return String(s || '').replace(/\s+/g, ' ').trim(); }

/** Ohne getippten Haken oder Strich davor */
function labor_urlaub_nackt_(s) { return s.replace(/^(?:[✓✔☑✅☐•*-]|\[ ?x? ?\]|x(?=\s))\s*/i, ''); }

/** Alle Zeilen mit Inhalt: { i, text, titel: beginnt eine Liste, liste: Name der Liste, zu der sie gehört } */
function labor_urlaub_zeilen_(body) {
  const r = [];
  let liste = '';
  for (let i = 0; i < body.getNumChildren(); i++) {
    const a = labor_urlaub_text_(body.getChild(i)), s = a && labor_urlaub_kurz_(a.getText());
    if (!s) continue;
    const titel = a.getHeading() !== DocumentApp.ParagraphHeading.NORMAL || /^[^:]{1,40}:$/.test(s);
    if (titel) liste = s.replace(/:$/, '');
    r.push({ i: i, text: s, titel: titel, liste: liste });
  }
  return r;
}
function labor_urlaub_naechste_(zeilen, nr) {
  return zeilen.reduce(function (beste, z) { return !beste || Math.abs(z.i - nr) < Math.abs(beste.i - nr) ? z : beste; }, null);
}

/**
 * Die gemeinte Zeile oder null. Gleicher Text in derselben Liste, am nächsten an der alten Stelle. In einer anderen Liste nur,
 * wenn es den Text beim Antippen ein einziges Mal gab (b.einzig): Dann wurde die Zeile verschoben und ist nicht eine andere mit gleichem Namen.
 */
function labor_urlaub_finde_(body, b) {
  const dinge = labor_urlaub_zeilen_(body).filter(function (z) { return !z.titel; });
  const passt = [
    function (z) { return z.text === b.roh; },
    function (z) { return labor_urlaub_nackt_(z.text) === labor_urlaub_nackt_(b.roh); } // inzwischen kam ein Haken davor oder weg
  ];
  for (let k = 0; k < 2; k++) {
    const l = dinge.filter(passt[k]), hier = l.filter(function (z) { return z.liste === b.liste || !z.liste; });
    if (hier.length) return labor_urlaub_naechste_(hier, b.nr);
    if (l.length === 1 && b.einzig) return l[0];
  }
  return null;
}

/** 'ok' | 'weg' (Zeile wurde inzwischen geändert oder gelöscht) | 'auf:<Liste>' (gewünschte Liste gibt es nicht mehr, steht jetzt dort) */
function labor_urlaub_befehl_(body, b) {
  if (b.art === 'haken') {
    const z = labor_urlaub_finde_(body, b), i = z ? z.i : -1;
    if (!z) return 'weg';
    const absatz = labor_urlaub_text_(body.getChild(i)), t = absatz.editAsText();
    const zeichen = /^\s*(?:[✓✔☑✅]|\[x\]|x(?=\s))\s*/i.exec(t.getText());
    if (!b.an && zeichen && zeichen[0].length < t.getText().length) t.deleteText(0, zeichen[0].length - 1);
    t.setStrikethrough(!!b.an);
    return 'ok';
  }
  if (b.art === 'neu') {
    const text = labor_urlaub_kurz_(b.text).slice(0, 1000), zeilen = labor_urlaub_zeilen_(body);
    if (!text) return 'weg';
    // Heißt die Liste inzwischen anders, kommt es auf die, die jetzt an ihrer Stelle steht. Getipptes geht nie verloren.
    const koepfe = zeilen.filter(function (z) { return z.titel; }), gleiche = koepfe.filter(function (z) { return z.text === b.titel; });
    const ziel = labor_urlaub_naechste_(gleiche.length ? gleiche : koepfe, b.nr), antwort = ziel && !gleiche.length ? 'auf:' + ziel.liste : 'ok';
    // Eine Liste reicht bis zur nächsten Überschrift. Eingefügt wird nach ihrem letzten Ding.
    const kopf = ziel ? ziel.i : -1;
    let letzte = ziel ? kopf : body.getNumChildren() - 1;
    for (let k = ziel ? zeilen.indexOf(ziel) + 1 : 0; k < zeilen.length && (!ziel || !zeilen[k].titel); k++) {
      if (labor_urlaub_nackt_(zeilen[k].text).toLowerCase() === text.toLowerCase()) return antwort; // steht schon da
      letzte = zeilen[k].i;
    }
    const vorbild = labor_urlaub_text_(body.getChild(letzte));
    let neu;
    if (letzte > kopf && vorbild && vorbild.getType() === DocumentApp.ElementType.LIST_ITEM) {
      neu = body.insertListItem(letzte + 1, vorbild.copy());
      neu.setText(text);
    } else neu = body.insertParagraph(letzte + 1, text);
    neu.editAsText().setStrikethrough(false).setUnderline(false).setBold(false);
    return antwort;
  }
  return 'weg';
}

/**
 * Dateien für „Unterlagen“: { worte: ['Ort', …] } → { passt: Dateien, in denen ein Wort vorkommt, neu: zuletzt hinzugefügte PDFs und Bilder }.
 * Liest nur Namen und Adressen, nie den Inhalt, und ändert nichts.
 */
function labor_urlaub_dateien_(anfrage) {
  const suche = labor_urlaub_einstellung_().suche.toLowerCase(), gesehen = {};
  const nimm = function (abfrage, hoechstens, zeigen) {
    const treffer = DriveApp.searchFiles(abfrage + ' and trashed = false'), r = [];
    for (let i = 0; i < hoechstens && treffer.hasNext(); i++) {
      const d = treffer.next(), art = d.getMimeType(), titel = d.getName();
      if (gesehen[d.getId()] || titel.toLowerCase().indexOf(suche) >= 0 || !/pdf|^image\/|google-apps\.(document|spreadsheet|presentation)|msword|officedocument|pkpass|text\/(plain|html|calendar)/.test(art)) continue;
      r.push({ id: d.getId(), titel: titel, art: art, url: d.getUrl(), um: d.getDateCreated().getTime() });
    }
    r.sort(function (a, b) { return b.um - a.um; });
    return r.slice(0, zeigen).map(function (d) { gesehen[d.id] = true; return d; });
  };
  const worte = (anfrage.worte || []).slice(0, 3).map(function (s) { return labor_urlaub_kurz_(s).replace(/["\\]/g, '').slice(0, 60); }).filter(String);
  const passt = worte.length ? nimm('(' + worte.map(function (s) { return 'fullText contains "' + s + '"'; }).join(' or ') + ')', 60, 12) : [];
  const seit = new Date(Date.now() - 45 * 864e5).toISOString().slice(0, 19);
  return { passt: passt, neu: nimm('(mimeType = "application/pdf" or mimeType contains "image/") and modifiedDate > "' + seit + '"', 150, 10) };
}

/** Neues Dokument für die nächste Reise. Liegt danach in „Meine Ablage“; geteilt wird es von Hand. */
function labor_urlaub_anlegen_(anfrage) {
  const titel = labor_urlaub_kurz_(anfrage.titel).slice(0, 100), suche = labor_urlaub_einstellung_().suche;
  if (titel.toLowerCase().indexOf(suche.toLowerCase()) < 0) return { fehler: 'titel' };
  const da = labor_urlaub_dokumente_().filter(function (d) { return d.titel === titel; })[0];
  if (da) return { fehler: 'gibt es schon', id: da.id };
  const doc = DocumentApp.create(titel), body = doc.getBody();
  (anfrage.absaetze || []).slice(0, 500).forEach(function (s, i) {
    const p = i ? body.appendParagraph(s) : body.getChild(0).asParagraph();
    if (!i) p.setText(s);
    p.editAsText().setUnderline(/^[^:]{1,40}:$/.test(s));
  });
  doc.saveAndClose();
  CacheService.getScriptCache().put('urlaub-neu', doc.getId(), 21600);
  return { id: doc.getId(), titel: titel, url: doc.getUrl() };
}

/** Liest nur. Wird aus „pruefen“ aufgerufen. */
function labor_urlaub_pruefen() {
  const d = labor_urlaub_dokumente_();
  if (!d.length) return 'Urlaub: kein Dokument mit „' + labor_urlaub_einstellung_().suche + '“ im Titel gefunden';
  const n = labor_urlaub_absaetze_(DocumentApp.openById(d[0].id).getBody()).filter(function (a) { return a.text; }).length;
  return 'Urlaub: OK (' + d.length + ' Packlisten, neueste mit ' + n + ' Zeilen)';
}

// ==================== urlaubsmodus ====================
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

// ==================== woche ====================
/** Wochenblick: Termine der nächsten Tage, gleiche Form wie termineLesen(). Liest nur. */
function labor_woche(anfrage) {
  const tage = Math.min(Math.max(Number(anfrage.tage) || 7, 1), 14);
  const von = new Date();
  von.setHours(0, 0, 0, 0);
  const bis = new Date(von);
  bis.setDate(bis.getDate() + tage);
  const alle = [];
  EINSTELLUNGEN.kalender.forEach(function (id, nr) {
    const kalender = CalendarApp.getCalendarById(id);
    if (!kalender) throw new Error('Ein Kalender wurde nicht gefunden.');
    kalender.getEvents(von, bis).forEach(function (t) {
      const ganztags = t.isAllDayEvent(), form = ganztags ? 'yyyy-MM-dd' : "yyyy-MM-dd'T'HH:mm";
      alle.push({
        id: t.getId(), kalender: nr, titel: t.getTitle(),
        beginn: Utilities.formatDate(ganztags ? t.getAllDayStartDate() : t.getStartTime(), ZEITZONE, form),
        ende: Utilities.formatDate(ganztags ? t.getAllDayEndDate() : t.getEndTime(), ZEITZONE, form),
        ganztags: ganztags, ort: t.getLocation() || '', text: t.getDescription() || '', farbe: t.getColor() || ''
      });
    });
  });
  const letzter = new Date(bis);
  letzter.setDate(letzter.getDate() - 1);
  return { termine: alle, bis: Utilities.formatDate(letzter, ZEITZONE, 'yyyy-MM-dd') };
}
function labor_woche_pruefen() {
  return 'Wochenblick: OK (' + labor_woche({ tage: 7 }).termine.length + ' Termine in 7 Tagen)';
}
