// Urlaub: Countdown und gemeinsame Packliste. Quelle ist ein Google-Dokument, das auch andere bearbeiten.
import { absaetzeAus, alsText, amWeg, deute, erstMorgens, fehltVielleicht, fuerNaechste, leseZeitraum, mitWartenden, offen, reisestand, schonDrauf, tageBis, VOR_DER_TUER, ziel } from './logik.js';

const FRIST = 5000, WIEDER = 30000, NEU_LADEN = 45000, NACHLAUF = 60; // Tage, die eine Reise im Dokument nach ihrem Ende als vorbei gilt
const wannKurz = (d, heute) => ['heute', 'morgen'][tageBis(heute, d)] || d.slice(8, 10) + '.' + d.slice(5, 7) + '.';
const datum = d => d.slice(8, 10) + '.' + d.slice(5, 7) + '.';

/** Gemeinsamer Zustand von Seite und Karte. Namen mit „_“ bleiben auf dem Gerät: Eine abgeglichene Warteschlange würde Erledigtes ein zweites Mal ausführen. */
function lade(w) {
  const s = w.speicher, doc = s.lies('_stand');
  const warten = s.lies('_warten', []).filter(b => b.doc === doc?.id);
  const g = deute(doc?.absaetze), listen = mitWartenden(g, warten).listen;
  const heute = w.daten().heute;
  const zeit = (doc && s.lies('zeit:' + doc.id)) || g.kopf.map(k => leseZeitraum(k, heute, NACHLAUF)).find(Boolean) || null;
  return { doc, warten, g, listen, heute, zeit, reise: reisestand(zeit, heute) };
}

let nachlauf;
/** Schickt alles, dessen Frist um ist, auch ohne offene Seite. nur: welche Änderungen. Was nicht ankommt, bleibt gemerkt. */
async function reicheNach(w, nur = () => true) {
  const s = w.speicher, faellig = s.lies('_warten', []).filter(b => b.ab <= Date.now() && nur(b));
  for (const id of new Set(faellig.map(b => b.doc))) {
    try {
      const r = await w.skript({ art: 'lesen', id, befehle: faellig.filter(b => b.doc === id) });
      if (!r?.absaetze) continue;
      s.schreib('_warten', s.lies('_warten', []).filter(b => !r.ergebnisse?.[b.uuid]));
      if (s.lies('_stand')?.id === id) s.schreib('_stand', { id: r.id, titel: r.titel, url: r.url, absaetze: r.absaetze, um: Date.now() });
    } catch { /* beim nächsten Öffnen */ }
  }
}
/** Nach dem Schließen: erst senden, wenn „Rückgängig“ nicht mehr angeboten wird. */
function spaeter(w, nur) {
  clearTimeout(nachlauf);
  const l = w.speicher.lies('_warten', []);
  if (l.length) nachlauf = setTimeout(() => reicheNach(w, nur), Math.max(0, Math.max(...l.map(b => b.ab)) - Date.now()) + 50);
}

export default {
  id: 'urlaub',
  name: 'Urlaub',
  kurz: 'Eure gemeinsame Packliste aus dem Google-Dokument, mit Abhaken und Countdown.',
  stil: 'stil.css',
  hosts: [],

  seite(flaeche, w) {
    const s = w.speicher, $ = q => flaeche.querySelector(q);
    let dokumente = s.lies('_dokumente', []), liste = s.lies('_liste', ''), ansicht = 'liste', meldung = '', hinweis = '', laedt = false, nochmal = false, erreicht = true, auswahl = null, uhr, zuletzt = 0;
    const versucht = new Set(); // schon gesendet, aber ohne Ergebnis: nicht pausenlos wiederholen
    const frisch = new Set(); // gerade abgehakt: bleibt an seiner Stelle, damit unter dem Finger nichts verrutscht

    flaeche.innerHTML = '<div id="kopf"></div><p class="meldung" id="meldung" role="status"></p><div id="inhalt"></div>';

    // ---------- Abgleich ----------
    const FEHLER = { besetzt: 'Das Dokument ist gerade beschäftigt. Ich versuche es gleich noch einmal.', unbekannt: 'Dieses Dokument finde ich nicht mehr. Bitte wähle eins aus.', titel: 'Der Titel muss „Packliste“ enthalten.' };
    async function hole(id) {
      if (laedt) { nochmal = true; return; }
      laedt = true; erreicht = false; zuletzt = Date.now();
      try {
        do {
          nochmal = false;
          if (!id) {
            const r = await w.skript({ art: 'dokumente' });
            if (!r?.dokumente) throw new Error('alt');
            dokumente = r.dokumente.filter(d => !/erkenntnis/i.test(d.titel)); /* die Sammlung fürs nächste Mal ist keine Reise */ s.schreib('_dokumente', dokumente);
            id = s.lies('gewaehlt') || dokumente[0]?.id;
            if (!id) { meldung = ''; ansicht = 'leer'; break; }
          }
          const senden = s.lies('_warten', []).filter(b => b.doc === id && b.ab <= Date.now());
          const r = await w.skript({ art: 'lesen', id, befehle: senden });
          if (r?.fehler) {
            if (r.fehler === 'unbekannt') { s.loesche('gewaehlt'); ansicht = 'dokumente'; }
            meldung = FEHLER[r.fehler] || 'Das hat nicht geklappt.'; return; // der Takt versucht es wieder
          }
          if (!r?.absaetze) throw new Error('alt');
          senden.forEach(b => versucht.add(b.uuid));
          const fertig = senden.filter(b => r.ergebnisse?.[b.uuid]), weg = fertig.filter(b => r.ergebnisse[b.uuid] === 'weg'), woanders = fertig.find(b => r.ergebnisse[b.uuid].startsWith('auf:'));
          s.schreib('_warten', s.lies('_warten', []).filter(b => !fertig.some(f => f.uuid === b.uuid)));
          s.schreib('_stand', { id: r.id, titel: r.titel, url: r.url, absaetze: r.absaetze, um: Date.now() });
          // Ein Hinweis bleibt stehen, bis David etwas antippt. Der nächste Abgleich löscht ihn nicht.
          if (weg.length) hinweis = `${weg.map(b => `„${b.text || b.roh}“`).join(', ')} ${weg.length === 1 ? 'wurde' : 'wurden'} inzwischen im Dokument geändert oder gelöscht. Bitte schau noch einmal nach.`;
          else if (woanders) hinweis = `Die Liste „${woanders.liste}“ gibt es so nicht mehr. „${woanders.text}“ steht jetzt auf „${r.ergebnisse[woanders.uuid].slice(4)}“.`;
          meldung = '';
          if (ansicht === 'leer') ansicht = 'liste';
        } while (nochmal);
        erreicht = true;
      } catch (e) {
        const da = s.lies('_stand');
        meldung = da ? 'Kein Kontakt zum Dokument. Du siehst den letzten Stand, Änderungen werden gemerkt.' : 'Die Packliste erscheint, sobald das Google-Skript auf dem neuen Stand ist und Google Docs öffnen darf. Führe dort einmal „pruefen“ aus.';
      } finally { laedt = false; if (!w.ende.aborted) { if (!['zeit', 'naechste'].includes(ansicht)) zeichne(); /* halb Ausgefülltes nicht wegwischen */ if (erreicht) planen(); } }
    }
    function planen() {
      clearTimeout(uhr);
      const warten = s.lies('_warten', []).filter(b => b.doc === s.lies('_stand')?.id);
      if (warten.length) uhr = setTimeout(() => hole(s.lies('_stand')?.id), Math.min(...warten.map(b => versucht.has(b.uuid) ? WIEDER : Math.max(50, b.ab - Date.now() + 50))));
    }
    function aendern(b, text) {
      hinweis = '';
      const uuid = crypto.randomUUID();
      s.schreib('_warten', [...s.lies('_warten', []), { ...b, uuid, doc: s.lies('_stand').id, ab: Date.now() + FRIST }]);
      w.melde(text, () => { s.schreib('_warten', s.lies('_warten', []).filter(x => x.uuid !== uuid)); if (!w.ende.aborted) zeichne(); });
      zeichne(); planen();
    }

    // ---------- Anzeige ----------
    const ding = d => `<li class="${d.da ? 'da' : ''}"><button type="button" class="ding" role="checkbox" aria-checked="${d.da}" data-nr="${d.nr}" data-roh="${w.esc(d.roh)}"${d.nr === Infinity ? ' disabled' : ''}><span class="box"></span><span>${w.esc(d.text)}</span></button></li>`;
    function zeichneListe(z) {
      if (!z.listen.some(l => l.name === liste)) liste = '';
      const eine = z.listen.find(l => l.name === liste);
      const knopf = (name, titel, n) => `<button type="button" class="reiter" data-liste="${w.esc(name)}" aria-pressed="${liste === name}">${w.esc(titel)}<b>${n || '✓'}</b></button>`;
      const alleOffen = z.listen.reduce((n, l) => n + offen(l).length, 0);
      const zeigen = eine ? [eine] : z.listen;
      const vorschlaege = z.reise.phase === 'dort' || z.reise.phase === 'vorbei' ? [] : fehltVielleicht(z.listen, s.lies('nicht', []));
      const tuer = ['morgen', 'los'].includes(z.reise.phase) ? s.lies('tuer:' + z.doc.id, []) : null;
      const getippt = $('#neu')?.value || '', fokus = flaeche.getRootNode().activeElement?.id === 'neu';
      $('#inhalt').innerHTML = `<div class="reihe" role="group" aria-label="Liste wählen">${knopf('', 'Alle', alleOffen)}${z.listen.map(l => knopf(l.name, l.name, offen(l).length)).join('')}</div>
        ${zeigen.map(l => { const bleibt = d => d.da && frisch.has(l.name + '\n' + d.roh), o = l.dinge.filter(d => !d.da || bleibt(d)), da = l.dinge.filter(d => d.da && !bleibt(d));
          const spaet = z.reise.phase === 'morgen' && !/einkauf/i.test(l.name) ? o.filter(erstMorgens) : [], jetzt = o.filter(d => !spaet.includes(d)), fertig = !offen(l).length; return `<section>${eine ? '' : `<h2>${w.esc(l.name)}</h2>`}
          <ul class="list">${jetzt.map(ding).join('')}</ul>${!l.dinge.length ? '<p class="note">Noch nichts auf dieser Liste.</p>' : fertig ? '<p class="note">Alles eingepackt.</p>' : spaet.length && jetzt.every(d => d.da) ? '<p class="note">Für heute Abend ist alles eingepackt.</p>' : ''}
          ${spaet.length ? `<p class="spaet">Meist erst morgen früh</p><ul class="list">${spaet.map(ding).join('')}</ul>` : ''}
          ${da.length ? `<details data-auf="${w.esc(l.name)}"${s.lies('_auf', []).includes(l.name) ? ' open' : ''}><summary>Schon dabei (${da.length})</summary><ul class="list">${da.map(ding).join('')}</ul></details>` : ''}</section>`; }).join('')}
        ${eine ? `<form id="neuForm" autocomplete="off"><input id="neu" enterkeyhint="done" maxlength="200" placeholder="Zu „${w.esc(eine.name)}“ hinzufügen" aria-label="Neues Ding"><button class="btn">Dazu</button></form>` : ''}
        ${tuer ? `<details class="karte ruhig" data-auf="!${z.reise.phase}"${z.reise.phase === 'los' || s.lies('_auf', []).includes('!morgen') ? ' open' : ''}><summary>Bevor du die Tür zuziehst</summary><ul class="list">${VOR_DER_TUER.map(t => `<li class="${tuer.includes(t) ? 'da' : ''}"><button type="button" class="ding" role="checkbox" aria-checked="${tuer.includes(t)}" data-tuer="${t}"><span class="box"></span><span>${t}</span></button></li>`).join('')}</ul></details>` : ''}
        ${vorschlaege.length && z.listen.length ? `<details class="karte" data-auf="?"${s.lies('_auf', []).includes('?') ? ' open' : ''}><summary>Steht noch nirgends (${vorschlaege.length})</summary><p class="note">${eine ? `Antippen setzt es auf „${w.esc(eine.name)}“.` : 'Wähle oben erst eine Liste, dann kannst du es dazusetzen.'}</p><ul class="list">${vorschlaege.map(v => `<li class="vor"><button type="button" class="ding" data-vor="${w.esc(v)}"${eine ? '' : ' disabled'}><span class="plus">+</span><span>${w.esc(v)}</span></button><button type="button" class="nein" data-nein="${w.esc(v)}" aria-label="${w.esc(v)} brauche ich nicht">✕</button></li>`).join('')}</ul></details>` : ''}`;
      if (eine) { $('#neu').value = getippt; if (fokus) $('#neu').focus({ preventScroll: true }); }
    }
    function zeichneNaechste(z) {
      auswahl ||= fuerNaechste(z.listen);
      $('#inhalt').innerHTML = `<h2>Nächste Reise</h2><p class="note">Es entsteht ein neues Google-Dokument. Was beim letzten Mal dabei war, ist angekreuzt.</p>
        <form id="neueReise" autocomplete="off"><label for="ort">Wohin?</label><input id="ort" maxlength="60" required><label for="wann">Wann? (kann leer bleiben)</label><input id="wann" placeholder="z. B. 3.8. bis 10.8.">
        ${auswahl.map((l, i) => `<h3>${w.esc(l.name)}</h3><ul class="list">${l.dinge.map((d, j) => `<li><label class="wahl"><input type="checkbox" data-w="${i},${j}"${d.mit ? ' checked' : ''}> ${w.esc(d.text)}</label></li>`).join('')}</ul>`).join('')}
        <div class="knoepfe"><button class="btn">Dokument anlegen</button><button type="button" class="btn leise" data-a="zurueck">Abbrechen</button></div></form>`;
    }
    const RAHMEN = {
      leer: () => '<p class="note">Noch keine Packliste gefunden. Sie ist ein Google-Dokument mit „Packliste“ im Titel. Darin beginnt jede Liste mit einem Namen und Doppelpunkt, zum Beispiel „Alex:“, darunter steht in jeder Zeile ein Ding.</p>',
      dokumente: () => `<h2>Welche Packliste?</h2><ul class="list">${dokumente.map(d => `<li><button type="button" class="ding" data-doc="${w.esc(d.id)}"><span>${w.esc(d.titel)}</span></button></li>`).join('') || '<li>Keine gefunden.</li>'}</ul>`,
      zeit: z => `<form id="zeitForm" autocomplete="off"><label for="zeitIn">Von wann bis wann?</label><input id="zeitIn" placeholder="z. B. 30.12. bis 5.1." value="${z.zeit ? datum(z.zeit.von) + ' bis ' + datum(z.zeit.bis) : ''}"><div class="knoepfe"><button class="btn">Merken</button><button type="button" class="btn leise" data-a="zurueck">Abbrechen</button></div></form>`
    };
    function zeichne() {
      const z = lade(w);
      $('#meldung').textContent = meldung || hinweis; $('#meldung').hidden = !(meldung || hinweis);
      if (!z.doc) {
        $('#kopf').innerHTML = '';
        $('#inhalt').innerHTML = laedt ? '<p class="note">Die Packliste wird geladen …</p>' : (RAHMEN[ansicht === 'dokumente' ? 'dokumente' : ansicht === 'leer' ? 'leer' : ''] || (() => ''))() + '<div class="knoepfe"><button type="button" class="btn" data-a="neuladen">Noch einmal versuchen</button></div>';
        return;
      }
      const alle = z.listen.flatMap(l => l.dinge), da = alle.filter(d => d.da).length;
      const wege = ['vorher', 'morgen', 'los', 'offen'].includes(z.reise.phase) ? amWeg(z.listen, w.daten().termine, z.heute) : [];
      $('#kopf').innerHTML = `<div class="karte wichtig"><div class="gross">${w.esc(ziel(z.doc.titel))}</div>
        <div>${z.reise.text ? `<b>${z.reise.text}</b> · ` : ''}<button type="button" class="link" data-a="zeit">${z.zeit ? `${datum(z.zeit.von)} bis ${datum(z.zeit.bis)}` : 'Zeitraum eintragen'}</button></div>
        <svg class="balken" viewBox="0 0 100 4" preserveAspectRatio="none" aria-hidden="true"><rect width="100" height="4" class="leer"/><rect width="${alle.length ? da / alle.length * 100 : 0}" height="4" class="voll"/></svg>
        <div class="sub">${da} von ${alle.length} eingepackt${z.warten.length ? ' · wird übertragen …' : ''}</div></div>
        ${wege.map(x => `<p class="karte ruhig">Im Kalender steht ${wannKurz(x.tag, z.heute)} „${w.esc(x.titel)}“. Nimm dort alles von der Liste „${w.esc(x.liste)}“ mit.</p>`).join('')}
        ${z.g.kaestchen ? '<p class="note">Im Dokument stehen Googles Kästchen. Ob dort ein Haken sitzt, verrät Google Skripten nicht. Streicht Erledigtes lieber durch, das sehen beide Seiten.</p>' : ''}`;
      if (ansicht === 'naechste') zeichneNaechste(z);
      else if (RAHMEN[ansicht]) $('#inhalt').innerHTML = RAHMEN[ansicht](z) + (ansicht === 'dokumente' ? '<div class="knoepfe"><button type="button" class="btn leise" data-a="zurueck">Zurück</button></div>' : '');
      else {
        zeichneListe(z);
        $('#inhalt').insertAdjacentHTML('beforeend', `<div class="knoepfe unten"><a class="btn leise" href="${w.esc(/^https:\/\/docs\.google\.com\//.test(z.doc.url) ? z.doc.url : 'https://docs.google.com/')}" target="_blank" rel="noopener">Im Dokument öffnen</a><button type="button" class="btn leise" data-a="teilen">Als Text schicken</button><button type="button" class="btn leise" data-a="dokumente">Andere Packliste</button><button type="button" class="btn leise" data-a="naechste">Nächste Reise</button></div>`);
      }
    }

    // ---------- Bedienung ----------
    const AKTION = {
      neuladen: () => { meldung = ''; hole(); zeichne(); },
      zurueck: () => { ansicht = 'liste'; auswahl = null; zeichne(); },
      zeit: () => { ansicht = 'zeit'; zeichne(); $('#zeitIn').focus(); },
      naechste: () => { ansicht = 'naechste'; zeichne(); },
      dokumente: () => { ansicht = 'dokumente'; zeichne(); },
      async teilen() {
        const z = lade(w), text = alsText(z.doc.titel, z.listen);
        try { if (navigator.share) await navigator.share({ text }); else { await navigator.clipboard.writeText(text); w.melde('Liste kopiert'); } } catch (e) { if (e.name !== 'AbortError') w.melde('Teilen hat nicht geklappt.'); }
      }
    };
    flaeche.addEventListener('click', e => {
      const b = e.target.closest('button'); if (!b) return;
      const d = b.dataset;
      if (d.a) return AKTION[d.a]();
      if (d.liste !== undefined) { liste = d.liste; frisch.clear(); s.schreib('_liste', liste); return zeichne(); }
      if (d.doc) { s.schreib('gewaehlt', d.doc); s.schreib('_stand', { ...dokumente.find(x => x.id === d.doc), absaetze: [] }); ansicht = 'liste'; meldung = ''; hole(d.doc); spaeter(w, b => b.doc !== d.doc); return zeichne(); }
      if (d.tuer) { const k = 'tuer:' + lade(w).doc.id, t = s.lies(k, []); s.schreib(k, t.includes(d.tuer) ? t.filter(x => x !== d.tuer) : [...t, d.tuer]); return zeichne(); }
      if (d.nein) { s.schreib('nicht', [...s.lies('nicht', []), d.nein]); return zeichne(); }
      if (d.vor) return dazu(d.vor);
      if (d.roh !== undefined) {
        const z = lade(w), nr = +d.nr, l = z.listen.find(x => x.dinge.some(y => y.nr === nr)), an = b.getAttribute('aria-checked') !== 'true';
        if (l && an) frisch.add(l.name + '\n' + d.roh);
        if (l) aendern({ art: 'haken', liste: l.name, roh: d.roh, nr, an, einzig: z.listen.flatMap(x => x.dinge).filter(x => x.roh === d.roh).length === 1 }, an ? `„${b.textContent.trim()}“ eingepackt` : `„${b.textContent.trim()}“ wieder offen`);
      }
    });
    function dazu(text) {
      const z = lade(w), l = z.listen.find(x => x.name === liste), wo = schonDrauf(z.listen, text);
      if (!l || !text.trim()) return false;
      if (wo) { w.melde(`Steht schon auf der Liste „${wo}“.`); return false; }
      aendern({ art: 'neu', liste: l.name, titel: l.roh, nr: l.nr, text: text.trim() }, `„${text.trim()}“ kommt auf die Liste`);
      return true;
    }
    flaeche.addEventListener('toggle', e => { const n = e.target.dataset?.auf; if (n) s.schreib('_auf', [...s.lies('_auf', []).filter(x => x !== n), ...e.target.open ? [n] : []]); }, true);
    flaeche.addEventListener('change', e => { const x = e.target.dataset?.w; if (x) { const [i, j] = x.split(','); auswahl[i].dinge[j].mit = e.target.checked; } });
    flaeche.addEventListener('submit', async e => {
      e.preventDefault();
      if (e.target.id === 'neuForm') { const t = $('#neu').value; $('#neu').value = ''; dazu(t); }
      if (e.target.id === 'zeitForm') {
        const z = lade(w), r = leseZeitraum($('#zeitIn').value, z.heute);
        if (!r) { meldung = 'Das habe ich nicht verstanden. Schreib es zum Beispiel so: 30.12. bis 5.1.'; $('#meldung').textContent = meldung; $('#meldung').hidden = false; return; }
        s.schreib('zeit:' + z.doc.id, r); ansicht = 'liste'; meldung = ''; zeichne();
      }
      if (e.target.id === 'neueReise') {
        const wann = $('#wann').value.trim(), zeit = leseZeitraum(wann, w.daten().heute), jahr = (zeit?.von || w.daten().heute).slice(0, 4), ort = $('#ort').value.trim();
        const knopf = e.target.querySelector('.btn'); knopf.disabled = true;
        try {
          const r = await w.skript({ art: 'anlegen', titel: `Packliste ${ort} ${jahr}`, absaetze: [...(wann ? [wann, ''] : []), ...absaetzeAus(auswahl)] });
          if (r.fehler && !r.id) { w.melde('Das hat nicht geklappt.'); knopf.disabled = false; return; }
          s.schreib('gewaehlt', r.id); s.schreib('_stand', { id: r.id, titel: r.titel || `Packliste ${ort} ${jahr}`, url: r.url || '', absaetze: [] }); if (zeit) s.schreib('zeit:' + r.id, zeit);
          meldung = ''; ansicht = 'liste'; auswahl = null; w.melde(r.fehler ? 'Diese Packliste gibt es schon, hier ist sie.' : 'Angelegt. Teile es jetzt im Dokument mit deiner Begleitung.'); hole();
        } catch { w.melde('Keine Verbindung zum Google-Skript. Bitte später noch einmal.'); knopf.disabled = false; }
      }
    });

    clearTimeout(nachlauf);
    zeichne(); hole(); planen();
    const takt = setInterval(() => { if (w.sichtbar()) hole(s.lies('_stand')?.id); }, NEU_LADEN);
    w.beiAenderung(() => {
      if (ansicht === 'liste') zeichne();
      if (w.sichtbar() && Date.now() - zuletzt > NEU_LADEN) hole(s.lies('_stand')?.id); // zurück im Reiter
    });
    return () => {
      clearInterval(takt); clearTimeout(uhr); spaeter(w);
    };
  },

  karte(flaeche, w) {
    const zeichne = () => {
      const z = lade(w), zeigen = z.doc && ['vorher', 'morgen', 'los', 'dort'].includes(z.reise.phase) && z.reise.tage <= 14;
      const n = z.listen.reduce((s, l) => s + offen(l).length, 0), weg = zeigen && z.reise.phase !== 'dort' ? amWeg(z.listen, w.daten().termine, z.heute)[0] : null;
      flaeche.innerHTML = !zeigen ? ''
        : `<b>${w.esc(ziel(z.doc.titel))}</b> · ${z.reise.text}<div class="sub">${z.reise.phase === 'dort' ? 'Gute Zeit!' : weg ? `${wannKurz(weg.tag, z.heute)} mitnehmen: Liste „${w.esc(weg.liste)}“` : n ? `Noch ${n} ${n === 1 ? 'Ding' : 'Dinge'} einzupacken` : 'Alles eingepackt'}</div>`;
    };
    w.beiAenderung(zeichne);
    zeichne(); spaeter(w); // Rest von einem früheren Mal, falls die App zu früh beendet wurde
  },

  // ---------- Vorschau ----------
  skriptBeispiel: beispielSkript()
};

function beispielSkript() {
  const A = (text, durch = false) => ({ text, durch, titel: false, kasten: false });
  const docs = { d1: { id: 'd1', titel: 'Packliste Seeland 2026', absaetze: [A('30.12. bis 5.1.'), A(''), A('Mia:'), A(''), A('2 Taschenlampen'), A('Kompass', true), A('Luftmatratze'), A(''), A('Alex:'), A(''), A('Drachen'), A('Fernglas'), A('Zahnbürste'), A('Frisbee', true), A('Karten zum Spielen'), A(''), A('Musterweg:'), A('Angel'), A('Schlitten'), A(''), A('Einkaufen:'), A(''), A('Brot'), A('Äpfel')] }, d2: { id: 'd2', titel: 'Packliste Bergdorf 2026', absaetze: [A('Alex:'), A('Wanderschuhe', true)] } };
  return a => {
    if (a.art === 'dokumente') return { dokumente: Object.values(docs).map((d, i) => ({ id: d.id, titel: d.titel, geaendert: -i })) };
    if (a.art === 'anlegen') { docs.neu = { id: 'neu', titel: a.titel, absaetze: a.absaetze.map(t => A(t)) }; return { id: 'neu', titel: a.titel, url: 'https://docs.google.com/' }; }
    const d = docs[a.id], ergebnisse = {};
    for (const b of a.befehle || []) {
      const kopf = d.absaetze.findIndex(x => x.text === b.titel), z = d.absaetze.find(x => x.text.trim() === b.roh);
      if (b.art === 'haken' && z) z.durch = b.an;
      if (b.art === 'neu') { let i = kopf + 1, l = kopf; for (; i < d.absaetze.length && !/:$/.test(d.absaetze[i].text); i++) if (d.absaetze[i].text) l = i; d.absaetze.splice(l + 1, 0, A(b.text)); }
      ergebnisse[b.uuid] = b.art === 'haken' && !z ? 'weg' : 'ok';
    }
    return { id: d.id, titel: d.titel, url: 'https://docs.google.com/', absaetze: d.absaetze, ergebnisse };
  };
}
