/**
 * Urlaub: gemeinsame Packliste. Das Google-Dokument ist die einzige Quelle.
 * Einstellungen (nur im privaten Skript): EINSTELLUNGEN.labor.urlaub = { suche: 'Packliste', dokumente: ['KENNUNG'] }
 * Geöffnet werden nur Dokumente, deren Titel den Suchtext enthält oder die dort stehen.
 */
function labor_urlaub(anfrage) {
  if (anfrage.art === 'dokumente') return { dokumente: labor_urlaub_dokumente_() };
  if (anfrage.art === 'anlegen') return labor_urlaub_anlegen_(anfrage);
  const sperre = LockService.getScriptLock();
  if (!sperre.tryLock(15000)) return { fehler: 'besetzt' };
  try {
    if (labor_urlaub_dokumente_().every(function (d) { return d.id !== anfrage.id; })) return { fehler: 'unbekannt' };
    const ergebnisse = {};
    let doc = DocumentApp.openById(anfrage.id);
    if ((anfrage.befehle || []).length) {
      anfrage.befehle.forEach(function (b) { ergebnisse[b.uuid] = labor_urlaub_befehl_(doc.getBody(), b); });
      doc.saveAndClose();
      doc = DocumentApp.openById(anfrage.id); // frisch, samt dem, was andere inzwischen geschrieben haben
    }
    return { id: anfrage.id, titel: doc.getName(), url: doc.getUrl(), absaetze: labor_urlaub_absaetze_(doc.getBody()), ergebnisse: ergebnisse };
  } finally {
    sperre.releaseLock();
  }
}

function labor_urlaub_einstellung_() {
  const e = (EINSTELLUNGEN.labor || {}).urlaub || {};
  return { suche: e.suche || 'Packliste', dokumente: e.dokumente || [] };
}

/** Zuletzt bearbeitete zuerst */
function labor_urlaub_dokumente_() {
  const e = labor_urlaub_einstellung_(), gesehen = {};
  const merke = function (d) { if (!d.isTrashed()) gesehen[d.getId()] = { id: d.getId(), titel: d.getName(), geaendert: d.getLastUpdated().getTime() }; };
  const treffer = DriveApp.searchFiles('title contains "' + e.suche.replace(/["\\]/g, '') + '" and mimeType = "application/vnd.google-apps.document" and trashed = false');
  for (let i = 0; i < 30 && treffer.hasNext(); i++) merke(treffer.next());
  e.dokumente.forEach(function (id) { try { merke(DriveApp.getFileById(id)); } catch (err) { console.error(err); } });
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

/** Nummer des Absatzes mit genau diesem Text, am nächsten an der alten Stelle; -1, wenn es ihn nicht mehr gibt */
function labor_urlaub_finde_(body, text, nr) {
  let beste = -1;
  for (let i = 0; i < body.getNumChildren(); i++) {
    const a = labor_urlaub_text_(body.getChild(i));
    if (a && labor_urlaub_kurz_(a.getText()) === text && (beste < 0 || Math.abs(i - nr) < Math.abs(beste - nr))) beste = i;
  }
  return beste;
}

/** 'ok' | 'weg' (Zeile wurde inzwischen geändert oder gelöscht). Zweimal ausgeführt ändert sich nichts weiter. */
function labor_urlaub_befehl_(body, b) {
  if (b.art === 'haken') {
    const i = labor_urlaub_finde_(body, b.roh, b.nr);
    if (i < 0) return 'weg';
    const absatz = labor_urlaub_text_(body.getChild(i)), t = absatz.editAsText();
    const zeichen = /^\s*(?:[✓✔☑✅]|\[x\]|x(?=\s))\s*/i.exec(t.getText());
    if (!b.an && zeichen && zeichen[0].length < t.getText().length) t.deleteText(0, zeichen[0].length - 1);
    t.setStrikethrough(!!b.an);
    return 'ok';
  }
  if (b.art === 'neu') {
    const text = labor_urlaub_kurz_(b.text).slice(0, 200);
    const kopf = labor_urlaub_finde_(body, b.titel, b.nr);
    if (!text || kopf < 0) return 'weg';
    // Liste reicht bis zur nächsten Überschrift. Eingefügt wird nach ihrem letzten Ding.
    let letzte = kopf;
    for (let i = kopf + 1; i < body.getNumChildren(); i++) {
      const a = labor_urlaub_text_(body.getChild(i)), s = a && labor_urlaub_kurz_(a.getText());
      if (!s) continue;
      if (a.getHeading() !== DocumentApp.ParagraphHeading.NORMAL || /^[^:]{1,40}:$/.test(s)) break;
      if (s.toLowerCase() === text.toLowerCase()) return 'ok'; // steht schon da
      letzte = i;
    }
    const vorbild = labor_urlaub_text_(body.getChild(letzte));
    let neu;
    if (letzte > kopf && vorbild.getType() === DocumentApp.ElementType.LIST_ITEM) {
      neu = body.insertListItem(letzte + 1, vorbild.copy());
      neu.setText(text);
    } else neu = body.insertParagraph(letzte + 1, text);
    neu.editAsText().setStrikethrough(false).setUnderline(false).setBold(false);
    return 'ok';
  }
  return 'weg';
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
  return { id: doc.getId(), titel: titel, url: doc.getUrl() };
}

/** Liest nur. Wird aus „pruefen“ aufgerufen. */
function labor_urlaub_pruefen() {
  const d = labor_urlaub_dokumente_();
  if (!d.length) return 'Urlaub: kein Dokument mit „' + labor_urlaub_einstellung_().suche + '“ im Titel gefunden';
  const n = labor_urlaub_absaetze_(DocumentApp.openById(d[0].id).getBody()).filter(function (a) { return a.text; }).length;
  return 'Urlaub: OK (' + d.length + ' Packlisten, neueste mit ' + n + ' Zeilen)';
}
