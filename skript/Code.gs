/**
 * Schaltzentrale – Vermittler zwischen App und Davids Diensten.
 * Persönliches steht in Einstellungen.gs, Geheimes in den Skripteigenschaften:
 *   TODOIST_TOKEN  Zugang zu Todoist
 *   APP_SCHLUESSEL Schlüssel, mit dem sich die App ausweist (Funktion schluesselErzeugen)
 *   RADIO_ADRESSE  Startadresse der Claude-Aufgabe „Vorrat auffüllen“ (nur für das Radio)
 *   RADIO_TOKEN    Startschlüssel genau dieser Aufgabe
 */
const TODOIST = 'https://api.todoist.com/api/v1';
const ZEITZONE = 'Europe/Berlin';

// ---------- Eingang ----------
function doPost(e) {
  try {
    const anfrage = JSON.parse(e.postData.contents);
    const soll = eigenschaft('APP_SCHLUESSEL');
    if (!soll || anfrage.schluessel !== soll) return alsJson({ fehler: 'schluessel' });
    if (anfrage.labor) return alsJson(laborAntwort(anfrage.labor, anfrage.anfrage || {}));
    return alsJson(anfrage.radio ? radioAbgleich(anfrage.befehle || [], anfrage.radio) : abgleich(anfrage.befehle || []));
  } catch (err) {
    console.error(err);
    return alsJson({ fehler: err.art || 'intern' });
  }
}

function doGet() {
  return ContentService.createTextOutput('Schaltzentrale läuft.');
}

/** Führt die Befehle der App aus und liefert den frischen Stand zurück. */
function abgleich(befehle) {
  const beginn = Date.now();
  const antwort = {
    ergebnisse: befehle.length ? befehleAusfuehren(befehle) : {},
    fassung: 2, // sagt der App, welche Befehle dieses Skript kennt
    kacheln: EINSTELLUNGEN.kacheln,
    heuteSeite: EINSTELLUNGEN.heuteSeite,
    orte: EINSTELLUNGEN.orte,
    startorte: EINSTELLUNGEN.startorte
  };
  Object.assign(antwort, speicherLesen());
  try {
    Object.assign(antwort, aufgabenLesen());
  } catch (err) {
    // Ergebnisse trotzdem melden, sonst wüsste die App nicht, was schon erledigt ist.
    console.error(err);
    antwort.fehler = err.art || 'intern';
  }
  try {
    antwort.termine = termineLesen();
  } catch (err) {
    console.error(err);
    antwort.kalenderFehler = true;
  }
  try {
    antwort.hinweise = hinweiseLesen();
  } catch (err) {
    console.error(err);
    antwort.hinweise = [{ text: 'Die Hinweise vom Morgen konnten nicht geladen werden.', mailId: '' }];
  }
  antwort.dauer = Date.now() - beginn;
  return antwort;
}

// ---------- Todoist ----------
function todoist(pfad, optionen) {
  const o = Object.assign({ muteHttpExceptions: true }, optionen);
  o.headers = { Authorization: 'Bearer ' + String(eigenschaft('TODOIST_TOKEN') || '').trim() };
  const r = UrlFetchApp.fetch(TODOIST + pfad, o);
  const code = r.getResponseCode();
  if (code === 200) return JSON.parse(r.getContentText());
  const err = new Error('Todoist ' + pfad.split('?')[0] + ': ' + code);
  err.code = code;
  err.art = code === 401 || code === 403 ? 'todoist_anmeldung' : 'todoist';
  throw err;
}

function aufgabenLesen() {
  let alle = [], weiter = '';
  do {
    const seite = todoist('/tasks?limit=200' + (weiter ? '&cursor=' + encodeURIComponent(weiter) : ''));
    alle = alle.concat(seite.results);
    weiter = seite.next_cursor;
  } while (weiter);
  const alsAufgabe = function (t) {
    return {
      id: t.id,
      inhalt: t.content,
      notiz: String(t.description || '').split('\n')[0],
      faellig: t.due ? ortszeit(t.due.date) : '',
      serie: !!(t.due && t.due.is_recurring)
    };
  };
  return {
    aufgaben: alle.filter(istSichtbar).map(alsAufgabe),
    // Offene Routine-Aufgaben gehören zu Kalenderterminen; die App hakt sie in der Zeitleiste ab.
    routinen: alle.filter(istRoutine).map(function (t) {
      return { id: t.id, inhalt: t.content, text: t.description || '', faellig: t.due ? ortszeit(t.due.date) : '' };
    })
  };
}

/** Aufgaben aus automatischen Abläufen und eigenen Listen bleiben draußen (Spezifikation A12, I2). */
function istSichtbar(t) {
  return !istRoutine(t)
    && !EINSTELLUNGEN.ausgeblendeteProjekte.includes(t.project_id);
}

function istRoutine(t) {
  return (t.labels || []).includes('Routine') || String(t.description || '').includes('[Kalender-ID:');
}

/** '2026-12-24', '2026-12-24T19:00:00' oder '…Z' (Weltzeit) → 'JJJJ-MM-TT' bzw. 'JJJJ-MM-TTThh:mm' in Ortszeit */
function ortszeit(d) {
  return /Z$/.test(d) ? Utilities.formatDate(new Date(d), ZEITZONE, "yyyy-MM-dd'T'HH:mm") : d.slice(0, 16);
}

/**
 * Führt alle Befehle aus. Todoist-Befehle gehen gebündelt raus. Dieselbe uuid führt Todoist nur einmal aus,
 * deshalb darf die App einen Befehl nach einem Abbruch gefahrlos wiederholen.
 * Auch die Kalender-Befehle ändern beim zweiten Mal nichts mehr.
 * Ergebnis je uuid: 'ok', 'abgelehnt' (nicht wiederholen) oder 'spaeter' (nochmal versuchen).
 */
function befehleAusfuehren(befehle) {
  const ergebnisse = {}, senden = [];
  befehle.forEach(function (b) {
    try {
      if (EIGENE_BEFEHLE[b.art]) {
        EIGENE_BEFEHLE[b.art](b);
        ergebnisse[b.uuid] = 'ok';
        return;
      }
      senden.push(alsTodoistBefehl(b));
    } catch (err) {
      if (err.art === 'todoist_anmeldung') throw err;
      console.error(err);
      ergebnisse[b.uuid] = err.abgelehnt || err.code === 404 || err.code === 400 ? 'abgelehnt' : 'spaeter';
    }
  });
  if (!senden.length) return ergebnisse;
  const status = todoist('/sync', { method: 'post', payload: { commands: JSON.stringify(senden) } }).sync_status || {};
  senden.forEach(function (s) {
    const st = status[s.uuid];
    if (st === 'ok') { ergebnisse[s.uuid] = 'ok'; return; }
    console.error(s.type + ': ' + JSON.stringify(st));
    ergebnisse[s.uuid] = !st || st.http_code === 429 || st.http_code >= 500 ? 'spaeter' : 'abgelehnt';
  });
  return ergebnisse;
}

function alsTodoistBefehl(b) {
  if (b.art === 'neu') {
    const args = { content: b.inhalt };
    if (b.notiz) args.description = b.notiz;
    if (b.dueString) args.due = { string: b.dueString, lang: 'en' };
    // Labor „Listen“: Wunschliste oder Verkaufen statt Eingang
    const listen = (EINSTELLUNGEN.labor || {}).listen;
    if (b.liste && listen && listen[b.liste]) {
      args.project_id = listen.projekt;
      args.section_id = listen[b.liste];
    }
    return { type: 'item_add', uuid: b.uuid, temp_id: b.uuid, args: args };
  }
  if (b.art === 'erledigt') return { type: 'item_close', uuid: b.uuid, args: { id: b.id } };
  if (b.art === 'oeffnen') return { type: 'item_uncomplete', uuid: b.uuid, args: { id: b.id } };
  if (b.art === 'verschieben') {
    const due = { date: b.faellig.length > 10 ? b.faellig + ':00' : b.faellig };
    const alt = todoist('/tasks/' + encodeURIComponent(b.id)).due;
    // Bei Serien nur diesen Termin verschieben, die Wiederholung bleibt.
    if (alt && alt.is_recurring) { due.string = alt.string; due.lang = alt.lang; due.is_recurring = true; }
    return { type: 'item_update', uuid: b.uuid, args: { id: b.id, due: due } };
  }
  throw abgelehnt('Unbekannter Befehl: ' + b.art);
}

// ---------- Kalender ----------
const EIGENE_BEFEHLE = {
  faelltaus: function (b) {
    const t = terminFinden(b.termin);
    if (!/^fällt aus:/i.test(t.getTitle())) t.setTitle('Fällt aus: ' + t.getTitle());
  },
  weg: function (b) {
    const t = terminFinden(b.termin);
    t.setDescription(setzeZeile(t.getDescription() || '', b.zeile, b.angabe));
  },
  // Nur die Änderung einmischen: Ein anderes Gerät kann inzwischen etwas eingetragen haben.
  tag: function (b) { tagMischen(b.datum, function (alt) { return Object.assign(alt, b.angabe); }); },
  routine: function (b) {
    tagMischen(b.datum, function (alt) {
      alt.erledigt = (alt.erledigt || []).filter(function (k) { return k !== b.key; });
      if (b.erledigt) alt.erledigt.push(b.key);
      alt.aufgaben = Object.assign({}, alt.aufgaben);
      alt.aufgaben[b.key] = b.erledigt ? b.aufgabe : '';
      return alt;
    });
  },
  standard: function (b) {
    const w = b.weg;
    merken('STD:' + [w.von, w.nach, w.beginn, w.nachEnde].join('|'), w);
  },
  hinweisweg: function (b) { merken('HINWEIS:' + b.key.slice(0, 300), b.um); }
};

/** Genau diese eine Instanz, auch bei Serien. */
function terminFinden(t) {
  const beginn = Utilities.parseDate(t.beginn, ZEITZONE, "yyyy-MM-dd'T'HH:mm");
  const treffer = CalendarApp.getCalendarById(EINSTELLUNGEN.kalender[t.kalender])
    .getEvents(beginn, new Date(beginn.getTime() + 60000))
    .filter(function (e) { return e.getId() === t.id && e.getStartTime().getTime() === beginn.getTime(); })[0];
  if (!treffer) throw abgelehnt('Termin nicht gefunden');
  return treffer;
}

/** Ersetzt oder ergänzt die Zeile „[art] …“, alles andere bleibt. Dieselbe Regel steht in logik/wege.js. */
function setzeZeile(text, art, angabe) {
  if (art !== 'Weg' && art !== 'Danach') throw abgelehnt('Unbekannte Zeile');
  const html = /<br\s*\/?>/i.test(text);
  const teile = text ? text.split(html ? /<br\s*\/?>/i : '\n') : [];
  const zeile = '[' + art + '] ' + String(angabe).replace(/[\r\n]+/g, ' ');
  const i = teile.findIndex(function (z) { return z.trim().startsWith('[' + art + ']'); });
  if (i >= 0) teile[i] = zeile; else teile.push(zeile);
  return teile.join(html ? '<br>' : '\n');
}

/** Termine von heute und morgen aus allen Kalendern in den Einstellungen. Gedeutet werden sie in der App (logik/tag.js). */
function termineLesen() {
  const heute = new Date();
  heute.setHours(0, 0, 0, 0);
  const ende = new Date(heute);
  ende.setDate(ende.getDate() + 2);
  const alle = [];
  EINSTELLUNGEN.kalender.forEach(function (id, nr) {
    const kalender = CalendarApp.getCalendarById(id);
    if (!kalender) throw new Error('Kalender nicht gefunden: ' + id);
    kalender.getEvents(heute, ende).forEach(function (t) {
      const ganztags = t.isAllDayEvent();
      const form = ganztags ? 'yyyy-MM-dd' : "yyyy-MM-dd'T'HH:mm";
      alle.push({
        id: t.getId(),
        kalender: nr,
        titel: t.getTitle(),
        beginn: Utilities.formatDate(ganztags ? t.getAllDayStartDate() : t.getStartTime(), ZEITZONE, form),
        ende: Utilities.formatDate(ganztags ? t.getAllDayEndDate() : t.getEndTime(), ZEITZONE, form),
        ganztags: ganztags,
        ort: t.getLocation() || '',
        text: t.getDescription() || '',
        farbe: t.getColor() || ''
      });
    });
  });
  return alle;
}

// ---------- Hinweise (schreibt der Morning Brief jeden Morgen als kleine Datei) ----------
function hinweiseLesen() {
  const name = 'Hinweise ' + Utilities.formatDate(new Date(), ZEITZONE, 'yyyy-MM-dd') + '.json';
  const cache = CacheService.getScriptCache();
  let text = cache.get(name);
  if (!text) {
    const dateien = DriveApp.getFolderById(EINSTELLUNGEN.hinweisOrdner).getFilesByName(name);
    let neueste = null;
    while (dateien.hasNext()) {
      const d = dateien.next();
      if (!neueste || d.getLastUpdated() > neueste.getLastUpdated()) neueste = d;
    }
    if (!neueste) return [];
    text = neueste.getBlob().getDataAsString('UTF-8');
    cache.put(name, text, 600);
  }
  return JSON.parse(text).hinweise.map(function (h) {
    return typeof h === 'string' ? { text: h, mailId: '' } : { text: String(h.text || ''), mailId: String(h.mailId || '') };
  });
}

// ---------- Eigener Speicher (Skripteigenschaften) ----------
// TAG:<Datum> Tagesangaben · STD:<Strecke> gemerkte Standardwege · HINWEIS:<Schlüssel> weggeklickt am
function merken(name, wert) {
  PropertiesService.getScriptProperties().setProperty(name, JSON.stringify(wert));
}

function tagMischen(datum, aendern) {
  const sperre = LockService.getScriptLock();
  sperre.waitLock(10000);
  try {
    merken('TAG:' + datum, aendern(JSON.parse(eigenschaft('TAG:' + datum) || '{}')));
  } finally {
    sperre.releaseLock();
  }
}

function speicherLesen() {
  const alles = PropertiesService.getScriptProperties().getProperties();
  const s = { tage: {}, hinweiseWeg: {} }, standards = {};
  // Startbestand aus den Einstellungen; später Gemerktes geht vor.
  (EINSTELLUNGEN.standardwege || []).forEach(function (w) { standards[[w.von, w.nach, w.beginn, w.nachEnde].join('|')] = w; });
  const grenze = Utilities.formatDate(new Date(Date.now() - 30 * 864e5), ZEITZONE, 'yyyy-MM-dd');
  Object.keys(alles).forEach(function (k) {
    const m = /^(TAG|STD|HINWEIS):([\s\S]*)$/.exec(k);
    if (!m) return;
    const wert = JSON.parse(alles[k]);
    if (m[1] === 'STD') { standards[m[2]] = wert; return; }
    if ((m[1] === 'TAG' ? m[2] : wert) < grenze) { PropertiesService.getScriptProperties().deleteProperty(k); return; }
    (m[1] === 'TAG' ? s.tage : s.hinweiseWeg)[m[2]] = wert;
  });
  s.standards = Object.keys(standards).map(function (k) { return standards[k]; });
  return s;
}

// ---------- Radio (Hörkatalog) ----------
/**
 * art 'lesen': Befehle ausführen und den Hörkatalog mitliefern; 'schreiben': nur Befehle (schneller).
 * Gerechnet und ausgewählt wird in der App (logik/radio.js).
 */
function radioAbgleich(befehle, art) {
  const antwort = { ergebnisse: {} };
  const buch = SpreadsheetApp.openById(EINSTELLUNGEN.hoerkatalog);
  if (befehle.length) {
    // Zwei Geräte dürfen nicht gleichzeitig dieselbe Zeile anlegen.
    const sperre = LockService.getScriptLock();
    sperre.waitLock(20000);
    try {
      befehle.forEach(function (b) {
        try {
          if (!RADIO_BEFEHLE[b.art]) throw abgelehnt('Unbekannter Befehl: ' + b.art);
          RADIO_BEFEHLE[b.art](buch, b);
          antwort.ergebnisse[b.uuid] = 'ok';
        } catch (err) {
          console.error(err);
          antwort.ergebnisse[b.uuid] = err.abgelehnt ? 'abgelehnt' : 'spaeter';
        }
      });
      SpreadsheetApp.flush();
    } finally {
      sperre.releaseLock();
    }
  }
  if (art !== 'lesen') return antwort;
  antwort.songs = tabelleLesen(buch, 'Songs');
  // Die Texte der Gedanken braucht die App nicht.
  antwort.notizen = tabelleLesen(buch, 'Notizen', /^Notiz/);
  antwort.gewichte = tabelleLesen(buch, 'Gewichte');
  antwort.vorrat = tabelleLesen(buch, 'Vorrat');
  antwort.vorratLauf = tabelleLesen(buch, 'Vorrat-Lauf');
  antwort.auffuellen = { geht: !!(eigenschaft('RADIO_ADRESSE') && eigenschaft('RADIO_TOKEN')) };
  return antwort;
}

/** Alle Zeilen als Text oder Zahl, Datum als JJJJ-MM-TT (mit Uhrzeit, wenn eine dabeisteht). Fehlt der Reiter: leere Liste. */
function tabelleLesen(buch, name, ohneSpalte) {
  const blatt = buch.getSheetByName(name);
  if (!blatt) return [];
  const zone = buch.getSpreadsheetTimeZone(), werte = blatt.getDataRange().getValues();
  const spalten = werte[0].map(function (k, i) { return i; }).filter(function (i) { return werte[0][i] !== '' && !(ohneSpalte && ohneSpalte.test(werte[0][i])); });
  return werte.filter(function (z, i) { return i === 0 || z.some(function (w) { return w !== ''; }); }).map(function (z) {
    return spalten.map(function (i) {
      if (!(z[i] instanceof Date)) return z[i];
      return Utilities.formatDate(z[i], zone, 'yyyy-MM-dd HH:mm').replace(' 00:00', '');
    });
  });
}

const RADIO_BEFEHLE = {
  /** Genau eine Zeile je Radio-Song. Kommt er noch einmal, ändert sich nur die Reaktion. */
  gespielt: function (buch, b) {
    const blatt = buch.getSheetByName('Songs'), kopf = kopfzeile(blatt), uri = b.zeile['Spotify-Kennung'];
    if (!/^spotify:track:\w+$/.test(uri || '')) throw abgelehnt('Keine Spotify-Kennung');
    const nr = zeileFinden(blatt, kopf.indexOf('Spotify-Kennung'), uri, function (z) { return z[kopf.indexOf('Playlist')] === 'Radio'; });
    if (!nr) {
      zeileAnhaengen(blatt, kopf, b.zeile);
    } else {
      const feld = blatt.getRange(nr, kopf.indexOf('Reaktion') + 1);
      // „gehört“ und „übersprungen“ überschreiben ein Like oder Dislike nur, wenn David es zurücknimmt.
      if (b.zurueck || !['gehört', 'übersprungen'].includes(b.zeile.Reaktion)) feld.setValue(b.zeile.Reaktion);
    }
    const vorrat = buch.getSheetByName('Vorrat');
    if (!vorrat) return;
    const vk = kopfzeile(vorrat), vnr = zeileFinden(vorrat, vk.findIndex(function (k) { return /^Spotify/.test(k); }), uri);
    if (vnr) vorrat.getRange(vnr, vk.indexOf('Status') + 1).setValue(b.zeile.Reaktion === 'übersprungen' ? 'übersprungen' : 'gespielt');
  },
  /** Gedanken wörtlich, dazu Like und Dislike zu Songs von außerhalb des Radios. Dieselbe Zeile nur einmal. */
  gedanke: function (buch, b) {
    const blatt = buch.getSheetByName('Notizen'), kopf = kopfzeile(blatt), spalte = function (muster) { return kopf.findIndex(function (k) { return muster.test(k); }); };
    const text = spalte(/^Notiz/), kennung = spalte(/^Spotify/);
    const zeile = Object.assign({}, b.zeile);
    zeile[kopf[text]] = b.text;
    if (!zeileFinden(blatt, text, b.text, function (z) { return z[kennung] === zeile[kopf[kennung]]; })) zeileAnhaengen(blatt, kopf, zeile);
  },
  /** Startet die Claude-Aufgabe, die neue Songs sucht. Höchstens ein Start in 25 Minuten. */
  auffuellen: function () {
    const letzter = Number(eigenschaft('RADIO_START') || 0);
    if (Date.now() - letzter < 25 * 60000) throw abgelehnt('Läuft schon');
    const adresse = String(eigenschaft('RADIO_ADRESSE') || '').trim();
    if (!/^https:\/\/api\.anthropic\.com\/v1\/claude_code\/routines\/\w+\/fire$/.test(adresse)) throw abgelehnt('Startadresse fehlt oder ist falsch');
    const r = UrlFetchApp.fetch(adresse, {
      method: 'post', contentType: 'application/json', payload: '{}', muteHttpExceptions: true,
      headers: { Authorization: 'Bearer ' + String(eigenschaft('RADIO_TOKEN') || '').trim(), 'anthropic-version': '2023-06-01', 'anthropic-beta': 'experimental-cc-routine-2026-04-01' }
    });
    if (r.getResponseCode() !== 200) throw abgelehnt('Start der Aufgabe: ' + r.getResponseCode() + ' ' + r.getContentText().slice(0, 300));
    PropertiesService.getScriptProperties().setProperty('RADIO_START', String(Date.now()));
  }
};

function kopfzeile(blatt) {
  return blatt.getRange(1, 1, 1, blatt.getLastColumn()).getValues()[0].map(function (k) { return String(k).trim(); });
}

/** Zeilennummer der letzten passenden Zeile, sonst 0 */
function zeileFinden(blatt, spalte, wert, passt) {
  const alle = blatt.getDataRange().getValues();
  for (let i = alle.length - 1; i > 0; i--) if (alle[i][spalte] === wert && (!passt || passt(alle[i]))) return i + 1;
  return 0;
}

/** Texte bleiben Text: „1979“ wird keine Zahl, „7/4“ kein Datum, „=…“ keine Formel. */
function zeileAnhaengen(blatt, kopf, zeile) {
  const nr = blatt.getLastRow() + 1;
  if (nr > blatt.getMaxRows()) blatt.insertRowsAfter(blatt.getMaxRows(), 50);
  const ziel = blatt.getRange(nr, 1, 1, kopf.length);
  const datum = function (k) { return k === 'Datum' || k === 'Reaktion geprüft am'; }, zahl = function (k) { return k === 'Nr.' || k === 'Score'; };
  ziel.setNumberFormats([kopf.map(function (k) { return datum(k) ? 'yyyy-mm-dd' : zahl(k) ? 'General' : '@'; })]);
  ziel.setValues([kopf.map(function (k) { return zeile[k] === undefined || zeile[k] === null ? '' : zeile[k]; })]);
}

// ---------- Labor ----------
/** Jedes Experiment darf eine eigene Funktion labor_<id> haben (Datei „Labor“). Fehler bleiben beim Experiment. */
function laborAntwort(id, anfrage) {
  if (id === '_abgleich') return { labor: laborSpeicherAbgleich(anfrage) };
  const f = /^[a-z0-9-]+$/.test(id) ? globalThis['labor_' + id.replace(/-/g, '_')] : null;
  if (typeof f !== 'function') return { fehler: 'labor', text: 'Das Google-Skript kennt dieses Experiment noch nicht.' };
  try {
    return { labor: f(anfrage) || {} };
  } catch (err) {
    console.error(err);
    return { fehler: 'labor', text: String(err.message || err).slice(0, 300) };
  }
}

/**
 * Speicher der Experimente für alle Geräte. Der jüngere Stand eines Eintrags gewinnt.
 * neu: { Eintrag: { t: Zeit, w: Text oder null (gelöscht) } }, zeiten: { Eintrag: Zeit } wie auf dem Gerät.
 * Antwort: { neuer: Einträge, die das Gerät noch nicht kennt, zuViel: [Einträge, die nicht mehr hineinpassen] }
 * Eine Skripteigenschaft fasst nur 9 kB, deshalb liegen längere Texte in Stücken: LABOR:<Eintrag> und LABOR:<Eintrag>#1, #2 …
 */
function laborSpeicherAbgleich(anfrage) {
  // Google erlaubt 9 kB je Wert (ein Zeichen kann 3 Bytes brauchen) und 500 kB insgesamt, auch für Wege und Tagesangaben.
  const STUECK = 2800, HOECHSTENS = 400000;
  const ablage = PropertiesService.getScriptProperties(), sperre = LockService.getScriptLock(), zuViel = [];
  sperre.waitLock(20000);
  try {
    let alles = ablage.getProperties();
    const kopf = function (e) { return alles['LABOR:' + e] ? JSON.parse(alles['LABOR:' + e]) : null; };
    let belegt = Object.keys(alles).reduce(function (n, k) { return n + (k.startsWith('LABOR:') ? k.length + bytes(alles[k]) : 0); }, 0);
    Object.keys(anfrage.neu || {}).forEach(function (e) {
      const n = anfrage.neu[e], alt = kopf(e);
      if (!/^[a-z0-9-]+:[\s\S]{1,200}$/.test(e) || (alt && alt.t >= n.t)) return;
      const text = n.w === null ? '' : String(n.w);
      let vorher = 0;
      for (let i = 1; alt && i <= alt.n; i++) vorher += bytes(alles['LABOR:' + e + '#' + i] || '');
      const mehr = bytes(text) - vorher;
      if (mehr > 0 && belegt + mehr > HOECHSTENS) { zuViel.push(e); return; }
      belegt += mehr;
      const stuecke = {}, zahl = Math.ceil(text.length / STUECK);
      for (let i = 0; i < zahl; i++) stuecke['LABOR:' + e + '#' + (i + 1)] = text.slice(i * STUECK, (i + 1) * STUECK);
      stuecke['LABOR:' + e] = JSON.stringify({ t: n.t, n: zahl, weg: n.w === null });
      ablage.setProperties(stuecke);
      for (let i = zahl + 1; alt && i <= alt.n; i++) ablage.deleteProperty('LABOR:' + e + '#' + i);
    });
    alles = ablage.getProperties();
    const neuer = {}, zeiten = anfrage.zeiten || {};
    Object.keys(alles).forEach(function (k) {
      if (!k.startsWith('LABOR:') || /#\d+$/.test(k)) return;
      const e = k.slice(6), m = kopf(e);
      if (zeiten[e] >= m.t) return;
      let text = '';
      for (let i = 1; i <= m.n; i++) text += alles[k + '#' + i];
      neuer[e] = { t: m.t, w: m.weg ? null : text };
    });
    return { neuer: neuer, zuViel: zuViel };
  } finally {
    sperre.releaseLock();
  }
}

// ---------- Hilfen ----------
/** Platzbedarf in UTF-8 */
function bytes(text) {
  let n = 0;
  for (let i = 0; i < text.length; i++) { const c = text.charCodeAt(i); n += c < 128 ? 1 : c < 2048 ? 2 : 3; }
  return n;
}
function abgelehnt(text) {
  return Object.assign(new Error(text), { abgelehnt: true });
}

function eigenschaft(name) {
  return PropertiesService.getScriptProperties().getProperty(name);
}

function alsJson(o) {
  return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
}

// ---------- Von Hand im Editor ausführen ----------
/** Erzeugt einen neuen App-Schlüssel. Alle bisher verbundenen Geräte müssen danach neu verbunden werden. */
function schluesselErzeugen() {
  const neu = (Utilities.getUuid() + Utilities.getUuid()).replace(/-/g, '');
  PropertiesService.getScriptProperties().setProperty('APP_SCHLUESSEL', neu);
  console.log('App-Schlüssel: ' + neu);
}

/** Liest nur, ändert nichts. Fragt beim ersten Mal nach den nötigen Freigaben. */
function pruefen() {
  console.log('Kalender: OK (' + termineLesen().length + ' Termine heute und morgen)');
  console.log('Todoist: OK (' + aufgabenLesen().aufgaben.length + ' Aufgaben sichtbar)');
  console.log('Hinweise: OK (' + hinweiseLesen().length + ' für heute)');
  if (EINSTELLUNGEN.hoerkatalog) radioPruefen();
  // Jedes Experiment prüft sich selbst. Fehlt einem etwas, stört das die anderen nicht.
  Object.getOwnPropertyNames(globalThis).filter(function (n) { return /^labor_[a-z0-9_]+_pruefen$/.test(n); }).sort().forEach(function (n) {
    try {
      console.log(globalThis[n]());
    } catch (err) {
      console.log(n.slice(6, -8) + ': geht noch nicht (' + err.message + ')');
    }
  });
}
function radioPruefen() {
  const r = radioAbgleich([], 'lesen');
  console.log('Radio: OK (' + (r.songs.length - 1) + ' Songs im Hörkatalog, Reiter „Vorrat“ ' + (r.vorrat.length ? 'mit ' + (r.vorrat.length - 1) + ' Songs' : 'fehlt noch') + ', Vorrat auffüllen ' + (r.auffuellen.geht ? 'eingerichtet' : 'noch nicht eingerichtet') + ')');
}
