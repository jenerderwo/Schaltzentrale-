import { ersetzt, lange, lese, nachfrage, satz, suche } from './logik.js';
import { vorWieLange } from './tage.js';

const NAMEN = { verliehen: 'Verliehen', geliehen: 'Geliehen', ort: 'Ort', notiz: 'Notiz' };
export default {
  id: 'merken',
  name: 'Wo ist was?',
  kurz: 'Merkt sich in einem Satz, wo etwas liegt und wer was geliehen hat, und findet es wieder.',
  stil: 'stil.css',
  hosts: [],
  seite(flaeche, w) {
    const s = w.speicher, $ = q => flaeche.querySelector(q), heute = () => w.daten().heute;
    const alle = () => s.namen().filter(n => n.startsWith('m-')).map(n => s.lies(n)).filter(Boolean);
    let offen = '';
    flaeche.innerHTML = `<form autocomplete="off"><label for="satz">Merken oder suchen</label><div class="reihe"><input id="satz" maxlength="300" enterkeyhint="done" placeholder="Reisepass liegt in der blauen Kiste"><button class="btn" disabled>Merken</button></div><p class="note" id="deutung"></p></form><div id="liste"></div>`;
    const taste = $('.btn'), feld = $('#satz');
    const istFrage = t => /\?\s*$|^(wo|wer|was) /i.test(t);
    function zeichne() {
      const t = feld.value.trim(), neu = t && !istFrage(t) ? lese(t) : null, da = suche(alle(), t), hoch = t ? [] : lange(alle(), heute()).filter(e => !(e.gefragt > e.seit)).slice(0, 1);
      taste.disabled = !neu;
      $('#deutung').textContent = !neu ? '' : neu.art === 'notiz' ? '→ Notiz' : `→ ${NAMEN[neu.art]}: ${satz(neu)}${ersetzt(alle(), neu) ? ' (ersetzt den alten Eintrag)' : ''}`;
      $('#liste').innerHTML = `${hoch.map(e => `<div class="karte ruhig" data-id="${w.esc(e.id)}"><b>${w.esc(satz(e))}</b><p class="sub">${w.esc(vorWieLange(e.seit, heute()))} gemerkt.</p><div class="knoepfe"><button type="button" class="btn leise" data-a="aufgabe">Als Aufgabe für morgen</button><button type="button" class="btn leise" data-a="weg">Ist zurück</button></div></div>`).join('')}
        ${t && da.length ? '<h3>Gefunden</h3>' : ''}<ul class="list">${da.map(e => `<li data-id="${w.esc(e.id)}"><button type="button" class="eintrag" aria-expanded="${offen === e.id}"><b>${w.esc(e.ding)}</b><span class="${e.art}">${w.esc({ verliehen: `hat ${e.wer}`, geliehen: `gehört ${e.wer}`, ort: e.wo }[e.art] || '')}</span></button>${offen === e.id ? `<p class="sub">„${w.esc(e.text)}“, ${w.esc(vorWieLange(e.seit, heute()))}</p><div class="knoepfe"><button type="button" class="btn leise" data-a="weg">${['verliehen', 'geliehen'].includes(e.art) ? 'Ist zurück' : 'Vergessen'}</button></div>` : ''}</li>`).join('')}</ul>
        ${da.length ? '' : `<p class="note">${t ? istFrage(t) ? 'Dazu habe ich mir nichts gemerkt.' : '' : 'Schreib einen Satz, zum Beispiel „Bohrer an Alex verliehen“ oder „Reisepass liegt in der blauen Kiste“. Später tippst du nur „Reisepass“.'}</p>`}`;
    }
    flaeche.addEventListener('input', () => { offen = ''; zeichne(); });
    flaeche.addEventListener('submit', e => {
      e.preventDefault();
      const neu = lese(feld.value); if (!neu || istFrage(feld.value.trim())) return;
      const alt = ersetzt(alle(), neu), id = alt?.id || Date.now().toString(36) + 'm', name = 'm-' + id;
      s.schreib(name, { ...neu, id, seit: heute() }); feld.value = ''; zeichne();
      w.melde(`Gemerkt: ${satz(neu)}`, () => { alt ? s.schreib(name, alt) : s.loesche(name); if (!w.ende.aborted) zeichne(); });
    });
    flaeche.addEventListener('click', e => {
      const b = e.target.closest('#liste button'), id = b?.closest('[data-id]')?.dataset.id; if (!id) return;
      const x = s.lies('m-' + id);
      if (b.dataset.a === 'weg') { s.loesche('m-' + id); offen = ''; zeichne(); return w.melde(`„${x.ding}“ gelöscht`, () => { s.schreib('m-' + id, x); if (!w.ende.aborted) zeichne(); }); }
      if (b.dataset.a === 'aufgabe') { const d = new Date(heute() + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + 1); const m = d.toISOString().slice(0, 10); s.schreib('m-' + id, { ...x, gefragt: heute() }); w.aufgabe.neu({ inhalt: nachfrage(x), dueString: m, faellig: m }); return zeichne(); }
      offen = offen === id ? '' : id; zeichne();
    });
    w.beiAenderung(zeichne);
    zeichne();
  }
};
