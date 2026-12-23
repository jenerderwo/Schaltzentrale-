import { tagPlus } from '../../logik/aufgaben.js';
import { tagesplan } from '../../logik/tag.js';
import { geoeffnet, kuerzel, lage, vorneweg } from './logik.js';

const gruppen = w => Object.values(w.daten().kacheln || {}).flatMap(g => g || []);
const auswahl = w => vorneweg(gruppen(w), w.speicher.lies('favoriten', []), w.speicher.lies('_nutzung', []), new Date());
const knopf = (w, k) => `<a href="${w.esc(k.url)}" target="_blank" rel="noopener" class="ding"><span class="zeichen${k.fav ? '' : ' geraten'}" aria-hidden="true">${w.esc(kuerzel(k.name))}</span><span>${w.esc(k.name)}</span></a>`;
function zaehlen(flaeche, w, danach) {
  flaeche.addEventListener('click', e => { const a = e.target.closest('a.ding'); if (a) { w.speicher.schreib('_nutzung', geoeffnet(w.speicher.lies('_nutzung', []), a.getAttribute('href'), Date.now())); danach?.(); } });
}

export default {
  id: 'griffbereit', name: 'Griffbereit',
  kurz: 'Deine wichtigsten Kacheln direkt auf „Heute“, passend zur Uhrzeit.',
  stil: 'stil.css', hosts: [],
  beispiel: { kacheln: { uebersicht: [{ gruppe: 'Planung', kacheln: [{ name: 'Kalender', info: 'Termine', url: 'https://example.com/kalender' }, { name: 'Fahrplan', info: 'Bus und Bahn', url: 'https://example.com/fahrplan' }] }, { gruppe: 'Musik', kacheln: [{ name: 'Stimmgerät', info: 'Gitarre stimmen', url: 'https://example.com/stimmen' }, { name: 'Noten Archiv', info: 'Alle Lieder', url: 'https://example.com/noten' }] }], werkstatt: [{ gruppe: 'Werkstatt', kacheln: [{ name: 'Holzhandel', info: 'Bestellen', url: 'https://example.com/holz' }] }] } },
  seite(flaeche, w) {
    const zeichne = () => {
      const d = w.daten(), h = tagPlus(0), jetzt = new Date(), fav = w.speicher.lies('favoriten', []), vorn = auswahl(w);
      const l = lage(d, d.termine ? tagesplan(d.termine, h, { tag: d.tage?.[h], standards: d.standards, orte: d.orte }) : null, jetzt);
      flaeche.innerHTML = `<div class="lage">
          ${l.termin ? `<div class="karte wichtig"><span class="sub">${w.esc(l.termin.text)}</span><b>${w.esc(l.termin.titel)}</b>${l.danach ? `<span class="sub">Danach ${w.esc(l.danach)}</span>` : ''}</div>` : ''}
          ${l.aufgaben ? `<div class="karte ruhig"><span class="sub">Aufgaben für heute</span><b>${l.aufgaben.zahl || 'Keine'}</b>${l.aufgaben.spaet ? `<span class="sub">davon ${l.aufgaben.spaet} überfällig</span>` : ''}</div>` : ''}</div>
        ${vorn.length ? `<div class="reihe">${vorn.map(k => knopf(w, k)).join('')}</div>` : ''}
        <h2>Was soll griffbereit sein?</h2>
        <p class="note">Bis zu sechs. Freie Plätze füllt die App mit dem, was du hier um diese Uhrzeit mindestens dreimal geöffnet hast.</p>
        ${gruppen(w).map(g => `<h3>${w.esc(g.gruppe)}</h3><ul class="list">${g.kacheln.filter(k => k.url.startsWith('https://')).map(k => `<li><label><input type="checkbox" data-u="${w.esc(k.url)}"${fav.includes(k.url) ? ' checked' : ''}${fav.length >= 6 && !fav.includes(k.url) ? ' disabled' : ''}><span><b>${w.esc(k.name)}</b><span class="sub">${w.esc(k.info)}</span></span></label></li>`).join('')}</ul>`).join('') || '<p class="note">Es gibt noch keine Kacheln. Sie kommen aus deinem Google-Skript.</p>'}`;
    };
    flaeche.addEventListener('change', e => {
      const u = e.target.dataset.u;
      if (!u) return;
      const fav = w.speicher.lies('favoriten', []);
      w.speicher.schreib('favoriten', e.target.checked ? [...fav, u] : fav.filter(x => x !== u));
      zeichne();
      flaeche.querySelector(`[data-u="${CSS.escape(u)}"]`)?.focus({ preventScroll: true });
    });
    zaehlen(flaeche, w);
    w.beiAenderung(zeichne);
    zeichne();
  },
  karte(flaeche, w) {
    const zeichne = () => { const v = auswahl(w); flaeche.innerHTML = v.length ? `<div class="reihe">${v.map(k => knopf(w, k)).join('')}</div>` : 'Antippen und auswählen, was hier stehen soll.'; };
    zaehlen(flaeche, w);
    w.beiAenderung(zeichne);
    zeichne();
  }
};
