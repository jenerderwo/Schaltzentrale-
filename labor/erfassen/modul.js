import { dueString } from '../../logik/parse.js';
import { neueFaelligkeit, wannText } from '../../logik/aufgaben.js';
import { aufgabenAus, geteilt } from './logik.js';

const FEHLER = {
  'not-allowed': 'Das Mikrofon ist für diese App nicht erlaubt. Das änderst du in den Browser-Einstellungen der Seite.',
  'audio-capture': 'Es wurde kein Mikrofon gefunden.', network: 'Die Spracherkennung braucht Netz.', 'no-speech': 'Ich habe nichts gehört.'
};

export default {
  id: 'erfassen', name: 'Erfassen',
  kurz: 'Mehrere Aufgaben auf einmal sprechen, tippen oder aus anderen Apps teilen.',
  stil: 'stil.css', hosts: [],
  seite(flaeche, w) {
    const Erkennung = globalThis.SpeechRecognition || globalThis.webkitSpeechRecognition, start = w.start || {};
    const von = geteilt(start);
    let link = von.link, hoert = null;
    flaeche.innerHTML = `<textarea rows="4" aria-label="Aufgaben" placeholder="Morgen um halb acht Paket abholen, außerdem Freitag Alex anrufen"></textarea>
      <div class="link" hidden><span class="sub"></span><button type="button" class="btn leise" data-tun="ohne">Entfernen</button></div>
      <ul class="list"></ul>
      <p class="meldung" role="status"></p>
      <div class="unten"><button type="button" class="btn leise" data-tun="sprechen" aria-pressed="false"><svg viewBox="0 0 24 24" aria-hidden="true"><rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/></svg><span>Sprechen</span></button><button type="button" class="btn" data-tun="anlegen" disabled>Anlegen</button></div>
      <p class="note">Jede Zeile wird eine Aufgabe. Auch „außerdem“, „und dann“ und „nächste Aufgabe“ trennen.</p>`;
    const $ = s => flaeche.querySelector(s), feld = $('textarea'), sprechen = $('[data-tun=sprechen]'), sag = t => { $('.meldung').textContent = t; };
    // Geteiltes lässt einen angefangenen Entwurf unberührt; er kommt nach dem Anlegen zurück.
    let fremd = !!(von.inhalt || von.link);
    feld.value = fremd ? von.inhalt : w.speicher.lies('_entwurf', '');
    sprechen.hidden = !Erkennung;

    const liste = () => aufgabenAus(feld.value, new Date());
    function zeichne() {
      const l = liste(), jetzt = new Date();
      $('.list').innerHTML = l.map(a => `<li><b>${w.esc(a.titel)}</b><span class="sub">${w.esc(wannText(a, jetzt))}</span></li>`).join('');
      const knopf = $('[data-tun=anlegen]');
      knopf.disabled = !l.length; knopf.textContent = l.length > 1 ? `${l.length} Aufgaben anlegen` : 'Anlegen';
      $('.link').hidden = !link; $('.link .sub').textContent = link ? `Mit Link: ${link}` : '';
    }
    function anlegen() {
      const l = liste();
      if (!l.length) return;
      if (l.length > 20) return sag('Bitte höchstens 20 Aufgaben auf einmal.');
      // Der geteilte Link gehört zur ersten Aufgabe und landet in deren Beschreibung.
      w.aufgabe.neu(l.map((r, i) => ({ inhalt: r.titel, dueString: dueString(r), faellig: r.datum ? neueFaelligkeit('', r.datum, r.zeit) : '', serie: !!r.serie, notiz: [r.bis ? 'Frist: bis ' + wannText({ ...r, bis: false, zeit: null }, new Date()).replace(/^.*\((.*)\)$/, '$1') : '', i ? '' : link].filter(Boolean).join('\n') })));
      if (!fremd) w.speicher.loesche('_entwurf');
      feld.value = w.speicher.lies('_entwurf', ''); fremd = false; link = ''; sag(''); zeichne();
    }

    function hoeren() {
      if (hoert) return hoert.stop();
      if (!w.speicher.lies('_stimmeOk')) { // einmal sagen, wohin die Stimme geht
        w.speicher.schreib('_stimmeOk', true);
        return sag('Zum Erkennen schickt der Browser deine Stimme an Google, wie die Tastatur beim Diktieren. Tippe noch einmal, wenn das für dich passt.');
      }
      const e = hoert = new Erkennung(), vorher = feld.value.trim();
      Object.assign(e, { lang: 'de-DE', interimResults: true, continuous: false });
      // Jedes Sprechen beginnt eine neue Zeile, also eine neue Aufgabe.
      e.onresult = x => { const t = [...x.results].map(r => r[0].transcript).join(' ').trim(); feld.value = [vorher, t].filter(Boolean).join('\n'); merken(); zeichne(); };
      e.onerror = x => { if (x.error !== 'aborted') sag(FEHLER[x.error] || 'Die Spracherkennung klappt gerade nicht. Das Mikrofon der Tastatur geht auch.'); };
      e.onend = () => { hoert = null; zustand(); };
      sag(''); zustand();
      try { e.start(); } catch { hoert = null; zustand(); }
    }
    function zustand() { sprechen.setAttribute('aria-pressed', !!hoert); sprechen.querySelector('span').textContent = hoert ? 'Ich höre zu …' : 'Sprechen'; }
    const merken = () => fremd || w.speicher.schreib('_entwurf', feld.value.slice(0, 5000));

    feld.addEventListener('input', () => { sag(''); merken(); zeichne(); });
    flaeche.addEventListener('click', e => {
      const tun = e.target.closest('button')?.dataset.tun;
      if (tun === 'anlegen') { hoert?.abort(); anlegen(); }
      if (tun === 'sprechen') hoeren();
      if (tun === 'ohne') { link = ''; zeichne(); }
    });
    zeichne();
    if (start.sprechen && Erkennung) hoeren(); else feld.focus();
    return () => hoert?.abort();
  }
};
