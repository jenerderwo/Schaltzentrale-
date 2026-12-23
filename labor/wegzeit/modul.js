import { alsText, endeAus, fuerKarte, minuten, strecken, VERGESSEN, wegeZurAuswahl } from './logik.js';
import { tagPlus } from '../../logik/aufgaben.js';
import { hm } from '../../logik/tag.js';

const uhr = ms => { const d = new Date(ms); return hm(d.getHours() * 60 + d.getMinutes()); };
const laeuft = w => w.speicher.lies('lauf');
// Je Messung ein Eintrag, damit sich Messungen von zwei Geräten nicht überschreiben
const messungen = w => w.speicher.namen().filter(n => n.startsWith('m-')).map(n => ({ ...w.speicher.lies(n), name: n })).sort((a, b) => a.start - b.start);
const HOECHSTENS = 300;
const auswahl = w => { const d = new Date(), daten = w.daten(); return wegeZurAuswahl(daten, daten.heute || tagPlus(0), d.getHours() * 60 + d.getMinutes(), messungen(w).filter(m => new Date(m.start).toDateString() === d.toDateString()).map(m => m.von + ' → ' + m.nach)); };
const seit = l => Math.max(0, Math.floor((Date.now() - l.start) / 60000));
function ankommen(w, ende) {
  const l = laeuft(w);
  if (!l) return;
  for (const m of messungen(w).slice(0, 1 - HOECHSTENS)) w.speicher.loesche(m.name);
  const m = { von: l.von, nach: l.nach, start: l.start, ende: Math.max(ende, l.start + 60000) };
  const name = 'm-' + l.start;
  w.speicher.schreib(name, m);
  w.speicher.loesche('lauf');
  w.melde(`${m.von} → ${m.nach}: ${minuten(m)} Min.`, () => { w.speicher.loesche(name); w.speicher.schreib('lauf', l); w.neu(); });
}
/** Beide Ansichten zeigen denselben Stand, deshalb zeichnen sie auch regelmäßig neu. */
function takt(zeichne) { const t = setInterval(zeichne, 30000); return () => clearInterval(t); }

export default {
  id: 'wegzeit',
  name: 'Wegzeit',
  kurz: 'Stoppt mit zwei Antippern, wie lange deine Wege wirklich dauern, und prüft damit deine Standardwege.',
  stil: 'stil.css',
  hosts: [],
  beispiel: { standards: [{ von: 'Unterricht', nach: 'Werkstatt', beginn: '', nachEnde: '', abfahrt: '', wegzeit: 40, notiz: '' }] },

  seite(flaeche, werkzeug) {
    let eigen = false;
    const zeichne = () => {
      // Nicht neu zeichnen, während David etwas eintippt
      if (flaeche.querySelector('input:focus')) return;
      const auf = flaeche.querySelector('details')?.open, l = laeuft(w), esc = w.esc, alle = messungen(w), liste = strecken(alle, w.daten().standards);
      const wahl = l ? [] : auswahl(w);
      const oben = l ? `<div class="karte wichtig"><div>${esc(l.von)} → ${esc(l.nach)}</div><div class="gross">${seit(l)} Min.</div><div class="sub">seit ${uhr(l.start)}${l.geplant ? `, geplant ${l.geplant} Min.` : ''}</div>
          ${seit(l) >= VERGESSEN ? `<form data-form="ende"><label for="ende">Vergessen? Wann warst du da?</label><div class="paar"><input id="ende" type="time" required><button class="btn">Eintragen</button></div></form>` : '<button type="button" class="btn breit" data-da>Da</button>'}
          <button type="button" class="klein" data-weg>Messung verwerfen</button></div>`
        : wahl.length ? `<div class="karte"><div class="sub">Gehst du jetzt los?</div><div class="strecke">${esc(wahl[0].von)} → ${esc(wahl[0].nach)}</div><button type="button" class="btn breit" data-los="0">Los</button></div>
          ${wahl.length > 1 ? `<h3>Oder ein anderer Weg von heute</h3><div class="knoepfe">${wahl.slice(1).map((x, i) => `<button type="button" class="btn leise" data-los="${i + 1}">${esc(x.von)} → ${esc(x.nach)}</button>`).join('')}</div>` : ''}`
        : '<div class="karte">Heute stehen keine Wege im Kalender.</div>';
      const eigener = l ? '' : eigen ? `<form data-form="eigen" autocomplete="off"><label for="von">Von</label><input id="von" required maxlength="60"><label for="nach">Nach</label><input id="nach" required maxlength="60"><div class="knoepfe"><button class="btn">Los</button><button type="button" class="btn leise" data-eigen>Abbrechen</button></div></form>` : '<button type="button" class="klein" data-eigen>Einen eigenen Weg stoppen</button>';
      flaeche.innerHTML = oben + eigener + '<h2>Deine Wege</h2>' + (liste.length ? `<ul class="list">${liste.map(s => `<li><b>${esc(s.name)}</b><div>${s.zahl === 1 ? `${s.mitte} Min., einmal gemessen` : `meist ${s.mitte} Min.${s.kurz === s.lang ? '' : `, ${s.kurz} bis ${s.lang}`} (${s.zahl}-mal)`}${s.geplant ? `, geplant ${s.geplant}` : ''}</div>${s.vorschlag ? `<div class="karte ruhig">Plane ${s.vorschlag} Minuten, das hätte in vier von fünf Fällen gereicht. Trag es beim nächsten „Weg ändern“ ein und hake „Als Standardweg merken“ an.</div>` : ''}</li>`).join('')}</ul>
        <details${auf ? ' open' : ''}><summary>Einzelne Messungen</summary><ul class="list">${alle.slice(-30).reverse().map(m => `<li class="zeile"><span>${esc(m.von)} → ${esc(m.nach)}<span class="sub">${new Date(m.start).toLocaleDateString('de-DE', { weekday: 'short', day: 'numeric', month: 'numeric' })} ${uhr(m.start)} · ${minuten(m)} Min.</span></span><button type="button" class="klein" data-loesche="${m.name}">Löschen</button></li>`).join('')}</ul></details>
        <button type="button" class="btn leise" data-kopiere>Alle Messungen kopieren</button>` : '<p class="note">Noch keine Messung. Tippe auf „Los“, wenn du aus der Tür gehst, und auf „Da“, wenn du angekommen bist. Ab drei Messungen je Weg gibt es einen Vorschlag.</p>');
    };
    const w = { ...werkzeug, neu: zeichne };
    const starte = x => { w.speicher.schreib('lauf', { von: x.von, nach: x.nach, geplant: x.geplant || 0, start: Date.now() }); eigen = false; };
    flaeche.addEventListener('click', async e => {
      const b = e.target.closest('button')?.dataset;
      if (!b) return;
      if (b.los !== undefined) { const x = auswahl(w)[+b.los]; if (x) starte(x); }
      else if ('da' in b) ankommen(w, Date.now());
      else if ('weg' in b) { const l = laeuft(w); w.speicher.loesche('lauf'); w.melde('Messung verworfen', () => { w.speicher.schreib('lauf', l); zeichne(); }); }
      else if ('eigen' in b) eigen = !eigen;
      else if (b.loesche !== undefined) { const alt = w.speicher.lies(b.loesche); w.speicher.loesche(b.loesche); w.melde('Messung gelöscht', () => { w.speicher.schreib(b.loesche, alt); zeichne(); }); }
      else if ('kopiere' in b) { try { await navigator.clipboard.writeText(alsText(messungen(w))); w.melde('Kopiert. In eine Tabelle oder Notiz einfügen.'); } catch { w.melde('Kopieren hat nicht geklappt.'); } return; }
      else return;
      zeichne();
      if (eigen) flaeche.querySelector('#von')?.focus();
    });
    flaeche.addEventListener('submit', e => {
      e.preventDefault();
      const f = e.target, feld = id => f.querySelector('#' + id).value.trim();
      if (f.dataset.form === 'eigen') { if (!feld('von') || !feld('nach')) return; starte({ von: feld('von'), nach: feld('nach') }); }
      else { const ende = endeAus(laeuft(w).start, feld('ende')); if (!ende) return; ankommen(w, ende); }
      flaeche.querySelector(':focus')?.blur();
      zeichne();
    });
    w.beiAenderung(zeichne);
    zeichne();
    return takt(zeichne);
  },

  karte(flaeche, werkzeug) {
    const naechster = () => { const d = new Date(); return fuerKarte(auswahl(w), d.getHours() * 60 + d.getMinutes()); };
    const zeichne = () => {
      const l = laeuft(w), x = l || naechster();
      flaeche.innerHTML = !x ? '' // leer: Die App blendet die Karte aus
        : `<div class="zeile"><span>${w.esc(x.von)} → ${w.esc(x.nach)}<span class="sub">${l ? `${seit(l)} Min. unterwegs` : 'Wegzeit stoppen'}</span></span><button type="button" class="btn${l ? '' : ' leise'}">${l ? 'Da' : 'Los'}</button></div>`;
    };
    const w = { ...werkzeug, neu: zeichne };
    flaeche.addEventListener('click', e => {
      if (!e.target.closest('button')) return;
      e.stopPropagation(); // Antippen der Karte öffnet sonst die Seite
      const l = laeuft(w);
      if (l && seit(l) >= VERGESSEN) return w.melde('Die Messung läuft schon lange. Öffne „Wegzeit“ und trag die Ankunft nach.');
      if (l) ankommen(w, Date.now());
      else { const x = naechster(); if (x) w.speicher.schreib('lauf', { von: x.von, nach: x.nach, geplant: x.geplant, start: Date.now() }); }
      zeichne();
    });
    w.beiAenderung(zeichne);
    zeichne();
    return takt(zeichne);
  }
};
