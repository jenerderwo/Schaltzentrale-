import { tagPlus } from '../../logik/aufgaben.js';
import { dauer, hm, tagesplan } from '../../logik/tag.js';
import { anbieten, lageJetzt, starteUhr, uhrStand } from './logik.js';

const minuteJetzt = () => { const d = new Date(); return d.getHours() * 60 + d.getMinutes() + d.getSeconds() / 60; };
function zeilen(w) { const d = w.daten(), h = tagPlus(0); return tagesplan(d.termine || [], h, { tag: d.tage?.[h], standards: d.standards, orte: d.orte }).zeilen; }

export default {
  id: 'ruhe', name: 'Ruhige Uhr',
  kurz: 'Im Unterricht nur Uhrzeit, Restzeit und was danach kommt, sonst nichts.',
  stil: 'stil.css', hosts: [],
  seite(flaeche, w) {
    let uhr = w.speicher.lies('_uhr'), wach = null, war = false, ton = null;
    if (uhr && uhr.ende < Date.now()) uhr = null;
    flaeche.innerHTML = `<div class="alles"><div class="mitte">
        <div class="zeit"></div><div class="was"></div>
        <div class="bahn"><div></div></div><div class="rest"></div><div class="danach"></div></div>
      <form class="notiz" hidden><input enterkeyhint="done" autocomplete="off" aria-label="Schnell merken" placeholder="Schnell merken"><button class="btn">Merken</button></form>
      <div class="stellen" hidden>${[5, 10, 15, 20, 30, 45].map(n => `<button type="button" class="btn leise" data-min="${n}">${n}</button>`).join('')}<label><input type="checkbox"> Ton am Ende</label></div>
      <div class="leiste"><button type="button" class="btn leise" data-tun="stellen">Zeit stellen</button><button type="button" class="btn leise" data-tun="notiz">Merken</button><button type="button" class="btn leise" data-tun="dunkel">Dunkel</button><button type="button" class="btn leise" data-tun="zu">Beenden</button></div></div>`;
    const $ = s => flaeche.querySelector(s), alles = $('.alles'), setze = (s, t) => { if ($(s).textContent !== t) $(s).textContent = t; };
    const dunkel = an => { alles.classList.toggle('dunkel', an); $('[data-tun=dunkel]').textContent = an ? 'Wie das Handy' : 'Dunkel'; };
    dunkel(w.speicher.lies('_dunkel', true));
    $('.stellen input').checked = w.speicher.lies('_ton', false);

    function zeichne() {
      const m = minuteJetzt(), l = lageJetzt(zeilen(w), m), u = uhr && uhrStand(uhr, Date.now());
      alles.classList.toggle('gestellt', !!u); alles.classList.toggle('fertig', !!u?.fertig);
      setze('.zeit', u ? u.fertig ? 'Fertig' : u.text : hm(Math.floor(m)));
      setze('.was', u ? hm(Math.floor(m)) + ' Uhr' : l.laeuft ? l.laeuft.titel : 'Gerade ist nichts');
      setze('.rest', !u && l.laeuft ? `noch ${dauer(l.rest)} bis ${hm(l.laeuft.bis)}` : '');
      setze('.danach', u || !l.danach ? '' : `Danach ${hm(l.danach.von)} ${l.danach.titel}`);
      $('.bahn').hidden = !u && !l.laeuft;
      $('.bahn div').style.width = (u ? u.anteil : l.anteil) * 100 + '%';
      setze('[data-tun=stellen]', u ? u.fertig ? 'Zurück zur Uhr' : 'Abbrechen' : 'Zeit stellen');
      if (u?.fertig && !war) { navigator.vibrate?.(200); if (ton) klang(ton); }
      war = !!u?.fertig;
    }
    /** Ein leiser, kurzer Ton. Der Ton-Kanal muss beim Antippen geöffnet werden, sonst sperrt ihn das Handy. */
    function klang(c) {
      const o = c.createOscillator(), g = c.createGain(), t = c.currentTime;
      o.frequency.value = 528; g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(.25, t + .05); g.gain.exponentialRampToValueAtTime(.0001, t + 1.6);
      o.connect(g).connect(c.destination); o.start(t); o.stop(t + 1.7);
    }
    async function wachbleiben() { try { wach = await navigator.wakeLock?.request('screen'); if (w.ende.aborted) wach?.release(); } catch { /* ohne geht es auch, der Bildschirm wird dann dunkel */ } }
    flaeche.addEventListener('click', e => {
      const b = e.target.closest('button'), tun = b?.dataset.tun;
      if (b?.dataset.min) {
        uhr = starteUhr(+b.dataset.min, Date.now()); w.speicher.schreib('_uhr', uhr);
        $('.stellen').hidden = true;
        if ($('.stellen input').checked) { ton ||= new AudioContext(); ton.resume(); } else ton = null;
      }
      if (tun === 'stellen') { if (uhr) { uhr = null; w.speicher.loesche('_uhr'); } else { $('.stellen').hidden = !$('.stellen').hidden; $('.notiz').hidden = true; } }
      if (tun === 'notiz') { $('.notiz').hidden = !$('.notiz').hidden; $('.stellen').hidden = true; if (!$('.notiz').hidden) $('.notiz input').focus(); }
      if (tun === 'dunkel') { const an = !alles.classList.contains('dunkel'); w.speicher.schreib('_dunkel', an); dunkel(an); }
      if (tun === 'zu') return w.schliessen();
      zeichne();
    });
    $('.stellen').addEventListener('change', e => w.speicher.schreib('_ton', e.target.checked));
    $('.notiz').addEventListener('submit', e => {
      e.preventDefault();
      const f = $('.notiz input');
      if (f.value.trim()) w.aufgabe.neu({ inhalt: f.value.trim() }); // bewusst ohne Datum: jetzt nicht nachdenken
      f.value = ''; $('.notiz').hidden = true;
    });
    addEventListener('visibilitychange', () => { if (!document.hidden) { wachbleiben(); zeichne(); } }, { signal: w.ende });
    wachbleiben(); zeichne();
    const takt = setInterval(zeichne, 500);
    return () => { clearInterval(takt); wach?.release(); ton?.close(); };
  },
  karte(flaeche, w) {
    const zeichne = () => {
      const m = minuteJetzt(), z = zeilen(w), l = lageJetzt(z, m);
      flaeche.textContent = anbieten(z, m) ? `${l.laeuft.titel} läuft, noch ${dauer(l.rest).replace(/\.$/, '')}. Antippen für die ruhige Uhr.` : '';
    };
    w.beiAenderung(zeichne); // die App meldet sich jede Minute
    zeichne();
  }
};
