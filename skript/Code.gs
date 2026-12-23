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
  tag: function (b) { merken('TAG:' + b.datum, b.angabe); },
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

// ---------- Hilfen ----------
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
}
