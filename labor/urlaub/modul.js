// Urlaub: Countdown und gemeinsame Packliste. Quelle ist ein Google-Dokument, das auch andere bearbeiten.
import { absaetzeAus, alsText, amWeg, deute, erstMorgens, fehltVielleicht, fuerNaechste, mitWartenden, offen, reisestand, schonDrauf, tageBis, VOR_DER_TUER, ziel } from './logik.js';
import { alsZeile, ersteAnsicht, istPlanung, PLANUNG, planVorlage, punkte } from './planen.js';
import { alsUnterlage, artName, ausDatei, istUnterlagen, offeneUnterlagen, suchworte, UNTERLAGEN } from './unterlagen.js';
import { ausVorlagen, beschreibung, deuteVorlagen, ergaenzeListen, leseReisezeit, listenName, naechte, ordneReisen, passendeLaenge, relevant, standardListen, standardReise, zeitAusKopf } from './reisen.js';
import { deute as deuteErkenntnisse, istErkenntnisDokument } from '../erkenntnisse/logik.js';

const FRIST = 5000, WIEDER = 30000, NEU_LADEN = 45000, NEUE = '+';
const wannKurz = (d, heute) => ['heute', 'morgen'][tageBis(heute, d)] || d.slice(8, 10) + '.' + d.slice(5, 7) + '.';
const spanne = z => z.von === z.bis ? datum(z.von) : `${datum(z.von)} bis ${datum(z.bis)}`;
const datum = d => d.slice(8, 10) + '.' + d.slice(5, 7) + '.';

/** Gemeinsamer Zustand von Seite und Karte. Namen mit „_“ bleiben auf dem Gerät: Eine abgeglichene Warteschlange würde Erledigtes ein zweites Mal ausführen. */
function lade(w) {
  const s = w.speicher, doc = s.lies('_stand');
  const warten = s.lies('_warten', []).filter(b => b.doc === doc?.id);
  const g = deute(doc?.absaetze), ohne = (doc && s.lies('ohne:' + doc.id)) || [], mitNamen = !!doc?.absaetze?.length;
  const namen = standardListen(deuteVorlagen(s.lies('_vorlagen', []))), alle = mitWartenden(g, warten).listen, liste = alle.find(l => istPlanung(l.name)), mappe = alle.find(l => istUnterlagen(l.name));
  const listen = ergaenzeListen(alle.filter(l => l !== liste && l !== mappe), mitNamen ? namen : []).filter(l => !ohne.includes(l.name)); // ohne: für diese Reise entfernt
  const heute = w.daten().heute;
  const zeit = (doc && s.lies('zeit:' + doc.id)) || zeitAusKopf(g.kopf, s.lies('_dokumente', []).find(d => d.id === doc?.id)?.geaendert, heute);
  return { mappe, unterlagen: offeneUnterlagen(mappe), was: beschreibung(g.kopf, heute), plan: { liste, namen, ...punkte(liste, namen, heute) }, doc, warten, g, alle, ohne, listen, heute, zeit, reise: reisestand(zeit, heute) };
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
  name: 'Packliste',
  kurz: 'Eure gemeinsame Packliste aus dem Google-Dokument, mit Abhaken und Countdown.',
  stil: 'stil.css',
  hosts: [],

  seite(flaeche, w) {
    const s = w.speicher, $ = q => flaeche.querySelector(q);
    let dokumente = s.lies('_dokumente', []), liste = s.lies('_liste', ''), ansicht = 'liste', meldung = '', hinweis = '', laedt = false, nochmal = false, erreicht = true, neu = null, listeNeu = false, modus = '', planNeu = { was: '', bis: '', wer: '' }, planAuf = null, unterlage = null, uhr, zuletzt = 0, tag = w.daten().heute;
    const versucht = new Set(); // schon gesendet, aber ohne Ergebnis: nicht pausenlos wiederholen
    const frisch = new Set(); // gerade abgehakt: bleibt an seiner Stelle, damit unter dem Finger nichts verrutscht

    flaeche.innerHTML = '<select id="reise" aria-label="Reise wählen" hidden></select><div id="kopf"></div><div id="unterlagen"></div><div id="schalter"></div><p class="meldung" id="meldung" role="status"></p><div id="inhalt"></div>';

    // ---------- Abgleich ----------
    const FEHLER = { besetzt: 'Das Dokument ist gerade beschäftigt. Ich versuche es gleich noch einmal.', unbekannt: 'Diese Packliste finde ich nicht mehr. Ich suche nach den anderen.', titel: 'Der Titel muss „Packliste“ enthalten.' };
    const zeitVon = id => s.lies('zeit:' + id) || s.lies('_zeiten', {})[id]?.zeit || null;
    const reisen = () => ordneReisen(dokumente, zeitVon, w.daten().heute);
    /** Von Hand Gewähltes gilt für heute, danach zeigt die App wieder die anstehende Reise. */
    const gewaehlt = () => { const g = s.lies('_gewaehlt'); return g?.tag === w.daten().heute ? g.id : ''; };
    function merkeZeit(d, kopf) { if (d) s.schreib('_zeiten', { ...s.lies('_zeiten', {}), [d.id]: { um: d.geaendert, zeit: zeitAusKopf(kopf, d.geaendert, w.daten().heute) } }); }
    const ungelesen = () => dokumente.filter(d => !s.lies('zeit:' + d.id) && s.lies('_zeiten', {})[d.id]?.um !== d.geaendert);
    /** Dokument mit Vorlagen und Erkenntnissen, nur wenn es sich geändert hat */
    async function ladeVorlagen() {
      const d = s.lies('_vorlageDok');
      if (!d || s.lies('_vorlagenUm') === d.id + d.geaendert) return;
      try { const r = await w.skript({ art: 'lesen', id: d.id, befehle: [] }); if (r?.absaetze) { s.schreib('_vorlagen', r.absaetze); s.schreib('_vorlagenUm', d.id + d.geaendert); } } catch { /* beim nächsten Öffnen */ }
    }
    const erkenntnisse = ziel => relevant(deuteErkenntnisse(s.lies('_vorlagen', [])).reisen.flatMap(r => r.punkte.map(p => ({ text: p.text, reise: r.name }))), ziel);
    const tippText = t => `<span>${w.esc(t.text)}<span class="sub">${w.esc(t.reise)}</span></span>`;
    const tippRest = l => l.length ? `<details data-auf="+" data-name="+"><summary>Betrifft eher andere Reisen (${l.length})</summary><ul class="list">${l.map(t => `<li class="tipp">${tippText(t)}</li>`).join('')}</ul></details>` : '';
    /** Wann die anderen Reisen sind, steht in ihren Dokumenten. Gelesen wird nur, was neu ist oder sich geändert hat. */
    async function leseZeiten() {
      try {
        for (const d of ungelesen().slice(0, 12)) {
          const r = await w.skript({ art: 'lesen', id: d.id, befehle: [] });
          if (w.ende.aborted) return;
          if (r?.absaetze) merkeZeit(d, deute(r.absaetze).kopf);
        }
      } catch { /* beim nächsten Öffnen */ }
      if (w.ende.aborted) return;
      await ladeVorlagen();
      if (w.ende.aborted) return;
      zeichneWahl(); if (ansicht === 'liste') zeichne();
      const beste = standardReise(reisen());
      if (!gewaehlt() && ansicht === 'liste' && beste && beste !== s.lies('_stand')?.id) wechsle(beste);
    }
    function wechsle(id) {
      const d = dokumente.find(x => x.id === id);
      s.schreib('_stand', { id, titel: d?.titel || '', url: '', absaetze: [] });
      ansicht = 'liste'; liste = ''; s.schreib('_liste', ''); neu = null; listeNeu = false; modus = ''; planAuf = unterlage = null; meldung = hinweis = ''; hole(id); spaeter(w, b => b.doc !== id); zeichne();
    }
    async function hole(id) {
      if (laedt) { nochmal = true; return; }
      if (tag !== w.daten().heute) { tag = w.daten().heute; id = undefined; } // neuer Tag, vielleicht neue Reise
      const alles = !id;
      laedt = true; erreicht = false; zuletzt = Date.now();
      try {
        do {
          nochmal = false;
          if (!id) {
            const r = await w.skript({ art: 'dokumente' });
            if (!r?.dokumente) throw new Error('alt');
            s.schreib('_vorlageDok', r.dokumente.find(d => istErkenntnisDokument(d.titel)) || null);
            dokumente = r.dokumente.filter(d => !istErkenntnisDokument(d.titel)); /* die Sammlung fürs nächste Mal ist keine Reise */ s.schreib('_dokumente', dokumente);
            const da = s.lies('_stand')?.id;
            id = gewaehlt() || (ungelesen().length && dokumente.some(d => d.id === da) ? da : standardReise(reisen()));
            if (!id) { meldung = ''; ansicht = 'leer'; break; }
          }
          const senden = s.lies('_warten', []).filter(b => b.doc === id && b.ab <= Date.now());
          const r = await w.skript({ art: 'lesen', id, befehle: senden });
          if (r?.fehler) {
            if (r.fehler === 'unbekannt') { s.loesche('_gewaehlt'); s.loesche('_stand'); dokumente = dokumente.filter(d => d.id !== id); s.schreib('_dokumente', dokumente); }
            meldung = FEHLER[r.fehler] || 'Das hat nicht geklappt.'; return; // der Takt versucht es wieder
          }
          if (!r?.absaetze) throw new Error('alt');
          senden.forEach(b => versucht.add(b.uuid));
          const fertig = senden.filter(b => r.ergebnisse?.[b.uuid]), weg = fertig.filter(b => r.ergebnisse[b.uuid] === 'weg'), woanders = fertig.find(b => r.ergebnisse[b.uuid].startsWith('auf:'));
          s.schreib('_warten', s.lies('_warten', []).filter(b => !fertig.some(f => f.uuid === b.uuid)));
          s.schreib('_stand', { id: r.id, titel: r.titel, url: r.url, absaetze: r.absaetze, um: Date.now() });
          s.schreib('_zeile', r.zeile || 200); // ältere Skripte kürzen längere Zeilen
          merkeZeit(dokumente.find(d => d.id === r.id), deute(r.absaetze).kopf);
          // Ein Hinweis bleibt stehen, bis David etwas antippt. Der nächste Abgleich löscht ihn nicht.
          if (weg.length) hinweis = `${weg.map(b => `„${b.text || b.roh}“`).join(', ')} ${weg.length === 1 ? 'wurde' : 'wurden'} inzwischen im Dokument geändert oder gelöscht. Bitte schau noch einmal nach.`;
          else if (woanders) hinweis = `Die Liste „${woanders.liste}“ gibt es so nicht mehr. „${woanders.text}“ steht jetzt auf „${r.ergebnisse[woanders.uuid].slice(4)}“.`;
          meldung = '';
          if (ansicht === 'leer') ansicht = 'liste';
        } while (nochmal);
        erreicht = true;
        if (alles) setTimeout(leseZeiten);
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
    /** Eine Änderung am Dokument oder mehrere, die zusammengehören */
    function aendern(b, text) {
      hinweis = '';
      const l = [b].flat().map(x => ({ ...x, uuid: crypto.randomUUID(), doc: s.lies('_stand').id, ab: Date.now() + FRIST }));
      s.schreib('_warten', [...s.lies('_warten', []), ...l]);
      w.melde(text, () => { s.schreib('_warten', s.lies('_warten', []).filter(x => !l.some(y => y.uuid === x.uuid))); if (!w.ende.aborted) zeichne(); });
      zeichne(); planen();
    }

    // ---------- Anzeige ----------
    let wahlBild = '';
    function zeichneWahl() {
      const r = reisen(), wann = x => x.zeit ? ` · ${spanne(x.zeit)}` : '', id = ansicht === 'naechste' ? NEUE : s.lies('_stand')?.id || '';
      const gruppe = (titel, l, text) => l.length ? `<optgroup label="${titel}">${l.map(x => `<option value="${w.esc(x.id)}">${w.esc(text(x))}</option>`).join('')}</optgroup>` : '';
      const bild = gruppe('Anstehend', r.anstehend, x => x.name + wann(x)) + gruppe('Ohne Datum', r.ohne, x => x.name) + `<option value="${NEUE}">＋ Neue Reise …</option>` + gruppe('Vorbei', r.vorbei, x => `${x.name} ${x.zeit.von.slice(0, 4)}${wann(x)}`);
      if (bild !== wahlBild) $('#reise').innerHTML = wahlBild = bild; // ein aufgeklapptes Menü nicht ohne Grund schließen
      $('#reise').value = id;
      $('#reise').hidden = !dokumente.length && ansicht !== 'leer' && ansicht !== 'naechste';
    }
    const hinweise = z => {
      const auf = s.lies('_auf', []), vorher = !['dort', 'vorbei'].includes(z.reise.phase), t = vorher ? erkenntnisse({ ort: ziel(z.doc.titel), was: z.was, zeit: z.zeit }) : { passt: [], weitere: [] };
      const bedacht = s.lies('bedacht:' + z.doc.id, []), n = t.passt.filter(x => !bedacht.includes(x.text)).length;
      return !t.passt.length ? '' : `<details class="karte ruhig" data-auf="tipps"${auf.includes('tipps') ? ' open' : ''}><summary>${n ? `Daran wolltet ihr denken (${n})` : 'An alles von früher gedacht'}</summary><ul class="list">${t.passt.map(x => `<li class="${bedacht.includes(x.text) ? 'da' : ''}"><button type="button" class="ding" role="checkbox" aria-checked="${bedacht.includes(x.text)}" data-tipp="${w.esc(x.text)}"><span class="box"></span>${tippText(x)}</button></li>`).join('')}</ul>${tippRest(t.weitere).replace('<details', `<details${auf.includes('+') ? ' open' : ''}`)}</details>`;
    };
    // ---------- Unterlagen ----------
    const baldWeg = z => ['morgen', 'los'].includes(z.reise.phase) || (z.reise.phase === 'vorher' && z.reise.tage <= 3);
    function zeichneUnterlagen(z) {
      const l = z.unterlagen, drive = l.some(u => u.art === 'drive'), merken = drive && baldWeg(z) && !s.lies('offline:' + z.doc.id), fokus = flaeche.getRootNode().activeElement?.id;
      if (z.g.listen[0]?.nr === -1 || (z.reise.phase === 'vorbei' && !l.length)) { $('#unterlagen').innerHTML = ''; return; }
      const wo = u => u.art === 'drive' ? 'aus dem Drive' : u.art === 'link' ? new URL(u.url).hostname.replace(/^www\./, '') : '';
      const zeile = u => `<li class="vor">${u.url ? `<a class="ding" href="${w.esc(u.url)}" target="_blank" rel="noopener noreferrer"><span><b>${w.esc(u.name)}</b><span class="sub">${w.esc(wo(u))}</span></span></a>` : `<div class="ding"><span>${w.esc(u.name)}</span></div>`}${u.nr === Infinity ? '' : `<button type="button" class="nein" data-unterlageweg="${u.nr}" aria-label="${w.esc(u.name)} entfernen">✕</button>`}</li>`;
      $('#unterlagen').innerHTML = `${l.length ? `<section class="karte"><h2>Unterlagen</h2><ul class="list">${l.map(zeile).join('')}</ul>${merken ? '<p class="note">Ohne Internet öffnet sich ein Link nicht sicher. Mach die Dateien vorher in der Drive-App „offline verfügbar“ und öffne sie unterwegs dort.</p><button type="button" class="btn leise" data-a="offline">Ist gemacht</button>' : ''}</section>` : ''}
        <button type="button" class="link" data-a="unterlage" aria-expanded="${!!unterlage}">${unterlage ? 'Schließen' : '＋ Unterlage'}</button>${unterlage ? unterlagenForm() : ''}`;
      if (fokus) $('#unterlagen #' + fokus)?.focus({ preventScroll: true });
    }
    function unterlagenForm() {
      const u = unterlage, gruppe = (titel, l, von) => l?.length ? `<h3>${titel}</h3><ul class="list">${l.map((d, i) => `<li><button type="button" class="ding" data-datei="${von},${i}"><span>${w.esc(d.titel)}<span class="sub">${artName(d)}, ${new Date(d.um).toLocaleDateString('de-DE')}</span></span></button></li>`).join('')}</ul>` : '';
      return `<div class="karte"><form id="dateiForm" autocomplete="off"><label for="uSuche">Datei aus dem Drive</label><div class="zeile"><input id="uSuche" type="search" maxlength="60" value="${w.esc(u.suche)}"><button class="btn leise">Suchen</button></div></form>
        ${u.stand ? `<p class="note" role="status">${w.esc(u.stand)}</p>` : ''}${gruppe('Passt zur Suche', u.passt, 'passt')}${gruppe('Zuletzt hinzugefügt', u.neu, 'neu')}
        <form id="linkForm" autocomplete="off"><label for="uText">Link oder Notiz</label><input id="uText" maxlength="900" placeholder="z. B. Ticket ist in der Bahn-App" value="${w.esc(u.text)}"><label for="uName">Name (kann leer bleiben)</label><input id="uName" maxlength="80" value="${w.esc(u.name)}"><p class="note">Wer das Reisedokument sieht, sieht auch das hier. Bitte keine Passwörter.</p><div class="knoepfe"><button class="btn">Dazu</button></div></form></div>`;
    }
    async function sucheDateien() {
      const u = unterlage, lauf = u.lauf = (u.lauf || 0) + 1;
      u.stand = 'Ich suche im Drive …'; u.passt = u.neu = null; zeichneUnterlagen(lade(w));
      let r = null, weg = false;
      try { r = await w.skript({ art: 'dateien', worte: suchworte(u.suche) }); } catch { weg = true; }
      if (w.ende.aborted || unterlage !== u || u.lauf !== lauf) return;
      u.passt = r?.passt; u.neu = r?.neu;
      u.stand = weg ? 'Das Drive ist gerade nicht erreichbar.' : !r?.passt ? 'Die Dateisuche braucht den neuen Stand des Google-Skripts. Bis dahin kannst du den Link der Datei oben einfügen (in Drive: Teilen, Link kopieren).' : r.passt.length ? '' : 'Dazu finde ich keine Datei. In Fotos kann die Suche nicht immer lesen.';
      zeichneUnterlagen(lade(w));
    }
    function unterlageDazu(text) {
      const z = lade(w);
      if (!text) return false;
      if (text.length > s.lies('_zeile', 200)) { w.melde('Dieser Link ist zu lang für das bisherige Google-Skript.'); return false; }
      if (z.unterlagen.some(x => x.text === text)) { w.melde('Das steht schon bei den Unterlagen.'); return false; }
      unterlage = null;
      aendern(zeileIn(z.mappe, UNTERLAGEN, text), 'Zu den Unterlagen gelegt');
      return true;
    }
    // ---------- Planen ----------
    const frist = (d, heute) => tageBis(heute, d) < 0 ? `seit ${datum(d)} fällig` : `bis ${wannKurz(d, heute)}`;
    const felder = (p, v) => `<div class="paar"><div><label for="${v}Bis">Bis wann?</label><input id="${v}Bis" type="date" value="${p.bis}"></div><div><label for="${v}Wer">Wer?</label><select id="${v}Wer"><option value="">offen</option>${lade(w).plan.namen.map(n => `<option${p.wer === n ? ' selected' : ''}>${w.esc(n)}</option>`).join('')}</select></div></div>`;
    const alsAufgabe = (p, z) => `${p.was} (${ziel(z.doc.titel)})`;
    function punkt(p, z) {
      const auf = planAuf?.was === p.was && !p.da, da = (w.daten().aufgaben || []).some(a => a.inhalt === alsAufgabe(p, z));
      const sub = [p.bis && !p.da && frist(p.bis, z.heute), p.wer, da && 'auch in deinen Aufgaben'].filter(Boolean).join(' · ');
      return `<li class="${p.da ? 'da' : ''}"><div class="vor"><button type="button" class="ding" role="checkbox" aria-checked="${p.da}" data-nr="${p.nr}" data-roh="${w.esc(p.roh)}"${p.nr === Infinity ? ' disabled' : ''}><span class="box"></span><span>${w.esc(p.was)}${sub ? `<span class="sub${p.bis && !p.da && p.bis < z.heute ? ' spaetDran' : ''}">${w.esc(sub)}</span>` : ''}</span></button>${p.da || p.nr === Infinity ? '' : `<button type="button" class="nein" data-punkt="${w.esc(p.was)}" aria-expanded="${auf}" aria-label="${w.esc(p.was)}: Datum, Person oder Aufgabe">⋯</button>`}</div>
        ${auf ? `<form id="punktForm" class="karte">${felder(planAuf, 'p')}<div class="knoepfe"><button class="btn">Sichern</button>${da ? '' : '<button type="button" class="btn leise" data-a="alsAufgabe">Als Aufgabe</button>'}</div></form>` : ''}</li>`;
    }
    function zeichnePlanung(z) {
      const { offen: o, fertig } = z.plan, tagesausflug = z.zeit?.von === z.zeit?.bis && !!z.zeit, steht = [...o, ...fertig].map(p => p.was.toLowerCase()), vorbei = z.reise.phase === 'vorbei';
      const fehlt = vorbei ? [] : planVorlage(vorlagen(), tagesausflug).filter(t => !steht.includes(t.toLowerCase()) && !s.lies('nichtPlan:' + z.doc.id, []).includes(t)), auf = s.lies('_auf', []);
      const fokus = flaeche.getRootNode().activeElement?.id;
      $('#inhalt').innerHTML = `${hinweise(z)}<ul class="list">${o.map(p => punkt(p, z)).join('')}</ul>${o.length ? '' : `<p class="note">${fertig.length ? 'Alles erledigt.' : 'Noch nichts geplant.'}</p>`}
        ${fertig.length ? `<details data-auf="fertig"${auf.includes('fertig') ? ' open' : ''}><summary>Erledigt (${fertig.length})</summary><ul class="list">${fertig.map(p => punkt(p, z)).join('')}</ul></details>` : ''}
        ${z.g.listen[0]?.nr === -1 ? '' : `<form id="planForm" class="karte" autocomplete="off"><label for="nWas">Was ist noch zu tun?</label><input id="nWas" maxlength="150" enterkeyhint="done" placeholder="z. B. Zugticket buchen" value="${w.esc(planNeu.was)}">${felder(planNeu, 'n')}<div class="knoepfe"><button class="btn">Dazu</button></div></form>
        ${fehlt.length ? `<details class="karte" data-auf="üblich"${auf.includes('üblich') || !steht.length ? ' open' : ''}><summary>Steht sonst oft an (${fehlt.length})</summary><ul class="list">${fehlt.map(v => `<li class="vor"><button type="button" class="ding" data-plan="${w.esc(v)}"><span class="plus">+</span><span>${w.esc(v)}</span></button><button type="button" class="nein" data-planweg="${w.esc(v)}" aria-label="${w.esc(v)} ist nicht nötig">✕</button></li>`).join('')}</ul></details>` : ''}`}`;
      if (fokus) $('#' + fokus)?.focus({ preventScroll: true });
    }
    const planZeile = p => zeileIn(lade(w).plan.liste, PLANUNG, alsZeile(p));
    /** Neue Zeile in einer Liste, die es vielleicht noch nicht gibt. Stand sie wortgleich schon durchgestrichen da, wird sie wieder geöffnet. */
    function zeileIn(l, name, text) {
      const alt = l?.dinge.find(d => d.da && d.text === text && d.nr !== Infinity);
      if (alt) return [{ art: 'haken', liste: l.name, roh: alt.roh, nr: alt.nr, an: false, einzig: false }];
      return [...l ? [] : [neueListe(name)], { art: 'neu', liste: l?.name || name, titel: l?.roh || name + ':', nr: l?.nr || 0, text }];
    }
    function planDazu(p) {
      const { offen: o } = lade(w).plan;
      if (o.some(x => x.was.toLowerCase() === p.was.toLowerCase())) { w.melde('Das steht schon da.'); return false; }
      aendern(planZeile(p), `„${p.was}“ kommt dazu`);
      return true;
    }
    const ding = d => `<li class="${d.da ? 'da' : ''}"><button type="button" class="ding" role="checkbox" aria-checked="${d.da}" data-nr="${d.nr}" data-roh="${w.esc(d.roh)}"${d.nr === Infinity ? ' disabled' : ''}><span class="box"></span><span>${w.esc(d.text)}</span></button></li>`;
    function zeichneListe(z) {
      if (!z.listen.some(l => l.name === liste)) liste = '';
      const eine = z.listen.find(l => l.name === liste);
      const knopf = (name, titel, n) => `<button type="button" class="reiter" data-liste="${w.esc(name)}" aria-pressed="${liste === name}">${w.esc(titel)}<b>${n}</b></button>`, zahl = l => offen(l).length || (l.dinge.length ? '✓' : 0);
      const alleOffen = z.listen.reduce((n, l) => n + offen(l).length, 0);
      const fest = z.alle[0]?.nr !== -1, neuName = $('#listeName')?.value || ''; // ein Dokument ohne „Name:“ hat nur eine Liste
      const zeigen = eine ? [eine] : z.listen;
      const vorschlaege = z.reise.phase === 'dort' || z.reise.phase === 'vorbei' ? [] : fehltVielleicht(z.listen, s.lies('nicht', []));
      const tuer = ['morgen', 'los'].includes(z.reise.phase) ? s.lies('tuer:' + z.doc.id, []) : null;
      const getippt = $('#neu')?.value || '', fokus = flaeche.getRootNode().activeElement?.id === 'neu';
      $('#inhalt').innerHTML = `<div class="reihe" role="group" aria-label="Liste wählen">${knopf('', 'Alle', alleOffen || '✓')}${z.listen.map(l => knopf(l.name, l.name, zahl(l))).join('')}${fest ? `<button type="button" class="reiter" data-a="listeNeu" aria-expanded="${listeNeu}" aria-label="Weitere Person oder Kategorie">＋</button>` : ''}</div>
        ${listeNeu ? `<form id="listeForm" class="karte" autocomplete="off"><label for="listeName">Weitere Person oder Kategorie</label><div class="zeile"><input id="listeName" maxlength="39" placeholder="z. B. Keller"><button class="btn">Dazu</button></div>${z.ohne.length ? `<div class="knoepfe">${z.ohne.map(n => `<button type="button" class="btn leise" data-zurueck="${w.esc(n)}">${w.esc(n)} wieder dazu</button>`).join('')}</div>` : ''}</form>` : ''}
        ${hinweise(z)}
        ${zeigen.map(l => { const bleibt = d => d.da && frisch.has(l.name + '\n' + d.roh), o = l.dinge.filter(d => !d.da || bleibt(d)), da = l.dinge.filter(d => d.da && !bleibt(d));
          const spaet = z.reise.phase === 'morgen' && !/einkauf/i.test(l.name) ? o.filter(erstMorgens) : [], jetzt = o.filter(d => !spaet.includes(d)), fertig = !offen(l).length; return `<section>${eine ? '' : `<h2>${w.esc(l.name)}</h2>`}
          <ul class="list">${jetzt.map(ding).join('')}</ul>${!l.dinge.length ? '<p class="note">Noch nichts auf dieser Liste.</p>' : fertig ? '<p class="note">Alles eingepackt.</p>' : spaet.length && jetzt.every(d => d.da) ? '<p class="note">Für heute Abend ist alles eingepackt.</p>' : ''}
          ${spaet.length ? `<p class="spaet">Meist erst morgen früh</p><ul class="list">${spaet.map(ding).join('')}</ul>` : ''}
          ${da.length ? `<details data-auf="${w.esc(l.name)}"${s.lies('_auf', []).includes(l.name) ? ' open' : ''}><summary>Schon dabei (${da.length})</summary><ul class="list">${da.map(ding).join('')}</ul></details>` : ''}</section>`; }).join('')}
        ${eine ? `<form id="neuForm" autocomplete="off"><input id="neu" enterkeyhint="done" maxlength="200" placeholder="Zu „${w.esc(eine.name)}“ hinzufügen" aria-label="Neues Ding"><button class="btn">Dazu</button></form>${fest ? `<button type="button" class="link" data-a="listeWeg">„${w.esc(eine.name)}“ für diese Reise entfernen</button>` : ''}` : ''}
        ${tuer ? `<details class="karte ruhig" data-auf="!${z.reise.phase}"${z.reise.phase === 'los' || s.lies('_auf', []).includes('!morgen') ? ' open' : ''}><summary>Bevor du die Tür zuziehst</summary><ul class="list">${VOR_DER_TUER.map(t => `<li class="${tuer.includes(t) ? 'da' : ''}"><button type="button" class="ding" role="checkbox" aria-checked="${tuer.includes(t)}" data-tuer="${t}"><span class="box"></span><span>${t}</span></button></li>`).join('')}</ul></details>` : ''}
        ${vorschlaege.length && z.listen.length ? `<details class="karte" data-auf="?"${s.lies('_auf', []).includes('?') ? ' open' : ''}><summary>Steht noch nirgends (${vorschlaege.length})</summary><p class="note">${eine ? `Antippen setzt es auf „${w.esc(eine.name)}“.` : 'Wähle oben erst eine Liste, dann kannst du es dazusetzen.'}</p><ul class="list">${vorschlaege.map(v => `<li class="vor"><button type="button" class="ding" data-vor="${w.esc(v)}"${eine ? '' : ' disabled'}><span class="plus">+</span><span>${w.esc(v)}</span></button><button type="button" class="nein" data-nein="${w.esc(v)}" aria-label="${w.esc(v)} brauche ich nicht">✕</button></li>`).join('')}</ul></details>` : ''}`;
      if (listeNeu) $('#listeName').value = neuName;
      if (eine) { $('#neu').value = getippt; if (fokus) $('#neu').focus({ preventScroll: true }); }
    }
    // ---------- Neue Reise ----------
    const vorlagen = () => deuteVorlagen(s.lies('_vorlagen', []));
    function neueReise() {
      neu = { ort: '', was: '', von: '', bis: '', woher: '', laenge: '', extras: [], ohne: [], haken: {} };
      ansicht = 'naechste'; meldung = hinweis = ''; zeichne(); $('#ort').focus();
      s.loesche('_vorlagenUm'); // jetzt zählt der neueste Stand
      ladeVorlagen().then(() => { if (neu && !w.ende.aborted) { neu.laenge ||= passendeLaenge(vorlagen(), naechte(neu.von, neu.bis || neu.von)); zeichneAuswahl(); } });
    }
    const woher = () => neu.woher || (vorlagen().length ? 'vorlage' : lade(w).listen.length ? 'letzte' : 'leer');
    /** Was auf die neue Liste kommt, samt dem, was David ab- oder angewählt hat */
    function auswahl() {
      const l = woher() === 'vorlage' ? ausVorlagen(vorlagen(), neu.laenge, neu.extras) : woher() === 'letzte' ? fuerNaechste(lade(w).listen) : standardListen(vorlagen()).map(name => ({ name, dinge: [] }));
      for (const x of l) for (const d of x.dinge) d.mit = neu.haken[x.name + '\n' + d.text] ?? d.mit;
      const plan = woher() === 'leer' ? [] : planVorlage(vorlagen(), !!neu.von && (neu.bis || neu.von) === neu.von).map(text => ({ text, mit: neu.haken[PLANUNG + '\n' + text] ?? true }));
      return [...plan.length ? [{ name: PLANUNG, dinge: plan }] : [], ...l.filter(x => !neu.ohne.includes(x.name))];
    }
    function zeichneNaechste() {
      $('#inhalt').innerHTML = `<form id="neueReise" autocomplete="off"><h2>Neue Reise</h2><label for="ort">Wohin?</label><input id="ort" maxlength="60" required value="${w.esc(neu.ort)}">
        <div class="paar"><div><label for="von">Anreise</label><input id="von" type="date" value="${neu.von}"></div><div><label for="bis">Abreise</label><input id="bis" type="date" value="${neu.bis}"></div></div><p class="note">Tagesausflug? Dann trag zweimal denselben Tag ein oder lass die Abreise leer.</p>
        <label for="was">Was habt ihr vor?</label><textarea id="was" rows="2" maxlength="300" placeholder="z. B. Wandern und Therme, mit dem Zug">${w.esc(neu.was)}</textarea>
        <div id="auswahl"></div><p class="meldung" id="fehler" role="alert"></p>
        <div class="knoepfe"><button class="btn">Reise anlegen</button><button type="button" class="btn leise" data-a="zurueck">Abbrechen</button></div><p class="note">Dabei entsteht ein neues Google-Dokument. Mit deiner Begleitung teilst du es dort.</p></form>`;
      zeichneAuswahl();
    }
    function zeichneAuswahl() {
      const b = vorlagen(), laengen = b.filter(x => x.art === 'laenge'), extras = b.filter(x => x.art === 'extra'), da = lade(w), zu = flaeche.querySelector('#auswahl [data-name="?"]:not([open])'), auf = [...flaeche.querySelectorAll('#auswahl details[open]')].map(x => x.dataset.name);
      const { passt, weitere } = erkenntnisse({ ort: neu.ort, was: neu.was, zeit: neu.von && (neu.bis || neu.von) >= neu.von ? { von: neu.von, bis: neu.bis || neu.von } : null });
      const o = (v, t, an) => `<option value="${w.esc(v)}"${an ? ' selected' : ''}>${w.esc(t)}</option>`, aktiv = flaeche.getRootNode().activeElement?.id;
      $('#auswahl').innerHTML = `${passt.length + weitere.length ? `<details class="karte ruhig" data-name="?"${zu ? '' : ' open'}><summary>Daran wolltet ihr denken (${passt.length})</summary><ul class="list">${passt.map(t => `<li class="tipp">${tippText(t)}</li>`).join('')}</ul>${tippRest(weitere).replace('<details', `<details${auf.includes('+') ? ' open' : ''}`)}</details>` : ''}
        ${standardListen(b).length > 1 ? `<label>Wer fährt mit?</label><div class="mit">${standardListen(b).map(n => `<label class="wahl"><input type="checkbox" data-wer="${w.esc(n)}"${neu.ohne.includes(n) ? '' : ' checked'}> ${w.esc(n)}</label>`).join('')}</div>` : ''}
        <label for="woher">Womit soll die Packliste anfangen?</label><select id="woher">${b.length ? o('vorlage', 'Mit euren Vorlagen', woher() === 'vorlage') : ''}${da.listen.length ? o('letzte', `Wie bei „${ziel(da.doc.titel)}“`, woher() === 'letzte') : ''}${o('leer', 'Ganz leer', woher() === 'leer')}</select>
        ${woher() === 'vorlage' ? `${laengen.length ? `<label for="laenge">Wie lange?</label><select id="laenge">${o('', 'Nur das Nötigste („Immer“)', !neu.laenge)}${laengen.map(x => o(x.name, x.name, neu.laenge === x.name)).join('')}</select>` : ''}${extras.map(x => `<label class="wahl"><input type="checkbox" data-extra="${w.esc(x.name)}"${neu.extras.includes(x.name) ? ' checked' : ''}> ${w.esc(x.name)}</label>`).join('')}` : ''}
        ${auswahl().map((l, i) => `<details data-name="${w.esc(l.name)}"${auf.includes(l.name) ? ' open' : ''}><summary>${w.esc(l.name)}&nbsp;<span data-zahl="${i}"></span></summary><ul class="list">${l.dinge.map((d, j) => `<li><label class="wahl"><input type="checkbox" data-w="${i},${j}"${d.mit ? ' checked' : ''}> ${w.esc(d.text)}</label></li>`).join('')}</ul></details>`).join('')}`;
      zeichneZahlen();
      if (['woher', 'laenge'].includes(aktiv)) $('#' + aktiv)?.focus({ preventScroll: true });
    }
    function zeichneZahlen() { auswahl().forEach((l, i) => { const n = l.dinge.filter(d => d.mit).length; $(`[data-zahl="${i}"]`).textContent = n === l.dinge.length ? `(${n})` : `(${n} von ${l.dinge.length})`; }); }
    const RAHMEN = {
      leer: () => '<p class="note">Noch keine Packliste gefunden. Sie ist ein Google-Dokument mit „Packliste“ im Titel. Darin beginnt jede Liste mit einem Namen und Doppelpunkt, zum Beispiel „Alex:“, darunter steht in jeder Zeile ein Ding.</p>',
      zeit: z => `<form id="zeitForm" autocomplete="off"><label for="zeitIn">Von wann bis wann?</label><input id="zeitIn" placeholder="z. B. 30.12. bis 5.1." value="${z.zeit ? spanne(z.zeit) : ''}"><div class="knoepfe"><button class="btn">Merken</button><button type="button" class="btn leise" data-a="zurueck">Abbrechen</button></div></form>`
    };
    function zeichne() {
      const z = lade(w);
      $('#meldung').textContent = meldung || hinweis; $('#meldung').hidden = !(meldung || hinweis);
      zeichneWahl();
      $('#schalter').innerHTML = '';
      if (ansicht === 'naechste' || !z.doc) $('#unterlagen').innerHTML = '';
      if (ansicht === 'naechste') { $('#kopf').innerHTML = ''; return zeichneNaechste(z); }
      if (!z.doc) {
        $('#kopf').innerHTML = '';
        $('#inhalt').innerHTML = laedt ? '<p class="note">Die Packliste wird geladen …</p>' : (ansicht === 'leer' ? RAHMEN.leer() : '') + '<div class="knoepfe"><button type="button" class="btn" data-a="neuladen">Noch einmal versuchen</button></div>';
        return;
      }
      const gepackt = z.listen.flatMap(l => l.dinge).filter(d => d.da).length;
      modus ||= z.doc.absaetze?.length ? ersteAnsicht(z.zeit, z.heute, z.plan.offen.length || !z.plan.liste && planVorlage(vorlagen(), false).length, gepackt) : '';
      const plant = modus === 'planen', alle = plant ? [...z.plan.offen, ...z.plan.fertig] : z.listen.flatMap(l => l.dinge), da = alle.filter(d => d.da).length;
      const wege = ['vorher', 'morgen', 'los', 'offen'].includes(z.reise.phase) ? amWeg(z.listen, w.daten().termine, z.heute) : [];
      $('#kopf').innerHTML = `<div class="karte wichtig"><div>${z.reise.text ? `<b>${z.reise.text}</b> · ` : ''}<button type="button" class="link" data-a="zeit">${z.zeit ? spanne(z.zeit) : 'Zeitraum eintragen'}</button></div>
        ${z.was ? `<div class="was">${w.esc(z.was)}</div>` : ''}
        <svg class="balken" viewBox="0 0 100 4" preserveAspectRatio="none" aria-hidden="true"><rect width="100" height="4" class="leer"/><rect width="${alle.length ? da / alle.length * 100 : 0}" height="4" class="voll"/></svg>
        <div class="sub">${da} von ${alle.length} ${plant ? 'erledigt' : 'eingepackt'}${z.warten.length ? ' · wird übertragen …' : ''}</div></div>
        ${plant ? '' : wege.map(x => `<p class="karte ruhig">Im Kalender steht ${wannKurz(x.tag, z.heute)} „${w.esc(x.titel)}“. Nimm dort alles von der Liste „${w.esc(x.liste)}“ mit.</p>`).join('')}
        ${z.g.kaestchen ? '<p class="note">Im Dokument stehen Googles Kästchen. Ob dort ein Haken sitzt, verrät Google Skripten nicht. Streicht Erledigtes lieber durch, das sehen beide Seiten.</p>' : ''}`;
      if (z.doc.absaetze?.length) zeichneUnterlagen(z); else $('#unterlagen').innerHTML = '';
      if (ansicht !== 'zeit') $('#schalter').innerHTML = `<div class="schalter" role="group" aria-label="Planen oder packen"><button type="button" data-modus="planen" aria-pressed="${plant}">Planen${z.plan.offen.length ? ` <b>${z.plan.offen.length}</b>` : ''}</button><button type="button" data-modus="packen" aria-pressed="${!plant}">Packen</button></div>`;
      if (RAHMEN[ansicht]) $('#inhalt').innerHTML = RAHMEN[ansicht](z);
      else if (laedt && !z.doc.absaetze?.length) $('#inhalt').innerHTML = '<p class="note">Die Packliste wird geladen …</p>';
      else {
        if (plant) zeichnePlanung(z); else zeichneListe(z);
        $('#inhalt').insertAdjacentHTML('beforeend', `<div class="knoepfe unten"><a class="btn leise" href="${w.esc(/^https:\/\/docs\.google\.com\//.test(z.doc.url) ? z.doc.url : 'https://docs.google.com/')}" target="_blank" rel="noopener">Im Dokument öffnen</a><button type="button" class="btn leise" data-a="teilen">Als Text schicken</button></div>`);
      }
    }

    // ---------- Bedienung ----------
    const AKTION = {
      neuladen: () => { meldung = ''; hole(); zeichne(); },
      zurueck: () => { ansicht = s.lies('_stand') ? 'liste' : 'leer'; neu = null; zeichne(); },
      zeit: () => { ansicht = 'zeit'; zeichne(); $('#zeitIn').focus(); },
      /** Für Davids „Heute“. Bewusst nur auf Knopfdruck, sonst stünde alles doppelt. */
      alsAufgabe() { const z = lade(w), p = planAuf; planSichern(); w.aufgabe.neu({ inhalt: alsAufgabe(p, z), faellig: p.bis }); zeichne(); },
      listeNeu: () => { listeNeu = !listeNeu; zeichne(); if (listeNeu) $('#listeName').focus(); },
      listeWeg() {
        const z = lade(w), name = liste, k = 'ohne:' + z.doc.id, n = z.listen.find(l => l.name === name)?.dinge.length;
        s.schreib(k, [...z.ohne, name]); liste = ''; s.schreib('_liste', ''); zeichne();
        w.melde(`„${name}“ ist für diese Reise weg.${n ? ' Im Dokument bleibt die Liste stehen.' : ''}`, () => { s.schreib(k, s.lies(k, []).filter(x => x !== name)); if (!w.ende.aborted) zeichne(); });
      },
      unterlage() { unterlage = unterlage ? null : { text: '', name: '', suche: ziel(lade(w).doc.titel).replace(/\(.*\)/, '').trim(), stand: '' }; zeichneUnterlagen(lade(w)); if (unterlage) sucheDateien(); },
      offline() { const z = lade(w); s.schreib('offline:' + z.doc.id, true); zeichneUnterlagen(z); },
      async teilen() {
        const z = lade(w), text = alsText(z.doc.titel, modus === 'planen' ? z.plan.liste ? [{ ...z.plan.liste, dinge: [...z.plan.offen, ...z.plan.fertig] }] : [] : z.listen);
        try { if (navigator.share) await navigator.share({ text }); else { await navigator.clipboard.writeText(text); w.melde('Liste kopiert'); } } catch (e) { if (e.name !== 'AbortError') w.melde('Teilen hat nicht geklappt.'); }
      }
    };
    flaeche.addEventListener('click', e => {
      const b = e.target.closest('button'); if (!b) return;
      const d = b.dataset;
      if (d.a) return AKTION[d.a]();
      if (d.liste !== undefined) { liste = d.liste; frisch.clear(); s.schreib('_liste', liste); return zeichne(); }
      if (d.tuer) { const k = 'tuer:' + lade(w).doc.id, t = s.lies(k, []); s.schreib(k, t.includes(d.tuer) ? t.filter(x => x !== d.tuer) : [...t, d.tuer]); return zeichne(); }
      if (d.tipp) { const k = 'bedacht:' + lade(w).doc.id, t = s.lies(k, []); s.schreib(k, t.includes(d.tipp) ? t.filter(x => x !== d.tipp) : [...t, d.tipp]); return zeichne(); }
      if (d.datei) { const [von, i] = d.datei.split(','); return void unterlageDazu(alsUnterlage(ausDatei(unterlage[von][+i]))); }
      if (d.unterlageweg) { const z = lade(w), u = z.unterlagen.find(x => x.nr === +d.unterlageweg); if (u) aendern({ art: 'haken', liste: z.mappe.name, roh: u.roh, nr: u.nr, an: true, einzig: false }, `„${u.name}“ entfernt`); return; }
      if (d.modus) { modus = d.modus; planAuf = null; return zeichne(); }
      if (d.punkt) { const p = lade(w).plan.offen.find(x => x.was === d.punkt); planAuf = planAuf?.was === d.punkt ? null : p && { was: p.was, bis: p.bis, wer: p.wer }; return zeichne(); }
      if (d.plan) return void planDazu({ was: d.plan, bis: '', wer: '' });
      if (d.planweg) { const k = 'nichtPlan:' + lade(w).doc.id; s.schreib(k, [...s.lies(k, []), d.planweg]); return zeichne(); }
      if (d.zurueck) { nimmDazu(d.zurueck); return; }
      if (d.nein) { s.schreib('nicht', [...s.lies('nicht', []), d.nein]); return zeichne(); }
      if (d.vor) return dazu(d.vor);
      if (d.roh !== undefined) {
        const z = lade(w), nr = +d.nr, l = z.alle.find(x => x.dinge.some(y => y.nr === nr)), plan = l && l === z.plan.liste, name = plan ? [...z.plan.offen, ...z.plan.fertig].find(p => p.nr === nr)?.was : b.textContent.trim(), an = b.getAttribute('aria-checked') !== 'true';
        if (l && an && !plan) frisch.add(l.name + '\n' + d.roh);
        if (l) aendern({ art: 'haken', liste: l.name, roh: d.roh, nr, an, einzig: z.alle.flatMap(x => x.dinge).filter(x => x.roh === d.roh).length === 1 }, an ? `„${name}“ ${plan ? 'erledigt' : 'eingepackt'}` : `„${name}“ wieder offen`);
      }
    });
    /** Datum und Person ändern: alte Zeile durchstreichen, neue schreiben. Anders kann es das Skript nicht. */
    function planSichern() {
      const z = lade(w), p = planAuf, alt = z.plan.offen.find(x => x.was === p.was);
      planAuf = null;
      if (!alt || (alt.bis === p.bis && alt.wer === p.wer)) return zeichne();
      aendern([{ art: 'haken', liste: z.plan.liste.name, roh: alt.roh, nr: alt.nr, an: true, einzig: false }, ...planZeile(p)], `„${p.was}“ geändert`);
    }
    /** Weitere Liste: eine entfernte kommt zurück, eine neue entsteht im Dokument hinter der letzten. */
    function nimmDazu(name) {
      const z = lade(w), k = 'ohne:' + z.doc.id, gleich = n => n.toLowerCase() === name.toLowerCase();
      if (z.ohne.some(gleich)) s.schreib(k, z.ohne.filter(n => !gleich(n)));
      const da = lade(w).listen.find(l => gleich(l.name));
      if (istUnterlagen(name)) { listeNeu = false; zeichne(); return unterlage || AKTION.unterlage(); }
      if (istPlanung(name)) { listeNeu = false; modus = 'planen'; return zeichne(); }
      listeNeu = false; liste = da?.name || name; s.schreib('_liste', liste);
      if (da) return zeichne();
      legeAn(name);
    }
    function legeAn(name) {
      aendern(neueListe(name), `Liste „${name}“ angelegt`);
    }
    function neueListe(name) { const l = lade(w).alle.at(-1); return { art: 'neu', liste: name, neueListe: name, titel: l?.roh || '', nr: l?.nr || 0, text: name + ':' }; }
    function dazu(text) {
      const z = lade(w), l = z.listen.find(x => x.name === liste), wo = schonDrauf(z.listen, text);
      if (!l || !text.trim()) return false;
      if (wo) { w.melde(`Steht schon auf der Liste „${wo}“.`); return false; }
      if (l.fehlt) legeAn(l.name);
      aendern({ art: 'neu', liste: l.name, titel: l.roh, nr: l.nr, text: text.trim() }, `„${text.trim()}“ kommt auf die Liste`);
      return true;
    }
    flaeche.addEventListener('toggle', e => { const n = e.target.dataset?.auf; if (n) s.schreib('_auf', [...s.lies('_auf', []).filter(x => x !== n), ...e.target.open ? [n] : []]); }, true);
    flaeche.addEventListener('change', e => {
      const t = e.target, id = t.dataset?.w;
      if (t.id === 'reise') {
        if (t.value === NEUE) return neueReise();
        s.schreib('_gewaehlt', { id: t.value, tag: w.daten().heute });
        return wechsle(t.value);
      }
      if (!neu) return;
      if (id) { const d = auswahl()[+id.split(',')[0]], k = d.name + '\n' + d.dinge[+id.split(',')[1]].text; neu.haken[k] = t.checked; zeichneZahlen(); }
      else if (t.id === 'laenge') { neu.laenge = t.value; zeichneAuswahl(); }
      else if (t.id === 'woher') { neu.woher = t.value; zeichneAuswahl(); }
      else if (t.dataset.wer) { neu.ohne = t.checked ? neu.ohne.filter(x => x !== t.dataset.wer) : [...neu.ohne, t.dataset.wer]; zeichneAuswahl(); }
      else if (t.dataset.extra) { neu.extras = t.checked ? [...neu.extras, t.dataset.extra] : neu.extras.filter(x => x !== t.dataset.extra); zeichneAuswahl(); }
    });
    flaeche.addEventListener('input', e => {
      if (unterlage && ['uText', 'uName', 'uSuche'].includes(e.target.id)) { unterlage[e.target.id.slice(1).toLowerCase()] = e.target.value; return; }
      const [, v, feld] = /^([np])(Was|Bis|Wer)$/.exec(e.target.id) || [];
      if (feld) { (v === 'n' ? planNeu : planAuf)[feld.toLowerCase()] = e.target.value; return; }
      if (!neu || !['ort', 'von', 'bis', 'was'].includes(e.target.id)) return;
      neu[e.target.id] = e.target.value;
      if (['ort', 'was'].includes(e.target.id)) return zeichneAuswahl();
      const n = naechte(neu.von, neu.bis || neu.von), l = passendeLaenge(vorlagen(), n); // neues Datum schlägt die Länge neu vor
      if (n >= 0 && l) neu.laenge = l;
      zeichneAuswahl();
    });
    flaeche.addEventListener('submit', async e => {
      e.preventDefault();
      if (e.target.id === 'linkForm') return void unterlageDazu(alsUnterlage(unterlage));
      if (e.target.id === 'dateiForm') return sucheDateien();
      if (e.target.id === 'punktForm') return planSichern();
      if (e.target.id === 'planForm') {
        const p = { ...planNeu, was: planNeu.was.replace(/\s+/g, ' ').trim().replace(/:+$/, '') };
        if (!p.was) return;
        planNeu = { was: '', bis: '', wer: '' };
        if (!planDazu(p)) { planNeu = p; }
        zeichne(); return $('#nWas').focus();
      }
      if (e.target.id === 'listeForm') { const n = listenName($('#listeName').value); if (n) nimmDazu(n); }
      if (e.target.id === 'neuForm') { const t = $('#neu').value; $('#neu').value = ''; dazu(t); }
      if (e.target.id === 'zeitForm') {
        const z = lade(w), r = leseReisezeit($('#zeitIn').value, z.heute);
        if (!r) { meldung = 'Das habe ich nicht verstanden. Schreib es zum Beispiel so: 30.12. bis 5.1.'; $('#meldung').textContent = meldung; $('#meldung').hidden = false; return; }
        s.schreib('zeit:' + z.doc.id, r); ansicht = 'liste'; meldung = ''; zeichne();
      }
      if (e.target.id === 'neueReise') {
        const von = neu.von, bis = neu.bis || von, ort = neu.ort.trim(), zeit = von ? { von, bis } : null, jahr = (von || w.daten().heute).slice(0, 4);
        const was = neu.was.replace(/\s+/g, ' ').trim().replace(/:+$/, '');
        const fehler = !ort ? 'Wohin geht es?' : neu.bis && !von ? 'Trag bitte auch die Anreise ein.' : zeit && bis < von ? 'Die Abreise liegt vor der Anreise.' : '';
        $('#fehler').textContent = fehler;
        if (fehler) return;
        const lang = d => `${+d.slice(8, 10)}.${+d.slice(5, 7)}.${d.slice(0, 4)}`, basis = `Packliste ${ort} ${jahr}`, titel = von && dokumente.some(d => d.titel === basis) ? `Packliste ${ort} (${datum(von)}) ${jahr}` : basis; // zweites Mal im selben Jahr
        const knopf = e.target.querySelector('.btn'); knopf.disabled = true;
        try {
          const r = await w.skript({ art: 'anlegen', titel, absaetze: [...(zeit ? [von === bis ? `Tagesausflug am ${lang(von)}` : `${lang(von)} bis ${lang(bis)}`] : []), ...(was ? [was] : []), ...(zeit || was ? [''] : []), ...(auswahl().length ? absaetzeAus(auswahl()) : ['Gemeinsam:'])] });
          if (r.fehler && !r.id) { w.melde('Das hat nicht geklappt.'); knopf.disabled = false; return; }
          dokumente = [{ id: r.id, titel: r.titel || titel, geaendert: Date.now() }, ...dokumente.filter(d => d.id !== r.id)]; s.schreib('_dokumente', dokumente);
          if (!r.fehler) { if (zeit) s.schreib('zeit:' + r.id, zeit); if (neu.ohne.length) s.schreib('ohne:' + r.id, neu.ohne); }
          s.schreib('_gewaehlt', { id: r.id, tag: w.daten().heute });
          w.melde(r.fehler ? 'Diese Packliste gibt es schon, hier ist sie.' : 'Angelegt. Teile es jetzt im Dokument mit deiner Begleitung.');
          if (!w.ende.aborted) wechsle(r.id);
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
        : `<b>${w.esc(ziel(z.doc.titel))}</b> · ${z.reise.text}<div class="sub">${z.reise.phase === 'dort' ? 'Gute Zeit!' : weg ? `${wannKurz(weg.tag, z.heute)} mitnehmen: Liste „${w.esc(weg.liste)}“` : (n ? `Noch ${n} ${n === 1 ? 'Ding' : 'Dinge'} einzupacken` : 'Alles eingepackt') + (z.plan.offen.length ? ` · ${z.plan.offen.length} zu erledigen` : '') + (z.unterlagen.some(u => u.art === 'drive') && z.reise.tage <= 3 && !w.speicher.lies('offline:' + z.doc.id) ? ' · Unterlagen offline speichern' : '')}</div>`;
    };
    w.beiAenderung(zeichne);
    zeichne(); spaeter(w); // Rest von einem früheren Mal, falls die App zu früh beendet wurde
  },

  // ---------- Vorschau ----------
  skriptBeispiel: beispielSkript()
};

function beispielSkript() {
  const A = (text, durch = false) => ({ text, durch, titel: false, kasten: false }), H = text => ({ ...A(text), titel: true });
  const docs = { d1: { id: 'd1', titel: 'Packliste Seeland 2026', absaetze: [A('30.12. bis 5.1.'), A(''), A('Mia:'), A(''), A('2 Taschenlampen'), A('Kompass', true), A('Luftmatratze'), A(''), A('Alex:'), A(''), A('Drachen'), A('Fernglas'), A('Zahnbürste'), A('Frisbee', true), A('Karten zum Spielen'), A(''), A('Musterweg:'), A('Angel'), A('Schlitten'), A(''), A('Einkaufen:'), A(''), A('Brot'), A('Äpfel')] }, d2: { id: 'd2', titel: 'Packliste Bergdorf 2026', absaetze: [A('1.5.2026 bis 3.5.2026'), A('Alex:'), A('Wanderschuhe', true)] },
    d3: { id: 'd3', titel: 'Beispiel: Packlisten und Erkenntnisse', absaetze: [H('Erkenntnisse aus Reisen'), H('Bergdorf'), A('Immer eine Taschenlampe mitnehmen'), A('In Bergdorf hat sonntags alles zu'), H('Listen zum Kopieren'), H('Immer'), A('Mia:'), A('Ausweis'), A('Taschenlampe'), A('Alex:'), A('Ausweis'), H('Kurz: 1 bis 3 Nächte'), A('Mia:'), A('1 Pullover'), H('Eine Woche: 4 bis 8 Nächte'), A('Mia:'), A('2 Pullover'), A('Alex:'), A('Buch'), H('Planung'), A('Reise:'), A('Zugticket buchen'), A('Unterkunft anfragen'), A('Tagesausflug:'), A('Wetter ansehen'), H('Selbst kochen'), A('Gemeinsam:'), A('Topf'), H('Tagesausflug'), A('Gemeinsam:'), A('Brotzeit')] } };
  return a => {
    if (a.art === 'dokumente') return { dokumente: Object.values(docs).map((d, i) => ({ id: d.id, titel: d.titel, geaendert: Date.now() - i * 864e5 })) };
    if (a.art === 'anlegen') { docs.neu = { id: 'neu', titel: a.titel, absaetze: a.absaetze.map(t => A(t)) }; return { id: 'neu', titel: a.titel, url: 'https://docs.google.com/' }; }
    if (a.art === 'dateien') return { passt: a.worte.includes('Muster') ? [{ id: 'f', titel: 'Busticket Muster.pdf', art: 'application/pdf', url: 'https://drive.google.com/file/d/f/view?usp=drivesdk', um: 1.7e12 }] : [], neu: [{ id: 'g', titel: 'Foto.jpg', art: 'image/jpeg', url: 'https://drive.google.com/file/d/g/view', um: 1.7e12 }] };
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
