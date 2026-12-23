import { tagPlus } from '../../logik/aufgaben.js';
import { tagesplan } from '../../logik/tag.js';
import { beiseite, morgenSatz, schritte, wegeSatz } from './logik.js';
import { angebot, beiAngebot } from './runde.js';

const offen = w => schritte(new Date(), tagPlus(0), id => w.istAn(id) ? angebot(id) : '', w.speicher.lies('_gut'));
function morgen(w) {
  const d = w.daten(), m = tagPlus(1);
  return d.termine ? tagesplan(d.termine, m, { tag: d.tage?.[m], standards: d.standards, orte: d.orte }) : null;
}

export default {
  id: 'abendrunde', name: 'Abendrunde',
  kurz: 'Führt dich abends durch Aufräumen, Einpacken und Check-in und endet mit einem Blick auf morgen.',
  stil: 'stil.css', hosts: [],
  // Schließt David ein geöffnetes Experiment, läuft seite() neu und zeigt von selbst den nächsten Schritt.
  seite(flaeche, w) {
    function zeichne() {
      const l = offen(w), s = l[0], plan = s ? null : morgen(w);
      flaeche.innerHTML = s ? `<h2 class="gross schritt">${s.name}</h2><p class="was">${w.esc(s.text)}</p>
        <button type="button" class="btn breit" data-auf="${s.id}">Öffnen</button><button type="button" class="btn leise breit" data-gut="${s.id}">Reicht für heute</button>
        ${l.length > 1 ? `<p class="note danach">Danach: ${l.slice(1).map(x => x.name).join(', ')}</p>` : ''}`
        : `<p class="gross ende">${w.esc(morgenSatz(plan)) || 'Der Kalender ist noch nicht geladen.'}</p><p class="note">${wegeSatz(plan)}</p>`;
    }
    flaeche.addEventListener('click', e => {
      const b = e.target.closest('button');
      if (b?.dataset.auf) w.oeffnen(b.dataset.auf);
      if (b?.dataset.gut) { w.speicher.schreib('_gut', beiseite(w.speicher.lies('_gut'), tagPlus(0), b.dataset.gut)); zeichne(); }
    });
    w.beiAenderung(zeichne);
    beiAngebot(w, zeichne);
    zeichne();
  },
  /** Leer, solange nichts ansteht */
  karte(flaeche, w) {
    const zeichne = () => { const l = offen(w); flaeche.textContent = l.length ? `Noch offen: ${l.map(s => s.name).join(', ')}` : ''; };
    w.beiAenderung(zeichne);
    beiAngebot(w, zeichne);
    zeichne();
  }
};
