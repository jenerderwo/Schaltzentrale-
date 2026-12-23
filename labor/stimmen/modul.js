import { STIMMUNGEN, cent, glaetter, hzVon, lautstaerke, naechsteSaite, naechsterTon, oktavreinheit, reinheitText, ruhigerTon, tonhoehe, tonName, zahl } from './logik.js';

const GRENZE = 3; // ab hier (Cent) gilt eine Saite als gestimmt
const LEISE = 0.004;

/** Mikrofon öffnen und etwa 16-mal in der Sekunde Tonhöhe und Lautstärke melden */
async function hoeren(beiTon) {
  const strom = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } });
  const ton = new AudioContext();
  await ton.resume();
  const mess = ton.createAnalyser();
  mess.fftSize = 4096;
  ton.createMediaStreamSource(strom).connect(mess);
  const x = new Float32Array(mess.fftSize);
  const takt = setInterval(() => {
    mess.getFloatTimeDomainData(x);
    const laut = lautstaerke(x);
    beiTon(laut < LEISE ? null : tonhoehe(x, ton.sampleRate), laut);
  }, 60);
  return () => { clearInterval(takt); strom.getTracks().forEach(t => t.stop()); ton.close(); };
}
const micFehler = e => e.name === 'NotAllowedError' ? 'Das Mikrofon ist gesperrt. Erlaube es in den Einstellungen der App.' : 'Es wurde kein Mikrofon gefunden.';

export default {
  id: 'stimmen',
  name: 'Stimmgerät',
  kurz: 'Stimmt über das Mikrofon und misst die Oktavreinheit, mit der Verschiebung am Steg in Millimetern.',
  stil: 'stil.css',

  seite(flaeche, w) {
    const $ = s => flaeche.querySelector(s);
    let ansicht = 'stimmen', stimmung = STIMMUNGEN.find(s => s.id === w.speicher.lies('stimmung', '')) || STIMMUNGEN[0];
    let kammerton = w.speicher.lies('kammerton', 440), mensur = w.speicher.lies('mensur', 648);
    let fest = null, stopp = null, wartet = false, ruhig = glaetter(), klang = null, zuletzt = 0;
    let rein = w.speicher.lies('_reinheit', {}), saite = 0, stufe = 'flageolett', flageolett = null, messer = null;

    const saiten = (gewaehlt, fertig = () => '') => `<div class="saiten" role="group" aria-label="Saiten">${stimmung.toene.map((t, i) =>
      `<button type="button" data-saite="${i}" aria-pressed="${i === gewaehlt}">${tonName(t)}<small>${fertig(i)}</small></button>`).join('')}</div>`;
    const auswahl = () => `<label for="stimmung">Instrument und Stimmung</label><select id="stimmung">${STIMMUNGEN.map(s => `<option value="${s.id}"${s === stimmung ? ' selected' : ''}>${s.name}</option>`).join('')}</select>`;

    function zeichne() {
      const kopf = `<div class="reiter" role="group" aria-label="Ansicht"><button type="button" data-ansicht="stimmen" aria-pressed="${ansicht === 'stimmen'}">Stimmen</button><button type="button" data-ansicht="reinheit" aria-pressed="${ansicht === 'reinheit'}">Oktavreinheit</button></div>`;
      const mikro = `<button class="btn breit" type="button" data-tun="mikro">${stopp ? 'Mikrofon aus' : 'Mikrofon an'}</button><p class="meldung" id="fehler"></p>`;
      flaeche.innerHTML = kopf + (ansicht === 'stimmen' ? `
        <div class="anzeige" id="anzeige"><div class="ton" id="ton">–</div>
          <svg viewBox="-55 0 110 34" aria-hidden="true"><rect id="ziel" x="-${GRENZE}" y="4" width="${2 * GRENZE}" height="20" rx="2"></rect>${[-50, -25, 0, 25, 50].map(c => `<line x1="${c}" x2="${c}" y1="${c ? 10 : 4}" y2="24"></line><text x="${c}" y="33" text-anchor="middle">${c ? zahl(c, 0) : '0'}</text>`).join('')}<circle id="zeiger" cy="14" cx="0" r="5" visibility="hidden"></circle></svg>
          <div class="wort" id="wort" aria-live="polite">${stopp ? 'Schlag eine Saite an.' : ''}</div></div>
        ${mikro}${saiten(fest)}<p class="note">${fest === null ? 'Das Gerät erkennt die Saite selbst. Tipp eine an, um sie festzuhalten und ihren Ton zu hören.' : 'Die Saite ist festgehalten. Tipp sie noch einmal an, um loszulassen.'}</p>
        ${auswahl()}<label for="kammerton">Kammerton a in Hertz</label><input id="kammerton" type="number" inputmode="numeric" min="415" max="466" value="${kammerton}">`
        : reinheitSeite(mikro));
    }
    function reinheitSeite(mikro) {
      const r = rein[saite], alle = stimmung.toene.map((_, i) => rein[i]);
      return `<p class="note">Spiel zuerst das Flageolett am 12. Bund, dämpf die Saite, dann greif sie im 12. Bund. Frisch gestimmt, mit normalem Druck.</p>
        ${saiten(saite, i => rein[i] ? zahl(rein[i].cent) : '')}
        <div class="anzeige"><div class="schritt" id="schritt"></div><div class="wort" id="wort" aria-live="polite"></div></div>${mikro}
        ${r ? `<div class="karte ${r.gut ? 'ruhig' : 'wichtig'}"><b>${tonName(stimmung.toene[saite])}-Saite</b><br>${reinheitText(r)}</div>` : ''}
        <label for="mensur">Mensur in Millimetern</label><input id="mensur" type="number" inputmode="decimal" min="250" max="1200" step="0.1" value="${mensur}">${auswahl()}
        ${alle.some(Boolean) ? '<div class="knoepfe"><button class="btn leise" type="button" data-tun="kopieren">Messwerte kopieren</button><button class="btn leise" type="button" data-tun="neu">Neues Instrument</button></div>' : ''}
        <p class="note">Die Millimeter sind eine Näherung aus der Saitenlänge. Nach dem Verschieben neu stimmen und noch einmal messen.</p>`;
    }
    const wort = text => { const el = $('#wort'); if (el && el.textContent !== text) el.textContent = text; };

    function zeigeTon(roh) {
      const hz = ruhig(roh), el = $('#anzeige');
      // Klingt die Saite aus, bleibt der letzte Wert kurz stehen, sonst flackert die Anzeige.
      if (hz === null) { if (Date.now() - zuletzt > 2500) { el.className = 'anzeige'; $('#zeiger').setAttribute('visibility', 'hidden'); $('#ton').textContent = '–'; wort('Schlag eine Saite an.'); } return; }
      zuletzt = Date.now();
      const s = fest !== null ? { ton: stimmung.toene[fest], cent: cent(hz, hzVon(stimmung.toene[fest], kammerton)), i: fest } : naechsteSaite(hz, stimmung.toene, kammerton) || naechsterTon(hz, kammerton);
      const gut = Math.abs(s.cent) <= GRENZE;
      el.className = 'anzeige' + (gut ? ' gut' : '');
      $('#ton').textContent = tonName(s.ton);
      $('#zeiger').setAttribute('visibility', 'visible');
      $('#zeiger').setAttribute('cx', Math.max(-50, Math.min(50, s.cent)).toFixed(1));
      wort(gut ? 'Stimmt.' : (s.cent > 0 ? 'Zu hoch, etwas lösen' : 'Zu tief, etwas spannen') + (Math.abs(s.cent) < 100 ? ` (${zahl(Math.abs(s.cent), 0)} Cent)` : ''));
      flaeche.querySelectorAll('.saiten button').forEach((b, i) => b.classList.toggle('klingt', i === s.i));
    }
    function neueMessung() {
      stufe = 'flageolett'; flageolett = null;
      messer = ruhigerTon(hzVon(stimmung.toene[saite] + 12, kammerton));
      schritt();
    }
    function schritt() {
      const el = $('#schritt');
      if (!el) return;
      el.textContent = !stopp ? 'Mikrofon einschalten, dann geht es los.' : stufe === 'flageolett' ? '1. Flageolett am 12. Bund' : '2. Im 12. Bund greifen';
      wort(!stopp ? '' : stufe === 'flageolett' ? 'Klingen lassen, bis es weitergeht.' : 'Flageolett gemessen. Erst dämpfen, dann greifen.');
    }
    function messe(hz, laut) {
      const f = messer.gib(hz, laut);
      if (!f) return;
      if (stufe === 'flageolett') { flageolett = f; stufe = 'gegriffen'; messer.neu(); return schritt(); }
      rein = { ...rein, [saite]: oktavreinheit(flageolett, f, mensur) };
      w.speicher.schreib('_reinheit', rein);
      zeichne(); neueMessung(); messer.neu();
    }
    function tonAus() { klang?.close(); klang = null; }
    function spiele(ton) {
      tonAus();
      klang = new AudioContext();
      const laut = klang.createGain(), t = klang.currentTime;
      laut.gain.setValueAtTime(0, t); laut.gain.linearRampToValueAtTime(0.25, t + 0.02); laut.gain.exponentialRampToValueAtTime(0.001, t + 2.5);
      laut.connect(klang.destination);
      for (const [k, g] of [[1, 1], [2, 0.5], [3, 0.3], [4, 0.15]]) { // Obertöne, damit tiefe Töne auch aus dem Handy hörbar sind
        const o = klang.createOscillator(), v = klang.createGain();
        o.frequency.value = hzVon(ton, kammerton) * k; v.gain.value = g; o.connect(v).connect(laut); o.start(t); o.stop(t + 2.6);
      }
    }
    async function mikro() {
      if (wartet) return; // Doppeltipp: Sonst liefe ein zweites Mikrofon, das niemand mehr ausschaltet.
      if (stopp) { stopp(); stopp = null; zeichne(); return schritt(); }
      wartet = true;
      try {
        stopp = await hoeren((hz, laut) => ansicht === 'stimmen' ? zeigeTon(hz) : messe(hz, laut));
        if (w.ende.aborted || document.hidden) { stopp(); stopp = null; if (w.ende.aborted) return; }
        zeichne(); schritt();
      } catch (e) { stopp = null; if (!w.ende.aborted) $('#fehler').textContent = micFehler(e); }
      finally { wartet = false; }
    }

    flaeche.addEventListener('click', e => {
      const b = e.target.closest('button');
      if (!b) return;
      if (b.dataset.ansicht) { ansicht = b.dataset.ansicht; zeichne(); return neueMessung(); }
      if (b.dataset.saite) {
        const i = +b.dataset.saite;
        if (ansicht === 'reinheit') { saite = i; zeichne(); return neueMessung(); }
        fest = fest === i ? null : i;
        if (fest !== null && !stopp) spiele(stimmung.toene[i]); // bei offenem Mikrofon würde es sich selbst hören
        return zeichne();
      }
      if (b.dataset.tun === 'mikro') mikro();
      if (b.dataset.tun === 'neu') {
        const alt = rein;
        rein = {}; w.speicher.loesche('_reinheit'); zeichne(); neueMessung();
        w.melde('Messwerte gelöscht', () => { rein = alt; w.speicher.schreib('_reinheit', alt); zeichne(); neueMessung(); });
      }
      if (b.dataset.tun === 'kopieren') {
        const text = `Oktavreinheit, Mensur ${zahl(mensur)} mm\n` + stimmung.toene.map((t, i) => rein[i] ? `${tonName(t)} (${i + 1}. von tief): ${reinheitText(rein[i])}` : '').filter(Boolean).join('\n');
        navigator.clipboard.writeText(text).then(() => w.melde('Messwerte kopiert'), () => w.melde('Kopieren ging nicht'));
      }
    });
    flaeche.addEventListener('change', e => {
      const v = Number(e.target.value);
      if (e.target.id === 'stimmung') { stimmung = STIMMUNGEN.find(s => s.id === e.target.value); fest = null; saite = 0; rein = {}; w.speicher.loesche('_reinheit'); w.speicher.schreib('stimmung', stimmung.id); }
      if (e.target.id === 'kammerton' && v >= 415 && v <= 466) w.speicher.schreib('kammerton', kammerton = v);
      if (e.target.id === 'mensur' && v >= 250 && v <= 1200) {
        w.speicher.schreib('mensur', mensur = v);
        rein = Object.fromEntries(Object.entries(rein).map(([i, r]) => [i, oktavreinheit(1, 2 ** (r.cent / 1200), v)]));
        w.speicher.schreib('_reinheit', rein);
      }
      zeichne(); neueMessung();
    });
    // Im Hintergrund nicht weiter zuhören
    document.addEventListener('visibilitychange', () => { if (document.hidden && stopp) mikro(); }, { signal: w.ende });
    zeichne(); neueMessung();
    return () => { stopp?.(); tonAus(); };
  }
};
