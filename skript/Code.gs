/**
 * Schaltzentrale – Vermittler zwischen App und Davids Diensten.
 * Persönliches steht in Einstellungen.gs, Geheimes in den Skripteigenschaften:
 *   TODOIST_TOKEN  Zugang zu Todoist
 *   APP_SCHLUESSEL Schlüssel, mit dem sich die App ausweist (Funktion schluesselErzeugen)
 */
const TODOIST = 'https://api.todoist.com/api/v1';
const ZEITZONE = 'Europe/Berlin';

// ---------- Eingang ----------
function doPost(e) {
  try {
    const anfrage = JSON.parse(e.postData.contents);
    const soll = eigenschaft('APP_SCHLUESSEL');
    if (!soll || anfrage.schluessel !== soll) return alsJson({ fehler: 'schluessel' });
    return alsJson(abgleich(anfrage.befehle || []));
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
    kacheln: EINSTELLUNGEN.kacheln,
    heuteSeite: EINSTELLUNGEN.heuteSeite
  };
  try {
    antwort.aufgaben = aufgabenLesen();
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
  return alle.filter(istSichtbar).map(function (t) {
    return {
      id: t.id,
      inhalt: t.content,
      notiz: String(t.description || '').split('\n')[0],
      faellig: t.due ? ortszeit(t.due.date) : '',
      serie: !!(t.due && t.due.is_recurring)
    };
  });
}

/** Aufgaben aus automatischen Abläufen und eigenen Listen bleiben draußen (Spezifikation A12, I2). */
function istSichtbar(t) {
  return !(t.labels || []).includes('Routine')
    && !String(t.description || '').includes('[Kalender-ID:')
    && !EINSTELLUNGEN.ausgeblendeteProjekte.includes(t.project_id);
}

/** '2026-12-24', '2026-12-24T19:00:00' oder '…Z' (Weltzeit) → 'JJJJ-MM-TT' bzw. 'JJJJ-MM-TTThh:mm' in Ortszeit */
function ortszeit(d) {
  return /Z$/.test(d) ? Utilities.formatDate(new Date(d), ZEITZONE, "yyyy-MM-dd'T'HH:mm") : d.slice(0, 16);
}

/**
 * Schickt alle Befehle gebündelt an Todoist. Dieselbe uuid führt Todoist nur einmal aus,
 * deshalb darf die App einen Befehl nach einem Abbruch gefahrlos wiederholen.
 * Ergebnis je uuid: 'ok', 'abgelehnt' (nicht wiederholen) oder 'spaeter' (nochmal versuchen).
 */
function befehleAusfuehren(befehle) {
  const ergebnisse = {}, senden = [];
  befehle.forEach(function (b) {
    try {
      senden.push(alsTodoistBefehl(b));
    } catch (err) {
      if (err.art === 'todoist_anmeldung') throw err;
      console.error(err);
      ergebnisse[b.uuid] = err.code === 404 || err.code === 400 || !err.code ? 'abgelehnt' : 'spaeter';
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
    return { type: 'item_add', uuid: b.uuid, temp_id: b.uuid, args: args };
  }
  if (b.art === 'erledigt') return { type: 'item_close', uuid: b.uuid, args: { id: b.id } };
  if (b.art === 'verschieben') {
    const due = { date: b.faellig.length > 10 ? b.faellig + ':00' : b.faellig };
    const alt = todoist('/tasks/' + encodeURIComponent(b.id)).due;
    // Bei Serien nur diesen Termin verschieben, die Wiederholung bleibt.
    if (alt && alt.is_recurring) { due.string = alt.string; due.lang = alt.lang; due.is_recurring = true; }
    return { type: 'item_update', uuid: b.uuid, args: { id: b.id, due: due } };
  }
  throw new Error('Unbekannter Befehl: ' + b.art);
}

// ---------- Kalender (nur lesen) ----------
/** Termine von heute und morgen aus allen Kalendern in den Einstellungen. Gedeutet werden sie in der App (logik/tag.js). */
function termineLesen() {
  const heute = new Date();
  heute.setHours(0, 0, 0, 0);
  const ende = new Date(heute);
  ende.setDate(ende.getDate() + 2);
  const alle = [];
  EINSTELLUNGEN.kalender.forEach(function (id) {
    const kalender = CalendarApp.getCalendarById(id);
    if (!kalender) throw new Error('Kalender nicht gefunden: ' + id);
    kalender.getEvents(heute, ende).forEach(function (t) {
      const ganztags = t.isAllDayEvent();
      const form = ganztags ? 'yyyy-MM-dd' : "yyyy-MM-dd'T'HH:mm";
      alle.push({
        id: t.getId(),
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

// ---------- Hilfen ----------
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

/** Liest nur, ändert nichts. */
function pruefen() {
  console.log('Kalender: OK (' + termineLesen().length + ' Termine heute und morgen)');
  console.log('Todoist: OK (' + aufgabenLesen().length + ' Aufgaben sichtbar)');
}
