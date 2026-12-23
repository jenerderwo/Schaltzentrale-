// Saitenspannung: Ansicht. Rechnung in logik.js.
import * as l from './logik.js';

export default {
  id: 'saiten',
  name: 'Saitenspannung',
  kurz: 'Sagt, wie fest sich ein Satz anfühlt, und sucht Stärken für andere Stimmungen und Mensuren.',
  stil: 'stil.css',
  hosts: [],

  seite(flaeche, w) {
    const { esc } = w, gemerkt = w.speicher.lies('_jetzt');
    let o = l.gueltig(gemerkt) ? gemerkt : l.grundstellung('egitarre'), faecher = o.diskant !== o.bass;
    const vergleichFuer = art => { const v = w.speicher.lies('vergleich-' + art); return l.gueltig(v) ? v : l.grundstellung(art); };
    const setze = neu => { o = { ...o, ...neu }; w.speicher.schreib('_jetzt', o); zeichne(); };
    const option = (wert, text, an) => `<option value="${esc(wert)}" ${an ? 'selected' : ''}>${esc(text)}</option>`;
    const kurz = v => { const a = l.ARTEN[v.art], s = v.saiten.map(x => l.saite(v.art, x)); return `${v.art === 'klassik' ? s[0].name : s[0].name + '–' + s.at(-1).name} in ${a.stimmungen.find(t => String(t.toene) === String(v.toene))?.name || v.toene.map(l.tonName).reverse().join(' ')}, ${v.diskant === v.bass ? v.diskant : v.diskant + ' bis ' + v.bass} mm`; };

    function zeichne() {
      const a = l.ARTEN[o.art], r = l.berechne(o), v = vergleichFuer(o.art), vr = l.berechne(v), hoechst = Math.max(...r.zeilen.map(z => z.kg), ...vr.zeilen.map(z => z.kg)) * 1.05;
      const stimmung = a.stimmungen.find(t => String(t.toene) === String(o.toene)), saetze = w.speicher.namen().filter(n => n.startsWith('satz-')).map(n => [n, w.speicher.lies(n)]).filter(([, x]) => l.gueltig(x?.o));
      const fokus = flaeche.querySelector(':focus')?.dataset.f;
      flaeche.innerHTML = `<div class="paar"><label>Instrument<select data-f="art">${Object.entries(l.ARTEN).map(([k, x]) => option(k, x.name, k === o.art)).join('')}</select></label>
        <label>Stimmung<select data-f="stimmung">${stimmung ? '' : option('', 'eigene', true)}${a.stimmungen.map(t => option(t.id, t.name, t === stimmung)).join('')}</select></label>
        <label>${faecher ? 'Mensur Diskant' : 'Mensur'} (mm)<input data-f="diskant" type="number" inputmode="decimal" step="0.1" min="200" max="1200" value="${o.diskant}"></label>
        ${faecher ? `<label>Mensur Bass (mm)<input data-f="bass" type="number" inputmode="decimal" step="0.1" min="200" max="1200" value="${o.bass}"></label>` : ''}</div>
        <label class="haken"><input type="checkbox" data-f="faecher" ${faecher ? 'checked' : ''}>Multiscale</label>
        <div class="karte"><span class="gross">${l.zahl(r.gesamt)} kg</span> ziehen am Hals<div class="sub">Je Saite im Schnitt ${esc(l.gefuehl(r.gesamt / r.zeilen.length, vr.gesamt / vr.zeilen.length).replace(/^gleich$/, 'gleich fest'))} im Vergleich zu ${esc(kurz(v))}.</div></div>
        <ul class="list">${r.zeilen.map((z, i) => { const vz = vr.zeilen[Math.min(i, vr.zeilen.length - 1)]; return `<li class="saite" data-i="${i}">
          <button type="button" data-tun="tiefer" aria-label="Saite ${i + 1} einen Halbton tiefer">−</button><span class="ton">${l.tonName(z.ton)}</span><button type="button" data-tun="hoeher" aria-label="Saite ${i + 1} einen Halbton höher">+</button>
          <select data-f="saite" aria-label="Stärke der ${i + 1}. Saite">${l.auswahl(o.art, i).map(s => option(s.id, s.name + (s.blank || s.saite ? '' : ' umw.'), s.id === z.saite.id)).join('')}</select><span class="kg">${l.zahl(z.kg)} kg</span>
          <span class="balken"><i data-breit="${z.kg / hoechst * 100}"></i><b data-links="${vz.kg / hoechst * 100}"></b></span>
          <span class="unter"><span class="${z.knapp ? 'knapp' : ''}">${z.knapp ? 'Für diesen Ton knapp vor dem Reißen' : faecher ? Math.round(z.mensur) + ' mm' : ''}</span><span>${esc(l.gefuehl(z.kg, vz.kg))}</span></span></li>`; }).join('')}</ul>
        <p class="sub">Der dunkle Strich zeigt den Vergleich. H ist das englische B.</p>
        <div class="knoepfe"><button class="btn breit" type="button" data-tun="angleichen">Stärken an Vergleich anpassen</button><button class="btn leise breit" type="button" data-tun="merken">Das hier als Vergleich nehmen</button></div>
        <form class="neben" data-form="gleich"><label>Alle Saiten gleich fest (kg)<input name="kg" inputmode="decimal" placeholder="z. B. 7,5"></label><button class="btn leise">Suchen</button></form>
        <h2>Gemerkte Sätze</h2>${saetze.length ? saetze.map(([n, x]) => `<div class="reihe"><button class="btn leise" type="button" data-satz="${esc(n)}">${esc(x.name)}</button><button class="btn leise" type="button" data-weg="${esc(n)}" aria-label="${esc(x.name)} löschen">✕</button></div>`).join('') : '<p class="note">Zum Beispiel für ein Instrument, das du gerade baust.</p>'}
        <form class="neben" data-form="satz"><label>Name<input name="name" placeholder="z. B. Bariton" maxlength="40"></label><button class="btn leise">Merken</button></form>
        <div class="knoepfe"><button class="btn leise" type="button" data-tun="kopieren">Als Text kopieren</button></div>
        <p class="note">Gewichte aus der Liste von D’Addario. Andere Hersteller weichen etwas ab.</p>`;
      // Die Sicherheitsregel der App erlaubt keine Stile im HTML-Text
      for (const e of flaeche.querySelectorAll('[data-breit]')) e.style.width = e.dataset.breit + '%';
      for (const e of flaeche.querySelectorAll('[data-links]')) e.style.left = e.dataset.links + '%';
      if (fokus && fokus !== 'saite') flaeche.querySelector(`[data-f="${fokus}"]`)?.focus({ preventScroll: true });
    }

    flaeche.addEventListener('change', e => {
      const f = e.target.dataset.f, wert = e.target.value;
      if (f === 'art') { faecher = false; setze(l.grundstellung(wert)); }
      if (f === 'stimmung' && wert) setze(l.mitStimmung(o, l.ARTEN[o.art].stimmungen.find(t => t.id === wert).toene));
      if (f === 'faecher') { faecher = e.target.checked; setze({ bass: faecher ? o.diskant + 25 : o.diskant }); }
      if (f === 'saite') { const i = +e.target.closest('[data-i]').dataset.i; setze({ saiten: o.saiten.map((s, n) => n === i ? wert : s) }); }
      if (f === 'diskant' || f === 'bass') {
        const mm = +wert;
        if (!(mm >= 200 && mm <= 1200)) { w.melde('Die Mensur muss zwischen 200 und 1200 mm liegen.'); return zeichne(); }
        setze({ [f]: mm, ...faecher ? {} : { bass: mm } });
      }
    });
    flaeche.addEventListener('click', async e => {
      const b = e.target.closest('button');
      if (!b) return;
      const i = +b.closest('[data-i]')?.dataset.i, tun = b.dataset.tun, vorher = o;
      if (tun === 'tiefer' || tun === 'hoeher') { setze({ toene: o.toene.map((t, n) => n === i ? Math.min(84, Math.max(12, t + (tun === 'hoeher' ? 1 : -1))) : t) }); flaeche.querySelector(`[data-i="${i}"] [data-tun=${tun}]`).focus({ preventScroll: true }); }
      if (tun === 'angleichen') { setze({ saiten: l.wieVergleich(o, l.berechne(vergleichFuer(o.art)).zeilen.map(z => z.kg)) }); w.melde('Passende Stärken gewählt', () => setze(vorher)); }
      if (tun === 'merken') { const alt = vergleichFuer(o.art); w.speicher.schreib('vergleich-' + o.art, o); zeichne(); w.melde('Neuer Vergleich gemerkt', () => { w.speicher.schreib('vergleich-' + alt.art, alt); zeichne(); }); }
      if (tun === 'kopieren') try { await navigator.clipboard.writeText(l.alsText(o)); w.melde('Kopiert'); } catch { w.melde('Kopieren ging nicht.'); }
      if (b.dataset.satz) { const x = w.speicher.lies(b.dataset.satz); faecher = x.o.diskant !== x.o.bass; setze(x.o); w.melde(`„${x.name}“ geladen`, () => { faecher = vorher.diskant !== vorher.bass; setze(vorher); }); }
      if (b.dataset.weg) { const n = b.dataset.weg, x = w.speicher.lies(n); w.speicher.loesche(n); zeichne(); w.melde('Gelöscht', () => { w.speicher.schreib(n, x); zeichne(); }); }
    });
    flaeche.addEventListener('submit', e => {
      e.preventDefault();
      if (e.target.dataset.form === 'gleich') {
        const kg = +e.target.elements.kg.value.replace(',', '.'), vorher = o;
        if (!(kg >= 2 && kg <= 40)) return w.melde('Bitte ein Wert zwischen 2 und 40 kg.');
        setze({ saiten: l.gleichmaessig(o, kg) }); w.melde('Passende Stärken gewählt', () => setze(vorher));
      } else {
        const name = e.target.elements.name.value.trim();
        if (!name) return;
        w.speicher.schreib('satz-' + Date.now().toString(36) + 'x', { name, o }); zeichne(); w.melde('Gemerkt');
      }
    });
    w.beiAenderung(() => { if (!flaeche.querySelector('input:focus,select:focus')) zeichne(); });
    zeichne();
  }
};
