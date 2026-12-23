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
