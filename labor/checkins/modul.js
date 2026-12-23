import { kurzDatum, tagPlus } from '../../logik/aufgaben.js';
import { biete } from '../abendrunde/runde.js';
import { artJetzt, beobachtungen, erinnern, FELDER, FRAGEN, jeTag, leseWerte, schreibeWerte, verlauf, vergleich, wochentage, zusammen } from './logik.js';

const komma = n => n.toLocaleString('de-DE', { maximumFractionDigits: 1 });
const TAGE = ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'];
const B = 320, H = 84; // Zeichenfläche eines Verlaufs
const geraet = w => w.speicher.lies('_geraet', []), tabelle = w => w.speicher.lies('_tabelle', []);
const hat = (w, art) => zusammen(tabelle(w), geraet(w)).find(z => z[0] === tagPlus(0) && z[1] === art);

/** Linie mit Lücken: ohne Check-in wird nicht verbunden */
function linie(werte, w) {
  const x = i => 6 + i * (B - 12) / Math.max(1, werte.length - 1), y = n => H - 8 - (n - 1) * (H - 16) / 9;
  let d = '', stift = false;
  werte.forEach((t, i) => { if (t.wert === null) { stift = false; return; } d += `${stift ? 'L' : 'M'}${x(i).toFixed(1)} ${y(t.wert).toFixed(1)}`; stift = true; });
  const einzeln = werte.map((t, i) => t.wert !== null && (werte[i - 1]?.wert ?? null) === null && (werte[i + 1]?.wert ?? null) === null ? `<circle cx="${x(i)}" cy="${y(t.wert)}" r="2.5"/>` : '').join('');
  const l = werte.findLastIndex(t => t.wert !== null);
  return `<svg viewBox="0 0 ${B} ${H}" role="img" aria-label="${w.esc(werte.filter(t => t.wert !== null).length)} Werte in ${werte.length} Tagen">${[1, 5.5, 10].map(n => `<line class="gitter" x1="0" x2="${B}" y1="${y(n)}" y2="${y(n)}"/>`).join('')}<path d="${d}"/>${einzeln}${l >= 0 ? `<circle class="ende" cx="${x(l)}" cy="${y(werte[l].wert)}" r="4"/>` : ''}<g class="zeiger" visibility="hidden"><line y1="0" y2="${H}"/><circle r="5"/></g></svg>`;
}

export default {
  id: 'checkins', name: 'Check-ins',
  kurz: 'Zahlen in zehn Sekunden eintragen und den Verlauf ansehen.',
  stil: 'stil.css', hosts: [],
  // Vorschau: erfundene Werte aus einer festen Formel
  skriptBeispiel(a) {
    if (a.art === 'schreiben') return { ok: true };
    const zeilen = [];
    for (let i = 75; i > 0; i--) {
      if (i % 11 === 0) continue;
      const s = Math.round(6 + 2.4 * Math.sin(i * 1.7)), n = x => Math.max(1, Math.min(10, Math.round(x)));
      zeilen.push([tagPlus(-i), 'morgens', `Schlaf ${s} · Stimmung ${n(5 + s / 5 + i % 2)} · Energie ${n(1.5 + s * .75 + i % 3 * .4)}`]);
      if (i % 5) zeilen.push([tagPlus(-i), 'abends', `Stimmung ${n(7 - i % 4)} · Belastung ${n(4 + 2.5 * Math.cos(i * .9))}`]);
    }
    return { zeilen };
  },
  seite(flaeche, w) {
    let art = artJetzt(new Date()), werte = {}, zeitraum = w.speicher.lies('_zeitraum', 30), meldung = '', skript = null;
    function vorbelegen() { const z = hat(w, art); werte = z ? leseWerte(z[2]) : {}; }
    const eintragen = () => `<div class="karte"><div class="wahl">${['morgens', 'abends'].map(a => `<button type="button" class="btn leise" data-art="${a}" aria-pressed="${a === art}">${a === 'morgens' ? 'Morgen' : 'Abend'}</button>`).join('')}</div>
      ${FRAGEN[art].map(f => `<label class="regler"><span>${FELDER[f].name}${FELDER[f].hochIstSchwer ? ' <span class="sub">10 = sehr hoch</span>' : ''}</span><output>${werte[f] ? komma(werte[f]) : '–'}</output><input type="range" min="1" max="10" step="1" value="${werte[f] ?? 5}" data-f="${f}"${werte[f] ? '' : ' class="leer"'}></label>`).join('')}
      <button type="button" class="btn breit" data-tun="sichern" ${Object.keys(werte).length ? '' : 'disabled'}>${hat(w, art) ? 'Ändern' : 'Eintragen'}</button></div>`;
    function auswertung(tage) {
      if (tage.length < 3) return '<p class="note">Der Verlauf erscheint ab drei Tagen mit Check-in.</p>';
      const b = beobachtungen(tage);
      return `<div class="wahl drei">${[14, 30, 90].map(n => `<button type="button" class="btn leise" data-tage="${n}" aria-pressed="${n === zeitraum}">${n} Tage</button>`).join('')}</div>
        ${Object.entries(FELDER).map(([f, x]) => { const v = vergleich(tage, f, zeitraum, new Date()); return `<section class="verlauf" data-feld="${f}"><div class="kopf"><b>${x.name}</b><span class="sub">${v.mittel === null ? 'keine Werte' : `Mittel ${komma(v.mittel)}${v.abstand !== null ? Math.abs(v.abstand) < .3 ? ', wie davor' : `, ${komma(Math.abs(v.abstand))} ${v.abstand > 0 ? 'höher' : 'niedriger'} als davor` : ''}`}</span></div>${linie(verlauf(tage, f, zeitraum, new Date()), w)}</section>`; }).join('')}
        <div class="achse sub"><span>${kurzDatum(tagPlus(1 - zeitraum))}</span><span>Skala 1 bis 10</span><span>heute</span></div>
        <h2>Nach Wochentag</h2><div class="rahmen"><table><tr><th></th>${TAGE.map(t => `<th>${t}</th>`).join('')}</tr>${Object.entries(FELDER).map(([f, x]) => `<tr><th>${x.name}</th>${wochentage(tage, f).map(t => `<td>${t.mittel === null ? '·' : t.mittel.toFixed(1).replace('.', ',')}</td>`).join('')}</tr>`).join('')}</table></div><p class="note">Mittelwerte über alle Check-ins, ab drei Werten je Tag.</p>
        <h2>Was zusammen auftritt</h2>${b.length ? b.map(o => `<div class="karte ruhig">Bei ${FELDER[o.a].name} ab ${komma(o.ab)} lag ${FELDER[o.b].name} ${o.folge ? 'am nächsten Tag ' : ''}im Mittel bei <b>${komma(o.hoch)}</b>, darunter bei <b>${komma(o.tief)}</b>. <span class="sub">${o.nHoch} gegen ${o.nTief} Tage</span></div>`).join('') + '<p class="note">Das zeigt, was zusammen vorkommt, nicht was wovon kommt.</p>' : '<p class="note">Bisher nichts Deutliches. Genannt wird nur, was sich über mindestens 16 Tage klar unterscheidet.</p>'}`;
    }
    function zeichne() {
      const wartet = geraet(w).length;
      flaeche.innerHTML = eintragen() + `<p class="meldung" role="status">${w.esc(meldung)}</p>`
        + (wartet && skript ? `<button type="button" class="btn leise breit" data-tun="uebertragen">${wartet === 1 ? 'Einen Check-in' : `${wartet} Check-ins`} in die Tabelle übertragen</button>` : wartet ? `<p class="note">${wartet === 1 ? 'Ein Check-in liegt' : `${wartet} Check-ins liegen`} nur auf diesem Gerät. In die Tabelle „Logbuch“ kommen sie, sobald das Google-Skript diesen Teil kennt.</p><button type="button" class="btn leise" data-tun="kopieren">Zum Sichern kopieren</button>` : '')
        + '<h2>Verlauf</h2>' + auswertung(jeTag(zusammen(tabelle(w), geraet(w))));
    }
    async function senden(zeile) {
      await w.skript({ art: 'schreiben', datum: zeile[0], was: zeile[1], werte: zeile[2] });
      w.speicher.schreib('_tabelle', zusammen(tabelle(w), [zeile]));
      // Nur genau diese Fassung ist angekommen; wurde sie inzwischen geändert, bleibt die neue liegen.
      w.speicher.schreib('_geraet', geraet(w).filter(z => z.join() !== zeile.join()));
    }
    flaeche.addEventListener('input', e => {
      const f = e.target.dataset.f;
      if (!f) return;
      werte[f] = +e.target.value; e.target.previousElementSibling.textContent = werte[f]; e.target.classList.remove('leer');
      flaeche.querySelector('[data-tun=sichern]').disabled = false;
    });
    // Ein Tipp genau auf die Mitte ändert den Regler nicht, soll aber als „5“ gelten.
    flaeche.addEventListener('pointerup', e => { if (e.target.dataset?.f && werte[e.target.dataset.f] === undefined) e.target.dispatchEvent(new Event('input', { bubbles: true })); });
    flaeche.addEventListener('click', async e => {
      const b = e.target.closest('button'), tun = b?.dataset.tun;
      if (!b) return;
      if (b.dataset.art) { art = b.dataset.art; meldung = ''; vorbelegen(); }
      if (b.dataset.tage) { zeitraum = +b.dataset.tage; w.speicher.schreib('_zeitraum', zeitraum); }
      if (tun === 'sichern') {
        const zeile = [tagPlus(0), art, schreibeWerte(art, werte)];
        w.speicher.schreib('_geraet', zusammen(geraet(w), [zeile]));
        meldung = 'Gespeichert.';
        zeichne();
        if (skript !== false) try { await senden(zeile); meldung = 'In der Tabelle gespeichert.'; } catch { meldung = 'Auf diesem Gerät gespeichert.'; }
      }
      if (tun === 'uebertragen') {
        b.disabled = true;
        let offen = 0; // einer, der nicht geht, hält die übrigen nicht auf
        for (const z of geraet(w)) try { await senden(z); } catch { offen++; }
        meldung = offen ? 'Nicht alles ließ sich übertragen. Der Rest bleibt auf diesem Gerät.' : 'Alles übertragen.';
      }
      if (tun === 'kopieren') { try { await navigator.clipboard.writeText(geraet(w).map(z => z.join('\t')).join('\n')); meldung = 'Kopiert.'; } catch { meldung = 'Kopieren ist hier nicht möglich.'; } }
      if (!w.ende.aborted) zeichne();
    });
    // Finger oder Maus auf einem Verlauf: Tag und Wert zeigen
    const zeigen = e => {
      const s = e.target.closest?.('.verlauf');
      if (!s) return;
      const r = s.querySelector('svg').getBoundingClientRect(), daten = verlauf(jeTag(zusammen(tabelle(w), geraet(w))), s.dataset.feld, zeitraum, new Date());
      const i = Math.max(0, Math.min(daten.length - 1, Math.round(((e.clientX - r.left) / r.width * B - 6) / ((B - 12) / (daten.length - 1))))), t = daten[i], g = s.querySelector('.zeiger');
      g.setAttribute('visibility', 'visible'); g.setAttribute('transform', `translate(${6 + i * (B - 12) / (daten.length - 1)} 0)`);
      g.querySelector('circle').setAttribute('cy', t.wert === null ? -20 : H - 8 - (t.wert - 1) * (H - 16) / 9);
      s.querySelector('.sub').textContent = `${kurzDatum(t.datum)} ${t.wert === null ? 'kein Eintrag' : komma(t.wert)}`;
    };
    flaeche.addEventListener('pointermove', zeigen); flaeche.addEventListener('pointerdown', zeigen);
    vorbelegen(); zeichne();
    w.skript({ art: 'lesen' }).then(r => { if (!Array.isArray(r?.zeilen)) throw new Error('leer'); skript = true; w.speicher.schreib('_tabelle', r.zeilen.slice(-800)); }).catch(() => { skript = false; })
      .then(() => { if (w.ende.aborted) return; if (!Object.keys(werte).length) vorbelegen(); zeichne(); });
  },
  // Bewusst ohne Werte: „Heute“ sieht auch, wer neben dir steht.
  karte(flaeche, w) {
    const text = () => { const art = artJetzt(new Date()); return hat(w, art) || !erinnern(new Date()) ? '' : `Noch kein Check-in für heute ${art === 'morgens' ? 'Morgen' : 'Abend'}.`; };
    const zeichne = () => { flaeche.textContent = artJetzt(new Date()) === 'abends' && w.istAn('abendrunde') ? '' : text(); };
    biete(w, text);
    w.beiAenderung(zeichne);
    zeichne();
  }
};
