import { parse } from '../../logik/parse.js';
import { kurzDatum, neueFaelligkeit, wannText } from '../../logik/aufgaben.js';
import { biete } from '../abendrunde/runde.js';
import { ABEND_AB, alter, liegtAn, ziele } from './logik.js';

export default {
  id: 'aufraeumen', name: 'Aufräumen',
  kurz: 'Geht liegen gebliebene Aufgaben einzeln mit dir durch.',
  stil: 'stil.css', hosts: [],
  seite(flaeche, w) {
    const spaeter = new Set(), gesehen = new Set();
    let datumOffen = false, bei = '', ruheBis = 0;
    // Die Reihe entsteht jedes Mal neu aus den Aufgaben: „Rückgängig“ bringt eine Aufgabe von selbst zurück.
    const reihe = () => liegtAn(w.daten().aufgaben, new Date()).filter(t => !spaeter.has(t.id));
    function zeichne() {
      const jetzt = new Date(), l = reihe(), t = l[0];
      l.forEach(x => gesehen.add(x.id));
      const alle = gesehen.size, fertig = alle - l.length;
      if (!t) {
        flaeche.innerHTML = `<div class="ende"><div class="gross">${alle ? 'Alles geklärt' : 'Nichts liegt herum'}</div><p class="sub">${spaeter.size ? `${spaeter.size === 1 ? 'Eine Aufgabe hast' : spaeter.size + ' Aufgaben hast'} du übersprungen.` : 'Es gibt nichts Überfälliges und nichts ohne Datum.'}</p><div class="knoepfe">${spaeter.size ? '<button type="button" class="btn leise" data-tun="nochmal">Übersprungene zeigen</button>' : ''}<button type="button" class="btn" data-tun="zu">Fertig</button></div></div>`;
        return;
      }
      if (bei === t.id && datumOffen && flaeche.querySelector('form')) return; // beim Tippen nicht stören
      if (bei !== t.id) datumOffen = false;
      if (bei !== t.id) ruheBis = Date.now() + 400; // ein Doppeltipp soll nicht schon die nächste Aufgabe treffen
      bei = t.id;
      flaeche.innerHTML = `<div class="stand"><span class="sub">${fertig + 1} von ${alle}</span><div class="bahn"><div></div></div></div>
        <div class="karte aufgabe"><div class="gross">${w.esc(t.inhalt)}</div><p class="sub">${[alter(t, jetzt), t.serie ? 'wiederkehrend' : ''].filter(Boolean).join(' · ')}</p>${t.notiz ? `<p class="sub">${w.esc(t.notiz)}</p>` : ''}</div>
        <button type="button" class="btn breit" data-tun="erledigt">Erledigt</button>
        <h3>Oder auf einen neuen Tag</h3>
        <div class="ziele">${ziele(t, w.daten().aufgaben, jetzt).map(z => `<button type="button" class="btn leise" data-tag="${z.datum}"><span>${w.esc(z.text)}<span class="sub">${w.esc(z.grund)}</span></span></button>`).join('')}</div>
        ${datumOffen ? '<form><input enterkeyhint="done" autocomplete="off" aria-label="Anderes Datum" placeholder="z. B. Freitag 15 Uhr"><button class="btn" disabled>Setzen</button><p class="sub"></p></form>' : ''}
        <div class="knoepfe zwei">${datumOffen ? '' : '<button type="button" class="btn leise" data-tun="datum">Anderes Datum</button>'}<button type="button" class="btn leise" data-tun="skip">Überspringen</button></div>`;
      flaeche.querySelector('.bahn div').style.width = fertig / alle * 100 + '%';
      if (datumOffen) flaeche.querySelector('input').focus();
    }
    const setzen = (t, datum, zeit) => { datumOffen = false; bei = ''; w.aufgabe.verschieben(t, neueFaelligkeit(t.faellig, datum, zeit), `„${t.inhalt}“ → ${kurzDatum(datum)}`); };
    flaeche.addEventListener('click', e => {
      const b = e.target.closest('button'), tun = b?.dataset.tun, t = reihe()[0];
      if (Date.now() < ruheBis) return;
      if (b?.dataset.tag && t) return setzen(t, b.dataset.tag);
      if (tun === 'erledigt' && t) { bei = ''; return w.aufgabe.erledigt(t); }
      if (tun === 'skip' && t) { spaeter.add(t.id); bei = ''; }
      else if (tun === 'datum') { datumOffen = true; }
      else if (tun === 'nochmal') spaeter.clear();
      else if (tun === 'zu') return w.schliessen();
      else return;
      zeichne();
    });
    flaeche.addEventListener('input', e => {
      const r = parse(e.target.value, new Date());
      flaeche.querySelector('form .btn').disabled = !r.datum || !!r.titel;
      flaeche.querySelector('form .sub').textContent = r.datum ? r.titel ? `Nicht erkannt: „${r.titel}“` : '→ ' + wannText(r, new Date()) : e.target.value.trim() ? 'Kein Datum erkannt' : '';
    });
    flaeche.addEventListener('submit', e => {
      e.preventDefault();
      const r = parse(flaeche.querySelector('form input').value, new Date()), t = reihe()[0];
      if (r.datum && !r.titel && t) setzen(t, r.datum, r.zeit);
    });
    w.beiAenderung(zeichne);
    zeichne();
  },
  /** Erst abends und wenn es sich lohnt */
  karte(flaeche, w) {
    const text = () => { const jetzt = new Date(), n = liegtAn(w.daten().aufgaben, jetzt).length; return n >= 3 && jetzt.getHours() >= ABEND_AB ? `${n} Aufgaben warten auf eine Entscheidung.` : ''; };
    const zeichne = () => { flaeche.textContent = w.istAn('abendrunde') ? '' : text(); };
    biete(w, text);
    w.beiAenderung(zeichne);
    zeichne();
  }
};
