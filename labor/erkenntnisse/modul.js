// Eingabemaske für das, was ihr aus Reisen gelernt habt. Es landet im gemeinsamen Google-Dokument, aus dem später neue Listen und Pläne entstehen.
import { befehle, deute, istErkenntnisDokument, mitWartenden, reiseName, suche } from './logik.js';

const FRIST = 5000, NEU_LADEN = 600000, NEUE = '+';
export default {
  id: 'erkenntnisse',
  name: 'Erkenntnisse',
  kurz: 'Hält fest, was ihr aus einer Reise gelernt habt, als Grundlage für die nächsten Listen und Pläne.',
  stil: 'stil.css',
  hosts: [],
  skriptTeil: 'urlaub', // liest und schreibt Dokumente über den Skript-Teil der Packliste
  seite(flaeche, w) {
    const s = w.speicher, $ = q => flaeche.querySelector(q);
    const warten = () => s.lies('_warten', []), stand = () => s.lies('_stand');
    let meldung = '', geschrieben = '', bearbeitet = null, gewaehlt = false, gezeigt = [], laedt = false, zuletzt = 0, uhr;
    flaeche.innerHTML = `<form id="neu" class="karte" autocomplete="off"><label for="text">Was wollt ihr beim nächsten Mal anders machen?</label><textarea id="text" rows="2" maxlength="200" placeholder="z. B. Immer eine Taschenlampe mitnehmen"></textarea>
      <label for="reise">Aus welcher Reise?</label><select id="reise"></select><input id="name" maxlength="39" placeholder="z. B. Seeland, August 2027" aria-label="Name der neuen Reise" hidden><p class="meldung" id="fehler" role="alert" hidden></p><div class="knoepfe"><button class="btn">Festhalten</button></div></form>
      <p class="meldung" id="meldung" role="status"></p><p class="note" id="stand" role="status"></p><label for="suche">Alten Eintrag nachlesen oder ändern</label><input id="suche" type="search" placeholder="z. B. Lampe oder Seeland" maxlength="100"><div id="treffer"></div><p class="note"><a id="dokument" target="_blank" rel="noopener" hidden>Alle Erkenntnisse im Dokument ansehen</a></p>`;

    async function hole() {
      if (laedt) return;
      laedt = true; zuletzt = Date.now();
      try {
        let id = stand()?.id;
        if (!id) {
          const r = await w.skript({ art: 'dokumente' });
          if (!r?.dokumente) throw new Error('alt');
          id = r.dokumente.find(d => istErkenntnisDokument(d.titel))?.id;
          if (!id) { meldung = 'Das Dokument mit euren Erkenntnissen finde ich nicht. Sein Titel muss „Packlisten“ und „Erkenntnisse“ enthalten.'; return; }
        }
        let r = await lies(id);
        const faellig = warten().filter(b => b.ab <= Date.now());
        if (r && faellig.length) {
          const g = deute(r.absaetze);
          if (!g.abschnitt) { meldung = 'Im Dokument fehlt die Überschrift „Erkenntnisse“. Deine neuen Punkte bleiben so lange hier gemerkt.'; return; }
          r = await lies(id, befehle(g, faellig));
          if (r) { s.schreib('_warten', warten().filter(b => !r.ergebnisse?.[b.uuid])); geschrieben = 'Steht jetzt im Dokument.'; }
        }
        if (r) meldung = '';
      } catch { meldung = stand() ? 'Kein Kontakt zum Dokument. Neues wird hier gemerkt und später übertragen.' : 'Kein Kontakt zum Google-Skript. Neues wird hier gemerkt und später übertragen.'; } finally {
        laedt = false;
        if (!w.ende.aborted) { zeichne(); planen(); }
      }
    }
    async function lies(id, liste = []) {
      const r = await w.skript({ art: 'lesen', id, befehle: liste });
      if (r?.fehler === 'unbekannt') { s.loesche('_stand'); meldung = 'Das Dokument ist nicht mehr da. Ich suche beim nächsten Öffnen neu.'; return null; }
      if (r?.fehler) { meldung = 'Das Dokument ist gerade beschäftigt. Ich versuche es gleich noch einmal.'; return null; }
      if (!r?.absaetze) throw new Error('alt');
      s.schreib('_stand', { id: r.id, url: r.url, absaetze: r.absaetze });
      return r;
    }
    function planen() {
      clearTimeout(uhr);
      const l = warten().map(b => b.ab - Date.now());
      if (l.length) uhr = setTimeout(hole, Math.min(...l.map(x => x > 0 ? x + 50 : 30000))); // Überfälliges kam nicht an: in Ruhe noch einmal
    }

    function zeichne() {
      const reisen = mitWartenden(deute(stand()?.absaetze), warten()), wahl = $('#reise').value, url = stand()?.url || '';
      $('#reise').innerHTML = reisen.map(r => `<option value="${w.esc(r.name)}">${w.esc(r.name)}</option>`).join('') + `<option value="${NEUE}">Andere Reise …</option>`;
      if (wahl && (wahl === NEUE ? gewaehlt : reisen.some(r => r.name === wahl))) $('#reise').value = wahl;
      $('#name').hidden = $('#reise').value !== NEUE;
      $('#meldung').textContent = meldung; $('#meldung').hidden = !meldung;
      // Davids Wunsch: hier eintragen, Altes nur über die Suche.
      const l = warten().filter(b => b.text);
      $('#stand').textContent = l.length ? `Wird noch ins Dokument übertragen: ${l.map(b => `„${b.text}“`).join(', ')}` : geschrieben;
      $('#dokument').hidden = !/^https:\/\/docs\.google\.com\//.test(url);
      if (!$('#dokument').hidden) $('#dokument').href = url;
      zeichneTreffer();
    }

    function zeichneTreffer() {
      if (bearbeitet) return; // angefangene Änderung nicht überschreiben
      const frage = $('#suche').value.trim();
      gezeigt = suche(mitWartenden(deute(stand()?.absaetze), warten()), frage).slice(0, 30);
      $('#treffer').innerHTML = !frage ? '' : gezeigt.length ? `<ul class="list">${gezeigt.map(({ reise, punkt }, i) => `<li data-i="${i}"><div class="eintrag"><span>${w.esc(punkt.text)}<span class="sub">${w.esc(reise)}${punkt.wartet ? ' · wird übertragen' : ''}</span></span>${punkt.wartet ? '' : '<button type="button" class="btn leise" data-a="aendern">Ändern</button>'}</div></li>`).join('')}</ul>` : '<p class="note">Dazu gibt es nichts.</p>';
    }
    function merke(b, text) {
      const uuid = crypto.randomUUID();
      geschrieben = '';
      s.schreib('_warten', [...warten(), { uuid, kopf: crypto.randomUUID(), ...b, ab: Date.now() + FRIST }]);
      zeichne(); planen();
      w.melde(text, () => { s.schreib('_warten', warten().filter(x => x.uuid !== uuid)); if (!w.ende.aborted) zeichne(); });
    }
    flaeche.addEventListener('input', e => { if (e.target.id === 'suche') { bearbeitet = null; zeichneTreffer(); } });
    flaeche.addEventListener('click', e => {
      const a = e.target.closest('[data-a]')?.dataset.a;
      if (a === 'aendern') {
        const li = e.target.closest('li');
        bearbeitet = null; const i = +li.dataset.i; bearbeitet = gezeigt[i];
        for (const k of flaeche.querySelectorAll('[data-a=aendern]')) k.disabled = true;
        li.innerHTML = `<form id="aendern" autocomplete="off"><textarea id="neuerText" rows="2" maxlength="200" aria-label="Eintrag ändern">${w.esc(bearbeitet.punkt.text)}</textarea><div class="knoepfe"><button class="btn">Sichern</button><button type="button" class="btn leise" data-a="lassen">Abbrechen</button><button type="button" class="btn leise" data-a="loeschen">Löschen</button></div></form>`;
        $('#neuerText').focus();
      }
      if (a === 'lassen') { bearbeitet = null; zeichneTreffer(); }
      if (a === 'loeschen') { const { punkt, reise } = bearbeitet; bearbeitet = null; merke({ reise, alt: { roh: punkt.roh, nr: punkt.nr, liste: punkt.liste } }, 'Gelöscht'); }
    });
    flaeche.addEventListener('change', e => { if (e.target.id === 'reise') { gewaehlt = true; $('#name').hidden = e.target.value !== NEUE; if (!$('#name').hidden) $('#name').focus(); } });
    flaeche.addEventListener('submit', e => {
      e.preventDefault();
      if (e.target.id === 'aendern') {
        const neu = $('#neuerText').value.replace(/\s+/g, ' ').trim().replace(/:$/, ''), { punkt, reise } = bearbeitet;
        if (!neu) return;
        bearbeitet = null;
        if (neu === punkt.text) return zeichneTreffer();
        return merke({ reise, text: neu, alt: { roh: punkt.roh, nr: punkt.nr, liste: punkt.liste } }, 'Geändert');
      }
      const text = $('#text').value.replace(/\s+/g, ' ').trim().replace(/:$/, ''), reise = $('#reise').value === NEUE ? reiseName($('#name').value) : $('#reise').value;
      const fehler = !text ? 'Schreib erst auf, was ihr gelernt habt.' : !reise ? 'Wie heißt die Reise?' : '';
      $('#fehler').textContent = fehler; $('#fehler').hidden = !fehler;
      if (fehler) return;
      $('#text').value = $('#name').value = '';
      merke({ reise, text }, 'Festgehalten');
      $('#reise').value = reise; $('#name').hidden = true;
    });
    // App wird weggelegt: nicht erst auf die Frist warten, sonst fehlt es im Dokument bis zum nächsten Öffnen.
    document.addEventListener('visibilitychange', () => { if (document.hidden && warten().length) { s.schreib('_warten', warten().map(b => ({ ...b, ab: Math.min(b.ab, Date.now()) }))); hole(); } }, { signal: w.ende });
    w.beiAenderung(() => { zeichne(); if (w.sichtbar() && Date.now() - zuletzt > NEU_LADEN) hole(); });
    zeichne(); hole();
    return () => clearTimeout(uhr);
  },
  skriptBeispiel: beispielSkript()
};
function beispielSkript() {
  const T = text => ({ text, titel: true }), A = text => ({ text, titel: false });
  const absaetze = [T('Urlaub: Listen und Erkenntnisse'), A('Für Mia und Alex.'), T('Erkenntnisse aus vergangenen Urlauben'), A('Neue Reisen kommen hier darunter.'), T('Seeland, August 2026'), A('Immer eine Taschenlampe mitnehmen.'), A('Vor der Abfahrt nachsehen, ob der Laden am Ort offen hat.'), T('Bergdorf, Mai 2026'), A('Zwei Nächte sind zu kurz.'), T('Listen zum Kopieren'), T('Immer'), A('Mia:'), A('Ladekabel')];
  return a => {
    if (a.art === 'dokumente') return { dokumente: [{ id: 'p', titel: 'Packliste Seeland' }, { id: 'e', titel: 'Urlaub – Packlisten und Erkenntnisse' }] };
    const ergebnisse = {};
    for (const b of a.befehle || []) {
      if (b.art === 'haken') { const x = absaetze.find(y => y.text === b.roh); if (x) x.durch = true; ergebnisse[b.uuid] = 'ok'; continue; }
      let i = absaetze.findIndex(x => x.text === b.titel);
      while (absaetze[i + 1] && !absaetze[i + 1].titel && !/:$/.test(absaetze[i + 1].text)) i++;
      absaetze.splice(i + 1, 0, A(b.text)); ergebnisse[b.uuid] = 'ok';
    }
    return { id: a.id, titel: 'x', url: 'https://docs.google.com/document/d/beispiel', absaetze, ergebnisse };
  };
}
