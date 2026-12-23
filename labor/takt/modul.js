import { GRENZEN, VORGABE, begrenze, laufwerk, tempoWort, tippen } from './logik.js';

export default {
  id: 'takt',
  name: 'Metronom',
  kurz: 'Metronom mit stillen Takten, langsam steigendem Tempo und gemerkten Stücken.',
  stil: 'stil.css',

  seite(flaeche, w) {
    const $ = s => flaeche.querySelector(s);
    let e = { ...VORGABE, ...w.speicher.lies('_letzte', {}) }, laeuft = null, wach = null;
    const tipp = tippen();
    const stueckNamen = () => w.speicher.namen().filter(n => n.startsWith('stueck-'));
    const waehle = (feld, liste) => `<div class="wahl" role="group">${liste.map(([wert, text]) => `<button type="button" data-feld="${feld}" data-wert="${wert}" aria-pressed="${e[feld] === wert}">${text}</button>`).join('')}</div>`;

    function zeichne() {
      flaeche.innerHTML = `<div class="kopf"><div class="gross" id="bpm">${e.bpm}</div><div class="sub" id="wort">${tempoWort(e.bpm)}</div>
          <div class="punkte" id="punkte">${Array.from({ length: e.schlaege }, () => '<i></i>').join('')}</div></div>
        <div class="tempo"><button type="button" data-um="-5">−5</button><button type="button" data-um="-1">−1</button><button type="button" data-um="1">+1</button><button type="button" data-um="5">+5</button></div>
        <input id="regler" type="range" min="${GRENZEN[0]}" max="${GRENZEN[1]}" value="${e.bpm}" aria-label="Tempo">
        <div class="knoepfe"><button class="btn start" type="button" data-tun="start">${laeuft ? 'Stopp' : 'Start'}</button><button class="btn leise" type="button" data-tun="tippen">Tempo tippen</button></div>
        <h3>Schläge im Takt</h3>${waehle('schlaege', [2, 3, 4, 5, 6, 7].map(n => [n, n]))}
        <h3>Unterteilung</h3>${waehle('teilung', [[1, 'keine'], [2, 'Achtel'], [3, 'Triolen'], [4, 'Sechzehntel']])}
        <h3>Stille Takte</h3>${waehle('still', [[0, 'aus'], [1, 'jeder vierte'], [2, 'zwei an, zwei aus']])}
        <p class="note">In den stillen Takten zählst du selbst. Danach hörst du, ob du noch im Tempo bist.</p>
        <h3>Langsam steigern</h3>${waehle('schritt', [[0, 'aus'], [1, '+1'], [2, '+2'], [5, '+5']])}
        ${e.schritt ? `<div class="zwei"><div><label for="alle">alle … Takte</label><input id="alle" type="number" inputmode="numeric" min="1" max="64" value="${e.alle}"></div><div><label for="ziel">bis Tempo</label><input id="ziel" type="number" inputmode="numeric" min="${GRENZEN[0]}" max="${GRENZEN[1]}" value="${e.ziel}"></div></div>${e.ziel <= e.bpm ? '<p class="note">Das Ziel liegt nicht über dem Tempo, deshalb bleibt es gleich.</p>' : ''}` : ''}
        <h2>Stücke</h2><ul class="list">${stueckNamen().map(n => { const s = w.speicher.lies(n, null); return s && `<li class="stueck"><button type="button" class="lade" data-lade="${w.esc(n)}"><b>${w.esc(s.name)}</b> <span class="sub">${s.bpm} · ${s.schlaege} Schläge</span></button><button type="button" class="weg" data-weg="${w.esc(n)}" aria-label="${w.esc(s.name)} löschen">✕</button></li>`; }).filter(Boolean).join('') || '<li class="note">Noch keins gemerkt.</li>'}</ul>
        <form class="merken"><input id="name" maxlength="60" placeholder="Name des Stücks" aria-label="Name des Stücks"><button class="btn leise">Merken</button></form>`;
    }
    const merke = () => w.speicher.schreib('_letzte', e);
    function setze(neu) {
      e = { ...e, ...neu }; merke();
      if (laeuft) { stopp(); start(); }
      zeichne();
    }
    /** Der Klick wird im Voraus geplant: Die Uhr des Tons ist genau, die der Seite nicht. */
    function start() {
      const ton = new AudioContext(), naechster = laufwerk(e, ton.currentTime + 0.12), bild = [];
      let k = naechster();
      const plane = () => {
        while (k.zeit < ton.currentTime + 0.35) {
          if (!k.still) {
            const o = ton.createOscillator(), g = ton.createGain();
            o.frequency.value = k.neben ? 900 : k.schlag ? 1200 : 1800;
            g.gain.setValueAtTime(k.neben ? 0.15 : k.schlag ? 0.4 : 0.6, k.zeit); g.gain.exponentialRampToValueAtTime(0.001, k.zeit + 0.05);
            o.connect(g).connect(ton.destination); o.start(k.zeit); o.stop(k.zeit + 0.06);
          }
          if (!k.neben) bild.push(k);
          k = naechster();
        }
      };
      let bildNr = 0;
      const male = () => {
        let jetzt = null;
        while (bild.length && bild[0].zeit <= ton.currentTime) jetzt = bild.shift();
        if (jetzt) {
          flaeche.querySelectorAll('#punkte i').forEach((p, i) => { p.className = i === jetzt.schlag ? (jetzt.still ? 'still' : 'an') : ''; });
          if ($('#bpm').textContent !== String(jetzt.bpm)) { $('#bpm').textContent = jetzt.bpm; $('#wort').textContent = tempoWort(jetzt.bpm); }
        }
        bildNr = requestAnimationFrame(male);
      };
      plane(); male();
      const takt = setInterval(plane, 60);
      laeuft = { ende() { clearInterval(takt); cancelAnimationFrame(bildNr); ton.close(); } };
      navigator.wakeLock?.request('screen').then(s => { if (laeuft) { wach?.release(); wach = s; } else s.release(); }, () => {});
    }
    function stopp() { laeuft?.ende(); laeuft = null; wach?.release(); wach = null; }

    flaeche.addEventListener('click', ev => {
      const b = ev.target.closest('button');
      if (!b) return;
      if (b.dataset.um) setze({ bpm: begrenze(e.bpm + Number(b.dataset.um)) });
      if (b.dataset.feld) setze({ [b.dataset.feld]: Number(b.dataset.wert), ...(b.dataset.feld === 'schritt' && e.ziel <= e.bpm ? { ziel: begrenze(e.bpm + 30) } : {}) });
      if (b.dataset.tun === 'start') { if (laeuft) stopp(); else start(); zeichne(); }
      if (b.dataset.tun === 'tippen') { const bpm = tipp(ev.timeStamp); if (bpm) { e.bpm = bpm; merke(); $('#bpm').textContent = bpm; $('#wort').textContent = tempoWort(bpm); $('#regler').value = bpm; if (laeuft) { stopp(); start(); } } }
      if (b.dataset.lade) { const { name, ...s } = w.speicher.lies(b.dataset.lade, {}); setze({ ...VORGABE, ...s }); }
      if (b.dataset.weg) {
        const s = w.speicher.lies(b.dataset.weg, null);
        w.speicher.loesche(b.dataset.weg); zeichne();
        w.melde(`„${s.name}“ gelöscht`, () => { w.speicher.schreib(b.dataset.weg, s); zeichne(); });
      }
    });
    flaeche.addEventListener('input', ev => { if (ev.target.id === 'regler') { $('#bpm').textContent = ev.target.value; $('#wort').textContent = tempoWort(Number(ev.target.value)); } });
    flaeche.addEventListener('change', ev => {
      const v = Math.round(Number(ev.target.value));
      if (ev.target.id === 'regler') setze({ bpm: begrenze(v) });
      if (ev.target.id === 'alle') setze({ alle: Math.min(64, Math.max(1, v || 1)) });
      if (ev.target.id === 'ziel') setze({ ziel: begrenze(v || e.ziel) });
    });
    flaeche.addEventListener('submit', ev => {
      ev.preventDefault();
      const name = $('#name').value.trim();
      if (!name) return w.melde('Gib dem Stück erst einen Namen.');
      w.speicher.schreib(`stueck-${Date.now().toString(36)}x`, { name, ...e });
      zeichne();
    });
    w.beiAenderung(() => { if (!flaeche.querySelector('input:focus')) zeichne(); });
    zeichne();
    return stopp;
  }
};
