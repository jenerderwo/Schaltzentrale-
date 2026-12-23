import { neueFaelligkeit, tagPlus, kurzDatum } from '../../logik/aufgaben.js';
import { dauer, hm } from '../../logik/tag.js';
import { BIS, VON, wochenblick } from './logik.js';

const FRISCH = 30 * 60000; // so lange gilt der geladene Kalender
const zahl = (n, eins, viele) => `${n} ${n === 1 ? eins : viele}`;

/** Heute und morgen kommen immer frisch aus der App, die Tage danach aus dem eigenen Skript-Teil. */
function stand(w) {
  const d = w.daten(), v = w.speicher.lies('_kalender'), morgen = tagPlus(1);
  if (!v?.termine || !d.termine || v.bis <= morgen) return d;
  const da = new Set(d.termine.map(t => t.id + t.beginn));
  return { ...d, termineBis: v.bis, termine: [...d.termine, ...v.termine.filter(t => t.ende > morgen + 'T24' && !da.has(t.id + t.beginn))] };
}
async function laden(w) {
  const v = w.speicher.lies('_kalender');
  if (v && Date.now() - v.um < FRISCH && v.tag === tagPlus(0)) return '';
  try {
    const r = await w.skript({ tage: 7 });
    if (!Array.isArray(r?.termine)) throw new Error('leer');
    w.speicher.schreib('_kalender', { termine: r.termine, bis: r.bis, um: Date.now(), tag: tagPlus(0) });
    return '';
  } catch { return v ? 'Der Kalender ab übermorgen ist gerade nicht erreichbar. Du siehst den letzten bekannten Stand.' : 'Termine siehst du erst einmal nur für heute und morgen. Für die ganze Woche braucht das Google-Skript den Labor-Teil.'; }
}
const kurz = t => [t.kalender ? t.zeilen.filter(z => !['weg', 'abfahrt'].includes(z.art)).length ? zahl(t.zeilen.filter(z => !['weg', 'abfahrt'].includes(z.art)).length, 'Termin', 'Termine') : t.ganztags.length ? '' : 'keine Termine' : '', t.aufgaben.length ? zahl(t.aufgaben.length, 'Aufgabe', 'Aufgaben') : ''].filter(Boolean).join(' · ');
const name = (t, i) => ['Heute', 'Morgen'][i] || kurzDatum(t.datum);

export default {
  id: 'woche', name: 'Wochenblick',
  kurz: 'Zeigt, welche Tage voll sind und wo Luft ist, und verteilt Aufgaben um.',
  stil: 'stil.css', hosts: [],
  // In der Vorschau spielt dies das Google-Skript.
  skriptBeispiel: () => {
    const T = (n, titel, von, bis, mehr) => ({ id: 'w' + n + von, kalender: 0, titel, beginn: `${tagPlus(n)}T${von}`, ende: `${tagPlus(n)}T${bis}`, ganztags: false, ort: '', text: '', farbe: '', ...mehr });
    return { bis: tagPlus(6), termine: [T(2, 'Unterricht', '08:00', '13:00'), T(2, 'Werkstatt', '14:00', '18:00'), T(2, 'Probe', '19:30', '22:00'), T(3, 'Unterricht', '09:45', '11:15'), T(4, 'Markt', '10:00', '12:00'), T(6, 'Unterricht', '08:00', '15:00'), { ...T(5, 'Besuch', '00:00', '00:00'), ganztags: true, beginn: tagPlus(5), ende: tagPlus(6) }] };
  },
  seite(flaeche, w) {
    let auf = '', schiebt = null, meldung = '';
    const balken = t => `<svg viewBox="0 0 ${BIS - VON} 22" preserveAspectRatio="none" aria-hidden="true"><rect class="grund" width="${BIS - VON}" height="22" rx="0"/>${t.zeilen.filter(z => z.bis > VON && z.von < BIS).map(z => `<rect class="${['weg', 'abfahrt'].includes(z.art) ? 'weg' : 'voll'}" x="${Math.max(0, z.von - VON)}" width="${Math.max(4, Math.min(z.bis, BIS) - Math.max(z.von, VON) - 3)}" height="22"/>`).join('')}</svg>`;
    const inhalt = t => `<div class="mehr">
      ${t.ganztags.map(x => `<p><b>${w.esc(x)}</b> ganztägig</p>`).join('')}
      ${t.zeilen.map(z => `<p><span class="um">${hm(z.von)}–${hm(z.bis)}</span> ${w.esc(z.titel)}</p>`).join('')}
      ${!t.kalender ? '<p class="note">Der Kalender für diesen Tag ist noch nicht geladen.</p>' : t.frei.length ? `<p class="luft">Luft: ${t.frei.map(f => `${hm(f.von)}–${hm(f.bis)}`).join(', ')}</p>` : '<p class="luft">Keine Stunde am Stück frei.</p>'}
      ${t.konflikte.map(k => `<p class="meldung">${w.esc(k)}</p>`).join('')}
      ${t.aufgaben.length ? `<ul class="list">${t.aufgaben.map(a => `<li><span>${w.esc(a.inhalt)}${a.faellig.slice(11) ? ` <span class="sub">${w.esc(a.faellig.slice(11, 16).replace(/^0/, ''))}</span>` : ''}</span>${a.wartet ? '' : `<button type="button" class="btn leise" data-schieb="${w.esc(a.id)}">Verschieben</button>`}</li>`).join('')}</ul>` : ''}</div>`;
    function zeichne() {
      const woche = wochenblick(stand(w), new Date());
      flaeche.innerHTML = `${schiebt ? `<div class="karte wichtig"><b>${w.esc(schiebt.inhalt)}</b><br>Tippe auf den neuen Tag.<div class="knoepfe"><button type="button" class="btn leise" data-schieb="">Doch nicht</button></div></div>` : ''}
        <div class="achse sub" aria-hidden="true"><span></span><span class="stunden">${[8, 12, 16, 20].map(h => `<i data-h="${h}">${h}</i>`).join('')}</span></div>
        ${woche.map((t, i) => `<section class="tag${t.kalender ? '' : ' unbekannt'}"><button type="button" class="kopf" data-tag="${t.datum}" aria-expanded="${auf === t.datum}"><b>${name(t, i)}</b><span>${balken(t)}<span class="sub">${w.esc(t.ganztags[0] ? t.ganztags[0] + (kurz(t) ? ' · ' : '') : '')}${kurz(t) || (t.ganztags[0] ? '' : 'noch keine Aufgaben')}${t.kalender && t.freiMin ? ` · <span class="luft">${dauer(t.freiMin).replace(/ \d+ Min\.$/, t.freiMin >= 60 ? '' : '$&')} Luft</span>` : ''}</span></span></button>${auf === t.datum && !schiebt ? inhalt(t) : ''}</section>`).join('')}
        <p class="note">${w.esc(meldung)}</p>`;
      for (const x of flaeche.querySelectorAll('[data-h]')) x.style.left = (x.dataset.h * 60 - VON) / (BIS - VON) * 100 + '%';
    }
    flaeche.addEventListener('click', e => {
      const b = e.target.closest('button');
      if (!b) return;
      if (b.dataset.schieb !== undefined) schiebt = w.daten().aufgaben.find(a => a.id === b.dataset.schieb) || null;
      else if (schiebt) {
        const t = schiebt, tag = b.dataset.tag;
        schiebt = null; auf = tag;
        if (tag !== t.faellig.slice(0, 10)) return w.aufgabe.verschieben(t, neueFaelligkeit(t.faellig, tag), `„${t.inhalt}“ → ${kurzDatum(tag)}`);
      } else auf = auf === b.dataset.tag ? '' : b.dataset.tag;
      zeichne();
      if (!schiebt && auf) flaeche.querySelector(`[data-tag="${auf}"]`)?.focus({ preventScroll: true });
    });
    w.beiAenderung(zeichne);
    zeichne();
    laden(w).then(m => { if (w.ende.aborted) return; meldung = m; zeichne(); });
  },
  karte(flaeche, w) {
    const zeichne = () => {
      const woche = wochenblick(stand(w), new Date()), da = woche.slice(1).filter(t => t.kalender), morgen = woche[1];
      const voll = da.length > 2 && da.reduce((a, b) => b.minuten > a.minuten ? b : a), luft = da.length > 2 && da.reduce((a, b) => b.freiMin > a.freiMin ? b : a);
      flaeche.innerHTML = voll && voll.minuten ? `Am vollsten ist <b>${kurzDatum(voll.datum)}</b>, am meisten Luft hat <b>${kurzDatum(luft.datum)}</b>` : `Morgen: ${kurz(morgen) || 'noch nichts geplant'}.`;
    };
    w.beiAenderung(zeichne);
    zeichne();
    laden(w).then(() => { if (!w.ende.aborted) zeichne(); });
  }
};
