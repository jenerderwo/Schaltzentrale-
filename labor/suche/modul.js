import { dueString, parse } from '../../logik/parse.js';
import { neueFaelligkeit, tagPlus, wannText } from '../../logik/aufgaben.js';
import { suche, unterwegs, verzeichnis } from './logik.js';

const ART = { aufgabe: 'Aufgabe', termin: 'Termin', kachel: 'Öffnen', hinweis: 'Hinweis', song: 'Song' };

export default {
  id: 'suche', name: 'Suche',
  kurz: 'Findet Aufgaben, Termine, Kacheln und Songs, auch mit Tippfehler.',
  stil: 'stil.css', hosts: [],
  seite(flaeche, w) {
    let offen = '';
    flaeche.innerHTML = `<input type="search" enterkeyhint="search" autocomplete="off" placeholder="z. B. Freitag, Zahnarzt, Kalender" aria-label="Suchen">
      <div class="treffer" aria-live="polite"></div>`;
    const feld = flaeche.querySelector('input'), ziel = flaeche.querySelector('.treffer');
    const zeile = e => {
      const kopf = `<span><b>${w.esc(e.titel)}</b>${e.sub ? `<span class="sub">${w.esc(e.sub)}</span>` : ''}</span><span class="art">${ART[e.art]}</span>`;
      if (e.art === 'kachel' || e.art === 'song') return `<li><a class="zeile" href="${w.esc(e.ziel)}" target="_blank" rel="noopener">${kopf}</a></li>`;
      if (e.art !== 'aufgabe' || e.wartet) return `<li><div class="zeile">${kopf}</div></li>`;
      return `<li data-id="${w.esc(e.ziel)}"><button type="button" class="zeile" aria-expanded="${offen === e.ziel}">${kopf}</button>${offen === e.ziel ? '<div class="knoepfe"><button type="button" class="btn leise" data-tun="erledigt">Erledigt</button><button type="button" class="btn leise" data-tun="1">Morgen</button><button type="button" class="btn leise" data-tun="7">In einer Woche</button></div>' : ''}</li>`;
    };
    function zeichne() {
      const frage = feld.value.trim(), jetzt = new Date();
      if (!frage) { ziel.innerHTML = '<p class="note">Du kannst auch nach Tagen suchen, zum Beispiel „morgen“, „überfällig“ oder „24.12.“.</p>'; return; }
      const r = suche(verzeichnis(w.daten(), jetzt), frage), neu = parse(frage, jetzt);
      ziel.innerHTML = (r.length ? `<ul class="list">${r.map(zeile).join('')}</ul>` : '<p class="note">Nichts gefunden.</p>')
        + (neu.titel && !unterwegs(w.daten().aufgaben, neu.titel) ? `<button type="button" class="btn leise breit neu" data-tun="neu"><span>Als Aufgabe anlegen: <b>${w.esc(neu.titel)}</b> · ${w.esc(wannText(neu, jetzt))}</span></button>` : '');
    }
    feld.addEventListener('input', () => { offen = ''; zeichne(); });
    flaeche.addEventListener('click', e => {
      const b = e.target.closest('button');
      if (!b) return;
      const id = b.closest('li')?.dataset.id, tun = b.dataset.tun;
      if (tun === 'neu') {
        const r = parse(feld.value, new Date());
        w.aufgabe.neu({ inhalt: r.titel, dueString: dueString(r), faellig: r.datum ? neueFaelligkeit('', r.datum, r.zeit) : '', serie: !!r.serie });
        feld.value = '';
      } else if (tun) {
        const t = w.daten().aufgaben.find(x => x.id === id);
        offen = '';
        if (t && tun === 'erledigt') w.aufgabe.erledigt(t);
        else if (t) w.aufgabe.verschieben(t, neueFaelligkeit(t.faellig, tagPlus(+tun)));
      } else offen = offen === id ? '' : id;
      zeichne();
    });
    w.beiAenderung(zeichne);
    zeichne();
    feld.focus();
  }
};
