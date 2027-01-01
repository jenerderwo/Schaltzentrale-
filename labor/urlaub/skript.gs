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
