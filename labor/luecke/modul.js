import { tagPlus } from '../../logik/aufgaben.js';
import { dauer, hm, tagesplan } from '../../logik/tag.js';
import { DAUERN, freieZeit, istLuecke, passt } from './logik.js';

function lage(w) {
  const d = w.daten(), h = tagPlus(0), jetzt = new Date();
  if (!d.termine) return null;
  const f = freieZeit(tagesplan(d.termine, h, { tag: d.tage?.[h], standards: d.standards, orte: d.orte }).zeilen, jetzt.getHours() * 60 + jetzt.getMinutes());
  return { f, d, jetzt };
}
const eigene = w => w.speicher.lies('dauer', {});

export default {
  id: 'luecke', name: 'Passt jetzt',
  kurz: 'Schlägt Aufgaben vor, die in deine freie Zeit bis zum nächsten Termin passen.',
  stil: 'stil.css', hosts: [],
  seite(flaeche, w) {
    let weg = new Set(), ruheBis = 0;
    const zeichne = () => {
      const l = lage(w);
      if (!l) { flaeche.innerHTML = '<p class="note">Der Kalender ist noch nicht geladen.</p>'; return; }
      const { f, d, jetzt } = l;
      const kopf = f.laeuft ? `<div class="gross">Gerade läuft etwas</div><p class="sub">${w.esc(f.laeuft.titel)} bis ${hm(f.bis)}</p>` : f.frei ? `<div class="gross">${dauer(f.frei)} frei</div><p class="sub">${f.naechste ? `dann ${hm(f.naechste.von)} ${w.esc(f.naechste.titel)}` : 'heute kommt nichts mehr'}</p>` : `<div class="gross">Keine freie Zeit</div><p class="sub">${f.naechste ? `gleich ${hm(f.naechste.von)} ${w.esc(f.naechste.titel)}` : 'Der Tag ist vorbei.'}</p>`;
      const alle = passt(d.aufgaben, f.frei, eigene(w), jetzt, 99), v = alle.filter(t => !weg.has(t.id)).slice(0, 3);
      flaeche.innerHTML = `<div class="karte ruhig">${kopf}</div>
        ${v.map(t => `<div class="karte" data-id="${w.esc(t.id)}"><b class="titel">${w.esc(t.inhalt)}</b><div class="zeile"><select aria-label="Wie lange dauert das?">${DAUERN.map(n => `<option value="${n}"${n === t.min ? ' selected' : ''}>${t.geschaetzt && n === t.min ? 'etwa ' : ''}${dauer(n)}</option>`).join('')}</select><button type="button" class="btn" data-tun="erledigt">Erledigt</button></div></div>`).join('') || (f.frei ? `<p class="note">${alle.length ? 'Mehr passt gerade nicht.' : 'Keine offene Aufgabe passt in diese Zeit.'}</p>` : '')}
        ${v.length && alle.length > 3 ? '<button type="button" class="btn leise breit" data-tun="andere">Andere zeigen</button>' : weg.size ? '<button type="button" class="btn leise breit" data-tun="alle">Von vorn</button>' : ''}
        ${v.length ? '<p class="note">„Etwa“ ist geschätzt. Stell die Dauer einmal richtig, dann merkt sich die App sie.</p>' : ''}`;
    };
    flaeche.addEventListener('change', e => {
      const id = e.target.closest('[data-id]')?.dataset.id;
      if (!id) return;
      const da = new Set((w.daten().aufgaben || []).map(t => t.id)); // Dauern verschwundener Aufgaben aufräumen
      w.speicher.schreib('dauer', { ...Object.fromEntries(Object.entries(eigene(w)).filter(([k]) => da.has(k))), [id]: +e.target.value });
      zeichne();
    });
    flaeche.addEventListener('click', e => {
      const b = e.target.closest('button'), id = b?.closest('[data-id]')?.dataset.id;
      if (Date.now() < ruheBis) return; // ein Doppeltipp soll nicht die nachrückende Aufgabe treffen
      if (b?.dataset.tun === 'erledigt') { ruheBis = Date.now() + 400; const t = w.daten().aufgaben.find(x => x.id === id); if (t) w.aufgabe.erledigt(t); return; }
      if (b?.dataset.tun === 'andere') for (const x of flaeche.querySelectorAll('[data-id]')) weg.add(x.dataset.id);
      if (b?.dataset.tun === 'alle') weg = new Set();
      if (b) zeichne();
    });
    w.beiAenderung(() => { if (!flaeche.querySelector('select:focus')) zeichne(); });
    zeichne();
  },
  karte(flaeche, w) {
    const zeichne = () => {
      const l = lage(w);
      if (!l || !istLuecke(l.f, l.jetzt.getHours() * 60 + l.jetzt.getMinutes())) { flaeche.textContent = ''; return; }
      const t = passt(l.d.aufgaben, l.f.frei, eigene(w), l.jetzt, 1)[0];
      flaeche.innerHTML = t ? `${dauer(l.f.frei)} frei. Passt: <b>${w.esc(t.inhalt)}</b>` : '';
    };
    w.beiAenderung(zeichne);
    zeichne();
  }
};
