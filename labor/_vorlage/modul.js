// Vorlage für ein Experiment: Ordner kopieren, umbenennen, id anpassen.
import { offeneHeute } from './logik.js';

export default {
  id: 'vorlage',                       // = Ordnername, nur a–z, 0–9 und -
  name: 'Vorlage',                     // höchstens 20 Zeichen
  kurz: 'Zeigt, wie ein Experiment aufgebaut ist.', // ein Satz, was es David bringt
  stil: 'stil.css',                    // weglassen, wenn der Grundstil reicht
  hosts: [],                           // fremde Adressen, z. B. ['https://api.open-meteo.com']

  /** Ganze Seite. flaeche ist ein leeres Element, w das Werkzeug. Darf eine Aufräumfunktion zurückgeben. */
  seite(flaeche, w) {
    const zeichne = () => {
      const offen = offeneHeute(w.daten());
      flaeche.innerHTML = `<div class="karte"><div class="gross">${offen.length}</div>offen für heute</div>
        <ul class="list">${offen.map(a => `<li>${w.esc(a.inhalt)}</li>`).join('')}</ul>
        <button class="btn" type="button">Gezählt: ${w.speicher.lies('zahl', 0)}</button>`;
    };
    flaeche.addEventListener('click', e => {
      if (!e.target.closest('button')) return;
      w.speicher.schreib('zahl', w.speicher.lies('zahl', 0) + 1);
      zeichne();
    });
    w.beiAenderung(zeichne);
    zeichne();
  },

  /** Freiwillig: kleine Karte unten auf „Heute“. Höchstens etwa 3 Zeilen, kein eigener Takt unter 30 s. */
  karte(flaeche, w) {
    const zeichne = () => { flaeche.innerHTML = `<b>${offeneHeute(w.daten()).length}</b> offen für heute`; };
    w.beiAenderung(zeichne);
    zeichne();
  }
};
