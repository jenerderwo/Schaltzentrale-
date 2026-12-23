// Klopfton: Ansicht und Mikrofon. Rechnung in logik.js. Die Aufnahme bleibt im Arbeitsspeicher und wird nirgends gespeichert.
import * as l from './logik.js';

const LAENGE = 32768, KLOPFER = 3, WARTE = 30000;

export default {
  id: 'klopfton',
  name: 'Klopfton',
  kurz: 'Hört Klopftöne, vergleicht vorher und nachher und schätzt, wie steif ein Deckenholz ist.',
  stil: 'stil.css',
  hosts: [],

  seite(flaeche, w) {
    const { esc } = w;
    let strom = null, ton = null, takt = 0, zustand = '', aufnahmen = [], messung = null, davor = null, offen = '';
    const $ = q => flaeche.querySelector(q);
    const bretter = () => w.speicher.namen().filter(n => n.startsWith('brett-')).sort().map(n => ({ id: n, ...w.speicher.lies(n) }));
    const sichere = ({ id, ...b }) => w.speicher.schreib(id, b);
    const alsZahlen = b => Object.fromEntries(['laenge', 'breite', 'dicke', 'gewicht', 'laengs', 'quer'].map(k => [k, typeof b[k] === 'number' ? b[k] : l.zahl(b[k])]));
    flaeche.innerHTML = '<div class="hoeren"></div><div class="bretter"></div>';

    // ---------- Zuhören ----------
    function stopp() { clearInterval(takt); strom?.getTracks().forEach(t => t.stop()); ton?.close(); strom = ton = null; }
    async function start() {
      zustand = 'fragt'; zeichneHoeren();
      let neu;
      // Ohne die Filter fürs Telefonieren, sie schlucken genau die tiefen Töne
      try { neu = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } }); }
      catch { zustand = ''; zeichneHoeren(); return w.melde('Das Mikrofon ist nicht freigegeben.'); }
      if (w.ende.aborted || document.hidden) { neu.getTracks().forEach(t => t.stop()); zustand = ''; return w.ende.aborted ? undefined : zeichneHoeren(); }
      strom = neu; ton = new AudioContext(); await ton.resume();
      const mess = ton.createAnalyser(); mess.fftSize = LAENGE; mess.smoothingTimeConstant = 0;
      ton.createMediaStreamSource(strom).connect(mess);
      const probe = new Float32Array(LAENGE), rate = ton.sampleRate, dauer = LAENGE / rate * 1000, kurz = Math.round(rate * 0.03), beginn = performance.now();
      let ruhe = 0.002, klopf = 0, pause = beginn + 400;
      aufnahmen = []; zustand = 'hoert'; zeichneHoeren();
      takt = setInterval(() => {
        const jetzt = performance.now();
        mess.getFloatTimeDomainData(probe);
        if (klopf) {
          // Warten, bis der ganze Klang im Puffer liegt, dann beginnt die Probe kurz nach dem Anschlag
          if (jetzt - klopf < dauer - 40) return;
          aufnahmen.push(l.spektrum(probe, rate)); klopf = 0; pause = jetzt + 250;
          if (aufnahmen.length === KLOPFER) return fertig();
          return zeichneHoeren();
        }
        if (jetzt - beginn > WARTE) return fertig();
        const laut = l.lautstaerke(probe, LAENGE - kurz);
        if (jetzt < pause) { ruhe = Math.max(0.0005, laut); return; }
        if (laut > Math.max(0.008, ruhe * 5)) klopf = jetzt; else ruhe = ruhe * 0.95 + laut * 0.05;
      }, 20);
    }
    function fertig() {
      stopp(); zustand = '';
      if (!aufnahmen.length) { zeichneHoeren(); return w.melde('Ich habe kein Klopfen gehört. Geh näher heran.'); }
      const { schritt } = aufnahmen[0], werte = new Float64Array(aufnahmen[0].werte.length);
      for (const a of aufnahmen) { const h = Math.max(...a.werte) || 1; a.werte.forEach((x, i) => { werte[i] += x / h; }); }
      davor = messung; messung = { schritt, werte, toene: l.spitzen({ schritt, werte }) };
      zeichne();
    }

    // ---------- Darstellung ----------
    const brettOffen = () => bretter().find(b => b.id === offen);
    function bildTon() {
      const { schritt, werte, toene } = messung, bis = 600, h = Math.max(...werte) || 1, x = hz => 10 + hz / bis * 300;
      const punkte = [];
      for (let i = Math.ceil(30 / schritt); i * schritt <= bis && i < werte.length; i++) punkte.push(`${x(i * schritt).toFixed(1)},${(100 - werte[i] / h * 84).toFixed(1)}`);
      const b = brettOffen(), baender = b ? ['laengs', 'quer'].map(a => l.erwartet(alsZahlen(b), a)).filter(Boolean).map(([a, e]) => `<rect class="band" x="${x(Math.min(bis, a))}" y="10" width="${Math.max(0, x(Math.min(bis, e)) - x(Math.min(bis, a)))}" height="90"/>`).join('') : '';
      return `<svg class="bildton" viewBox="0 0 320 118" role="img" aria-label="Lautstärke je Frequenz">${baender}<polygon class="kurve" points="${x(30)},100 ${punkte.join(' ')} ${x(bis)},100"/>${[100, 200, 300, 400, 500].map(f => `<line class="strich" x1="${x(f)}" x2="${x(f)}" y1="100" y2="103"/><text x="${x(f)}" y="114" font-size="10" text-anchor="middle">${f}</text>`).join('')}${toene.slice(0, 3).filter(t => t.hz < bis).map((t, i) => `<text x="${x(t.hz)}" y="${Math.max(9, 97 - t.anteil * 84)}" font-size="10" text-anchor="middle">${i + 1}</text>`).join('')}</svg>`;
    }
    function zeichneHoeren() {
      const b = brettOffen(), z = b && alsZahlen(b);
      const passt = t => z ? ['laengs', 'quer'].filter(a => { const e = l.erwartet(z, a); return e && t.hz >= e[0] && t.hz <= e[1]; }) : [];
      $('.hoeren').innerHTML = `<div class="karte ${zustand === 'hoert' ? 'ruhig' : ''}">${zustand === 'hoert' ? `<div class="gross">Jetzt klopfen</div>${aufnahmen.length} von ${KLOPFER} gehört<div class="knoepfe"><button class="btn leise" type="button" data-tun="stopp">Aufhören</button></div>`
        : `<p>Halt das Handy dicht ans Holz und klopf dreimal mit der Fingerkuppe, mit einer Sekunde Pause.</p><button class="btn breit" type="button" data-tun="start" ${zustand ? 'disabled' : ''}>${messung ? 'Noch einmal zuhören' : 'Zuhören'}</button>`}</div>
        ${messung ? `${bildTon()}<ul class="list">${messung.toene.map(t => { const p = passt(t); return `<li class="ton"><b>${l.de(t.hz, 1)} Hz</b><span>${esc(l.tonText(t.hz))}${p.length ? `<span class="sub passt">passt ${p.map(a => a === 'laengs' ? 'längs' : 'quer').join(' und ')}</span>` : ''}</span>${b ? `<span class="nimm"><button class="btn leise" type="button" data-nimm="laengs" data-hz="${t.hz}">längs</button><button class="btn leise" type="button" data-nimm="quer" data-hz="${t.hz}">quer</button></span>` : ''}</li>`; }).join('')}</ul>
          ${b ? `<p class="sub">Die grünen Bereiche zeigen, wo der Ton von „${esc(b.name)}“ etwa liegen sollte. Tippe an, zu welcher Richtung ein Ton gehört.</p>` : ''}
          ${davor ? `<p class="sub">Davor: ${davor.toene.slice(0, 3).map(t => l.de(t.hz, 1) + ' Hz').join(', ')}</p>` : ''}` : ''}`;
    }
    const FELDER = [['laenge', 'Länge zur Faser (mm)'], ['breite', 'Breite (mm)'], ['dicke', 'Dicke (mm)'], ['gewicht', 'Gewicht (g)'], ['laengs', 'Ton längs (Hz)'], ['quer', 'Ton quer (Hz)']];
    function kurzwerte(b) {
      const r = l.brettwerte(alsZahlen(b));
      return r ? `${l.de(r.dichte)} kg/m³${r.laengs ? `, ${l.de(r.laengs.steif, 1)} GPa längs` : ''}` : 'noch ohne Maße';
    }
    function ergebnis(b, alle) {
      const z = alsZahlen(b), r = l.brettwerte(z);
      if (!r) return '<p class="note">Mit Maßen und Gewicht rechne ich die Dichte, mit den Tönen die Steifigkeit.</p>';
      const teile = [`Dichte <b>${l.de(r.dichte)} kg/m³</b>`, r.laengs && `Steif längs <b>${l.de(r.laengs.steif, 1)} GPa</b>`, r.quer && `Steif quer <b>${l.de(r.quer.steif, 2)} GPa</b>`, r.abstrahlung && `Leicht und steif zugleich: <b>${l.de(r.abstrahlung, 1)}</b> <span class="sub">(höher ist besser, gute Fichte etwa 11 bis 14)</span>`].filter(Boolean);
      const andere = r.laengs ? alle.filter(x => x.id !== b.id).map(x => ({ x, g: l.gleichSteif(r, z.dicke, l.brettwerte(alsZahlen(x))) })).filter(o => o.g) : [];
      return `<div class="karte">${teile.map(t => `<div>${t}</div>`).join('')}</div>${andere.length ? `<h3>So steif wie dieses bei ${l.de(z.dicke, 2)} mm</h3>${andere.map(({ x, g }) => `<div>${esc(x.name)}: <b>${l.de(g.dicke, 2)} mm</b> <span class="sub">${Math.round(g.gewicht * 100) === 100 ? 'gleich schwer' : `${Math.abs(Math.round((g.gewicht - 1) * 100))} % ${g.gewicht > 1 ? 'schwerer' : 'leichter'}`}</span></div>`).join('')}` : ''}`;
    }
    function zeichneBretter() {
      const alle = bretter();
      $('.bretter').innerHTML = `<h2>Bretter vergleichen</h2>${alle.length ? `<ul class="list">${alle.map(b => { const auf = b.id === offen; return `<li data-id="${esc(b.id)}"><button type="button" class="kopf" data-tun="auf" aria-expanded="${auf}"><span><b>${esc(b.name)}</b><span class="sub kurzwerte">${kurzwerte(b)}</span></span><span aria-hidden="true">${auf ? '▴' : '▾'}</span></button>
        ${auf ? `<div class="innen"><label>Name<input data-f="name" maxlength="40" value="${esc(b.name)}"></label><div class="paar">${FELDER.map(([k, t]) => `<label>${t}<input data-f="${k}" inputmode="decimal" value="${esc(typeof b[k] === 'number' ? l.de(b[k], 2).replace('.', '') : b[k] ?? '')}"></label>`).join('')}</div><div class="erg" aria-live="polite">${ergebnis(b, alle)}</div><div class="knoepfe"><button class="btn leise" type="button" data-tun="weg">Löschen</button></div></div>` : ''}</li>`; }).join('')}</ul>` : '<p class="note">Leg für jede Deckenhälfte ein Brett an. Es muss rechteckig und überall gleich dick sein.</p>'}
        <div class="knoepfe"><button class="btn leise" type="button" data-tun="neu">Brett anlegen</button></div>
        <details><summary>So misst du richtig</summary><p>Längs: Halt das Brett zwischen zwei Fingern, ein knappes Viertel der Länge vom Ende (22 %) entfernt, und klopf in die Mitte.</p><p>Quer: genauso, aber ein knappes Viertel der Breite vom Rand.</p><p>Der richtige Ton klingt klar nach. Wandert der Haltepunkt und der Ton bleibt gleich hell, ist er es. Sehr tiefe Töne unter etwa 80 Hz hören manche Handys schlecht.</p></details>`;
    }
    const zeichne = () => { zeichneHoeren(); zeichneBretter(); };

    flaeche.addEventListener('click', e => {
      const b = e.target.closest('button'), id = b?.closest('[data-id]')?.dataset.id;
      if (!b) return;
      if (b.dataset.nimm) { const x = brettOffen(); if (!x) return; sichere({ ...x, [b.dataset.nimm]: Math.round(+b.dataset.hz * 10) / 10 }); zeichne(); return w.melde(`${b.dataset.nimm === 'laengs' ? 'Längston' : 'Querton'} übernommen`, () => { sichere(x); zeichne(); }); }
      ({
        start, stopp: fertig,
        auf() { offen = offen === id ? '' : id; zeichne(); },
        neu() { offen = 'brett-' + Date.now().toString(36) + 'b'; sichere({ id: offen, name: `Brett ${bretter().length + 1}` }); zeichne(); },
        weg() { const x = brettOffen(); w.speicher.loesche(id); offen = ''; zeichne(); w.melde('Gelöscht', () => { sichere(x); zeichne(); }); }
      })[b.dataset.tun]?.();
    });
    flaeche.addEventListener('input', e => {
      const f = e.target.dataset.f, b = brettOffen();
      if (!f || !b) return;
      const t = e.target.value.slice(0, f === 'name' ? 40 : 12), zeile = e.target.closest('[data-id]');
      const neu = { ...b, [f]: f === 'name' ? t.trim() || 'Brett' : Number.isNaN(l.zahl(t)) ? t : l.zahl(t) };
      sichere(neu); zeile.querySelector('.kopf b').textContent = neu.name; zeile.querySelector('.kurzwerte').innerHTML = kurzwerte(neu); $('.erg').innerHTML = ergebnis(neu, bretter()); if (messung) zeichneHoeren();
    });
    // App im Hintergrund: Mikrofon sofort aus, schon Gehörtes wird noch ausgewertet
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden || !strom) return;
      if (aufnahmen.length) return fertig();
      stopp(); zustand = ''; zeichneHoeren();
    }, { signal: w.ende });
    w.beiAenderung(() => { if (!flaeche.querySelector('input:focus')) zeichneBretter(); });
    zeichne();
    return stopp;
  }
};
