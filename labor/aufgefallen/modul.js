import { pruefe, REGELN } from './logik.js';
import { tagPlus } from '../../logik/aufgaben.js';

const RUHT = 14; // Tage, nach denen ausgeblendete Funde vergessen werden
const funde = (w, mitApp) => {
  const d = new Date(), daten = w.daten();
  return pruefe({ ...daten, heute: daten.heute || tagPlus(0) }, {
    jetzt: d.getHours() * 60 + d.getMinutes(), alter: daten.zeit ? Math.floor((d - daten.zeit) / 60000) : null,
    aus: w.speicher.lies('aus', []), weg: Object.keys(w.speicher.lies('weg', {}))
  }).filter(x => mitApp || !x.app);
};

export default {
  id: 'aufgefallen',
  name: 'Aufgefallen',
  kurz: 'Prüft heute und morgen auf Fehler und Engstellen, zum Beispiel eine Abfahrt nach Terminbeginn.',
  stil: 'stil.css',
  hosts: [],
  // Ein Tag, an dem einiges schiefgeht
  beispiel: (() => {
    const h = tagPlus(0), m = tagPlus(1), t = (id, titel, tag, von, bis, mehr) => ({ id, kalender: 0, titel, beginn: `${tag}T${von}`, ende: `${tag}T${bis}`, ganztags: false, ort: '', text: '', farbe: '', ...mehr });
    return {
      termine: [
        t('b1', 'Besprechung', h, '19:00', '22:00', { ort: 'Rathaus', text: '[Weg] ab 18:50 · 30 Min' }), t('b2', 'Chorprobe', h, '21:00', '23:30', { ort: 'Gemeindehaus' }),
        t('b3', 'Frühschicht', m, '06:30', '08:00', { ort: 'Bahnhof', text: '[Weg] ab 6:00 · 25 Min' }), t('b4', 'Fällt aus: Zahnarzt', m, '11:00', '11:30', { ort: 'Praxis' }),
        t('b5', 'Fahrt von Nordplatz nach Südtor', m, '10:10', '10:45', { text: '10:10 von Nordplatz Bus 14 Richtung Markt -> 10:20 Markt\n10:22 von Markt Stadtbahn 4 Richtung Hafen -> 10:45 Südtor' })
      ],
      aufgaben: [{ id: 'a1', inhalt: 'Alex anrufen', faellig: h + 'T19:30', notiz: '', serie: false }]
    };
  })(),

  seite(flaeche, w) {
    let auf = false;
    const zeichne = () => {
      const alle = funde(w, true), aus = w.speicher.lies('aus', []), versteckt = Object.keys(w.speicher.lies('weg', {})).length;
      const block = (titel, l) => l.length ? `<h2>${titel}</h2><ul class="funde">${l.map(x => `<li class="karte${x.schwere === 3 ? ' wichtig' : ''}"><p>${w.esc(x.text)}</p><button type="button" class="klein" data-weg="${w.esc(x.key)}">Ausblenden</button></li>`).join('')}</ul>` : '';
      flaeche.innerHTML = (alle.length ? block('Heute', alle.filter(x => x.tag === 'heute')) + block('Morgen', alle.filter(x => x.tag === 'morgen'))
        : `<div class="karte ruhig"><b>Nichts aufgefallen.</b><br>${(w.daten().termine || []).length ? 'Heute und morgen passen Termine, Wege und Fahrten zusammen.' : 'Es sind noch keine Termine geladen.'}</div>`)
        + (versteckt ? `<div class="knoepfe"><button type="button" class="btn leise" data-alle>Ausgeblendetes wieder zeigen (${versteckt})</button></div>` : '')
        + `<details${auf ? ' open' : ''}><summary>Was geprüft wird</summary>${REGELN.map(r => `<label><input type="checkbox" data-regel="${r.id}"${aus.includes(r.id) ? '' : ' checked'}><span>${w.esc(r.name)}</span></label>`).join('')}</details>`;
    };
    flaeche.addEventListener('click', e => {
      const b = e.target.closest('button');
      if (b?.dataset.weg) {
        const vorher = w.speicher.lies('weg', {}), grenze = Date.now() - RUHT * 864e5;
        w.speicher.schreib('weg', { ...Object.fromEntries(Object.entries(vorher).filter(([, um]) => um > grenze)), [b.dataset.weg]: Date.now() });
        w.melde('Ausgeblendet', () => { w.speicher.schreib('weg', vorher); zeichne(); });
        zeichne();
      }
      if (b && 'alle' in b.dataset) { w.speicher.schreib('weg', {}); zeichne(); }
    });
    flaeche.addEventListener('change', e => {
      const id = e.target.dataset.regel;
      if (!id) return;
      const aus = w.speicher.lies('aus', []).filter(x => x !== id);
      w.speicher.schreib('aus', e.target.checked ? aus : [...aus, id]);
      auf = true;
      zeichne();
      flaeche.querySelector(`[data-regel="${id}"]`).focus();
    });
    flaeche.addEventListener('toggle', e => { auf = e.target.open; }, true);
    w.beiAenderung(zeichne);
    zeichne();
    const takt = setInterval(zeichne, 60000);
    return () => clearInterval(takt);
  },

  karte(flaeche, w) {
    const zeichne = () => {
      const l = funde(w, false).filter(x => x.schwere > 1);
      flaeche.innerHTML = l.length ? `${l[0].tag === 'morgen' && !/^Morgen/.test(l[0].text) ? '<b>Morgen:</b> ' : ''}${w.esc(l[0].text)}${l.length > 1 ? ` <span class="sub">und ${l.length - 1} weitere${l.length === 2 ? 's' : ''}</span>` : ''}` : '<span class="sub">Nichts aufgefallen.</span>';
    };
    w.beiAenderung(zeichne);
    zeichne();
    const takt = setInterval(zeichne, 60000);
    return () => clearInterval(takt);
  }
};
