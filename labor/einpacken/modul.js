import { tagPlus } from '../../logik/aufgaben.js';
import { tagesplan } from '../../logik/tag.js';
import { biete } from '../abendrunde/runde.js';
import { geradeDran, haken, istGepackt, ohneRegel, packliste, regelnAus, tagJetzt } from './logik.js';

const liste = (w, tag) => packliste(regelnAus(w.speicher.lies('regeln', '')), w.daten().termine, tag);
const dran = w => {
  const d = w.daten(), h = w.speicher.lies('haken'), t = tagPlus(0);
  return geradeDran(regelnAus(w.speicher.lies('regeln', '')), d.termine, d.termine ? tagesplan(d.termine, t, { tag: d.tage?.[t], standards: d.standards, orte: d.orte }).zeilen : [], new Date(), (tag, ding) => !istGepackt(h, tag, ding));
};
const wann = tag => tag === tagPlus(0) ? 'heute' : 'morgen';

export default {
  id: 'einpacken', name: 'Einpacken',
  kurz: 'Sagt dir abends und vor dem Losgehen, was du mitnehmen musst.',
  stil: 'stil.css', hosts: [],
  seite(flaeche, w) {
    let tag = dran(w)?.tag || tagJetzt(new Date());
    flaeche.innerHTML = `<div class="wahl"><button type="button" class="btn leise" data-tag="0">Heute</button><button type="button" class="btn leise" data-tag="1">Morgen</button></div><div class="packen"></div>
      <h2>Was gehört wozu?</h2>
      <p class="note">Eine Zeile je Anlass: ein Wort aus Titel oder Ort des Termins, Doppelpunkt, dann die Dinge. „immer“ gilt jeden Tag.</p>
      <textarea rows="6" spellcheck="false" aria-label="Regeln" placeholder="Probe: Gitarre, Kabel, Stimmgerät&#10;Schule: Laptop, Ladekabel&#10;immer: Schlüssel"></textarea>
      <div class="vorschlaege"></div>
      <button type="button" class="btn leise" data-tun="kopieren">Regeln kopieren</button>`;
    const $ = s => flaeche.querySelector(s), feld = $('textarea');
    feld.value = w.speicher.lies('regeln', '');
    function zeichne() {
      for (const b of flaeche.querySelectorAll('[data-tag]')) b.setAttribute('aria-pressed', tagPlus(+b.dataset.tag) === tag);
      const l = liste(w, tag), h = w.speicher.lies('haken'), rest = l.filter(x => !istGepackt(h, tag, x.ding)).length;
      $('.packen').innerHTML = !w.daten().termine ? '<p class="note">Der Kalender ist noch nicht geladen.</p>'
        : l.length ? `<p class="gross">${rest ? `Noch ${rest} von ${l.length}` : 'Alles eingepackt'}</p><ul class="list">${l.map(x => { const da = istGepackt(h, tag, x.ding); return `<li${da ? ' class="da"' : ''}><label><input type="checkbox" data-ding="${w.esc(x.ding)}"${da ? ' checked' : ''}><span><b>${w.esc(x.ding)}</b><span class="sub">${w.esc(x.wofuer.join(', ') || 'jeden Tag')}</span></span></label></li>`; }).join('')}</ul>${rest > 1 ? '<button type="button" class="btn breit" data-tun="alles">Alles eingepackt</button>' : ''}`
          : `<p class="note">${feld.value.trim() ? `Für ${wann(tag)} musst du nach deinen Regeln nichts einpacken.` : 'Schreib unten auf, was du wofür brauchst. Dann steht es hier am richtigen Tag.'}</p>`;
      const v = ohneRegel(regelnAus(feld.value), w.daten().termine);
      $('.vorschlaege').innerHTML = v.length ? `<p class="note">Steht im Kalender und hat noch keine Zeile:</p><div class="knoepfe">${v.map(x => `<button type="button" class="btn leise" data-neu="${w.esc(x)}">${w.esc(x)}</button>`).join('')}</div>` : '';
    }
    feld.addEventListener('input', () => { w.speicher.schreib('regeln', feld.value.slice(0, 20000)); zeichne(); });
    flaeche.addEventListener('change', e => {
      const ding = e.target.dataset.ding;
      if (!ding) return;
      w.speicher.schreib('haken', haken(w.speicher.lies('haken'), tag, ding));
      zeichne();
      flaeche.querySelector(`[data-ding="${CSS.escape(ding)}"]`)?.focus({ preventScroll: true });
    });
    flaeche.addEventListener('click', async e => {
      const b = e.target.closest('button');
      if (!b) return;
      if (b.dataset.tag) { tag = tagPlus(+b.dataset.tag); zeichne(); }
      if (b.dataset.tun === 'alles') {
        const h = w.speicher.lies('haken');
        w.speicher.schreib('haken', liste(w, tag).filter(x => !istGepackt(h, tag, x.ding)).reduce((g, x) => haken(g, tag, x.ding), h));
        zeichne();
      }
      if (b.dataset.neu) { feld.value = (feld.value.trimEnd() + `\n${b.dataset.neu.replace(/:/g, ' ')}: `).trimStart(); feld.focus(); feld.setSelectionRange(feld.value.length, feld.value.length); }
      if (b.dataset.tun === 'kopieren') try { await navigator.clipboard.writeText(feld.value); w.melde('Regeln kopiert'); } catch { feld.select(); w.melde('Bitte den markierten Text kopieren.'); }
    });
    w.beiAenderung(() => { if (!flaeche.querySelector('textarea:focus')) feld.value = w.speicher.lies('regeln', ''); zeichne(); }); // kann vom anderen Gerät kommen
    zeichne();
  },
  /** Leer, solange nichts zu packen ist */
  karte(flaeche, w) {
    const zeichne = () => {
      const d = dran(w), offen = d?.dinge || [];
      if (d?.tag === tagPlus(1) && w.istAn('abendrunde')) { flaeche.textContent = ''; return; }
      flaeche.innerHTML = !w.speicher.lies('regeln') ? 'Antippen und aufschreiben, was du wofür brauchst.' : d ? `Für ${wann(d.tag)}: <b>${offen.slice(0, 5).map(x => w.esc(x.ding)).join(', ')}</b>${offen.length > 5 ? ` und ${offen.length - 5} mehr` : ''}` : '';
    };
    // Nur das für morgen gehört in die Abendrunde. Vor dem Losgehen meldet sich die eigene Karte.
    biete(w, () => { const d = dran(w); return d?.tag === tagPlus(1) ? `Für morgen: ${d.dinge.map(x => x.ding).join(', ')}` : ''; });
    w.beiAenderung(zeichne);
    zeichne();
  }
};
