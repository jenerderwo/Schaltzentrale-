import { ankunftText, countdown, fuerKarte, liveAnfrage, liveSinnvoll, naechster, wegeAm, zuSpaet } from './logik.js';
import { orteAus, ortsUrl, rat, stunden, vorhersageUrl, wetterFuer } from './wetter.js';
import { auswahl, lage } from './fahrplan.js';
import { tagPlus } from '../../logik/aufgaben.js';
import { hm } from '../../logik/tag.js';

const WETTER_ALLE = 60, LIVE_ALLE = 110; // Minuten bzw. Sekunden bis zur nächsten Abfrage
const minuteJetzt = () => { const d = new Date(); return d.getHours() * 60 + d.getMinutes(); };
const uhrzeit = ms => { const d = new Date(ms); return hm(d.getHours() * 60 + d.getMinutes()); };

/** Alles, was Karte und Seite gemeinsam brauchen. Netzabfragen melden sich mit neu(), wenn etwas da ist. */
function kern(w, neu) {
  let wetterLaeuft = false, liveLaeuft = false, wetterFehler = false, liveFehler = '', zuletzt = 0, wetterVersuch = 0;
  const ortSchluessel = o => o ? `${o.breite}|${o.laenge}` : '';
  const k = {
    ort: () => w.speicher.lies('ort'),
    liveAn: () => w.speicher.lies('live', false),
    lies() {
      const daten = w.daten(), heute = daten.heute || tagPlus(0), jetzt = minuteJetzt();
      const morgenTag = tagPlus(1, new Date(heute + 'T12:00')), ort = k.ort(), gespeichert = w.speicher.lies('_wetter');
      const vorhersage = ort && gespeichert?.ort === ortSchluessel(ort) ? gespeichert : null;
      const mitWetter = (l, tag) => l.map(x => ({ ...x, wetter: vorhersage ? wetterFuer(vorhersage.stunden, tag, x.von, x.bis) : null }));
      const h = mitWetter(wegeAm(daten, heute), heute), m = mitWetter(wegeAm(daten, morgenTag), morgenTag), n = naechster(h, m, jetzt);
      const live = w.speicher.lies('_live'), gilt = n && k.liveAn() && liveSinnvoll(n, jetzt) && live?.id === n.weg.id && Date.now() - live.um < 10 * 60000;
      return { heute, morgenTag, jetzt, h, m, n, vorhersage, stand: gilt ? { ...lage(n.weg.teile, live.antwort, heute), um: live.um } : null };
    },
    async laden() {
      const ort = k.ort(), alt = w.speicher.lies('_wetter');
      if (ort && !wetterLaeuft && Date.now() - wetterVersuch > 5 * 60000 && !(alt?.ort === ortSchluessel(ort) && Date.now() - alt.um < WETTER_ALLE * 60000)) {
        wetterLaeuft = true;
        try {
          const l = stunden(await w.hole(vorhersageUrl(ort)));
          if (!l.length) throw new Error('leer');
          w.speicher.schreib('_wetter', { ort: ortSchluessel(ort), um: Date.now(), stunden: l }); wetterFehler = false;
        } catch { wetterFehler = true; wetterVersuch = Date.now(); }
        wetterLaeuft = false;
        if (!w.ende.aborted) neu();
      }
      const s = k.lies(), live = w.speicher.lies('_live');
      if (!k.liveAn() || !liveSinnvoll(s.n, s.jetzt) || liveLaeuft || Date.now() - zuletzt < LIVE_ALLE * 1000 || (live?.id === s.n.weg.id && Date.now() - live.um < LIVE_ALLE * 1000)) return;
      liveLaeuft = true; zuletzt = Date.now();
      try {
        const r = await w.skript(liveAnfrage(s.n.weg, s.heute));
        if (!Array.isArray(r?.live)) throw new Error('Die Fahrplanauskunft antwortet gerade nicht.');
        w.speicher.schreib('_live', { id: s.n.weg.id, um: Date.now(), antwort: r.live }); liveFehler = '';
      } catch (e) { liveFehler = e.message; }
      liveLaeuft = false;
      if (!w.ende.aborted) neu();
    },
    wetterFehler: () => wetterFehler,
    liveFehler: () => liveFehler
  };
  return k;
}
function halteAktuell(zeichne, k) {
  const alles = () => { zeichne(); k.laden(); };
  const t = setInterval(() => { if (!document.hidden) alles(); }, 30000);
  alles();
  return () => clearInterval(t);
}
/** Ohne Live-Daten gilt der Plan (undefined), null heißt: Ankunft ungewiss. */
const plan = stand => stand && stand.stand !== 'unbekannt' ? stand.ankunft : undefined;
const ERNST = ['ausfall', 'anschluss'];

export default {
  id: 'unterwegs',
  name: 'Unterwegs',
  kurz: 'Dein nächster Weg auf einen Blick: wann du losmusst, welches Wetter dich erwartet und ob der Bus pünktlich ist.',
  stil: 'stil.css',
  hosts: ['https://api.open-meteo.com', 'https://geocoding-api.open-meteo.com'],
  // Erfundene Fahrt, die bald losgeht
  beispiel: (() => {
    const h = tagPlus(0), ab = Math.min(21 * 60, Math.max(6 * 60, minuteJetzt() + 14)), z = m => hm(m).padStart(5, '0');
    const t = (id, titel, von, bis, mehr) => ({ id, kalender: 0, titel, beginn: `${h}T${z(von)}`, ende: `${h}T${z(bis)}`, ganztags: false, ort: '', text: '', farbe: '', ...mehr });
    return { termine: [
      t('u1', 'Fahrt von Nordplatz nach Hafen', ab, ab + 31, { text: `${z(ab)} von Musterstadt, Nordplatz Bus 14 Richtung Südtor -> ${z(ab + 11)} Musterstadt, Markt\n${z(ab + 15)} von Musterstadt, Markt Stadtbahn 4 Richtung Messe -> ${z(ab + 31)} Musterstadt, Hafen` }),
      t('u2', 'Treffen', ab + 40, ab + 90, { ort: 'Hafen' })
    ], standards: [{ von: 'Hafen', nach: 'Zuhause', beginn: '', nachEnde: '', abfahrt: '', wegzeit: 35, notiz: 'mit dem Rad' }] };
  })(),
  skriptBeispiel(a) {
    const spaeter = (zeit, n) => hm(+zeit.slice(0, 2) * 60 + +zeit.slice(3) + n).padStart(5, '0'), um = (z, n) => a.datum || a.liste ? `${a.datum || a.liste.find(Boolean).datum}T${spaeter(z, n)}` : '';
    if (a.art === 'live') return { live: a.liste.map((x, i) => x && [{ linie: i ? '4' : '14', richtung: i ? 'Messe' : 'Südtor', soll: um(x.zeit, 2), ist: um(x.zeit, i ? 2 : 7), faelltAus: false, steig: '', steigGeplant: '' }]) };
    return { verbindungen: [8, 23].map(n => ({ teile: [{ linie: 'Bus 11', fuss: false, von: 'Musterstadt, Nordplatz', nach: 'Musterstadt, Hafen', abSoll: um(a.zeit, n), abIst: '', anSoll: um(a.zeit, n + 24), anIst: '', faelltAus: false }] })) };
  },

  seite(flaeche, w) {
    let andere = null, orte = null, suche = false, ortMeldung = '';
    const esc = w.esc;
    const zeichne = () => {
      if (flaeche.querySelector('input:not([type=checkbox]):focus')) return; // David tippt gerade
      const s = k.lies(), { n, stand } = s, ort = k.ort();
      if (andere && andere.id !== n?.weg.id) andere = null;
      const zeile = (x, tag) => `<li class="weg${tag === 'heute' && x.bis <= s.jetzt ? ' vorbei' : ''}"><span class="zeit">${hm(x.von)}</span><span>${esc(x.titel)}${x.wetter ? `<span class="sub">${esc(x.wetter.text)}</span>` : ''}</span></li>`;
      const teile = n?.weg.teile.length ? `<ul class="teile">${(stand?.teile || n.weg.teile).map(t => t.fuss ? `<li><span class="zeit">${hm(t.ab)}</span><span>Fußweg bis ${esc(t.nach)}</span></li>`
        : `<li${t.live?.faelltAus ? ' class="aus"' : ''}><span class="zeit">${hm(t.ab)}${t.verspaetung ? `<b>${t.verspaetung > 0 ? '+' : '−'}${Math.abs(t.verspaetung)}</b>` : ''}</span><span>${esc(t.linie)} ab ${esc(t.von)}${t.live?.steig && t.live.steigGeplant && t.live.steig !== t.live.steigGeplant ? `, heute ${esc(t.live.steig)}` : ''}<span class="sub">an ${hm(t.an)} ${esc(t.nach)}${t.live?.faelltAus ? ' · fällt aus' : ''}</span></span></li>`).join('')}</ul>` : '';
      const warnung = stand ? zuSpaet(n.weg, stand.ankunft) : '', ankunft = plan(stand) === undefined ? n?.weg.bis : stand.ankunft;
      const c = n && countdown(n, s.jetzt, plan(stand)), hatFahrt = n?.tag === 'heute' && n.weg.teile.some(t => !t.fuss);
      const naechste = !n ? `<div class="karte ruhig">${(w.daten().termine || []).length ? 'Heute und morgen steht kein Weg mehr an.' : 'Es sind noch keine Termine geladen.'}</div>`
        : `<div class="karte${stand && (ERNST.includes(stand.stand) || warnung) ? ' wichtig' : ''}"><div class="titel">${esc(n.weg.titel)}</div><div class="gross">${esc(c.gross)}</div><div class="sub">${esc(c.klein)}</div>
          ${n.weg.wetter ? `<p>${esc(n.weg.wetter.text)}</p>` : ''}
          ${stand ? `<p class="lage"><b>${esc(stand.text)}</b>${warnung ? ' ' + esc(warnung) : ''}<span class="sub">Live, Stand ${uhrzeit(stand.um)}</span></p>` : k.liveAn() && k.liveFehler() && liveSinnvoll(n, s.jetzt) ? `<p class="sub">Keine Live-Daten: ${esc(k.liveFehler())}</p>` : ''}
          ${teile || (n.weg.notiz ? `<p class="sub">${esc(n.weg.notiz)}</p>` : '')}
          ${n.tag === 'heute' ? `<div class="knoepfe">${ankunft !== null ? '<button type="button" class="btn leise" data-teilen>Ankunft mitteilen</button>' : ''}${hatFahrt && k.liveAn() ? '<button type="button" class="btn leise" data-andere>Andere Verbindungen</button>' : ''}</div>` : ''}
          ${andere ? `<div class="andere">${andere.laedt ? '<p class="sub">Wird gesucht …</p>' : andere.fehler ? `<p class="sub">${esc(andere.fehler)}</p>` : andere.liste.length ? `<ul class="teile">${andere.liste.map(v => `<li><span class="zeit">${hm(v.ab % 1440)}${v.verspaetung ? `<b>${v.verspaetung > 0 ? '+' : '−'}${Math.abs(v.verspaetung)}</b>` : ''}</span><span>${esc(v.linien)}<span class="sub">an ${hm(v.an % 1440)}, ${v.umstiege === 0 ? 'ohne Umstieg' : v.umstiege === 1 ? '1 Umstieg' : v.umstiege + ' Umstiege'}${v.zuSpaet ? ' · zu spät' : ''}</span></span></li>`).join('')}</ul><p class="sub">Zum Übernehmen die Fahrt in der Fahrplan-App in den Kalender teilen.</p>` : '<p class="sub">Keine andere Verbindung gefunden.</p>'}</div>` : ''}</div>`;
      const kommend = [...s.h.filter(x => x.bis > s.jetzt)], tipp = rat((kommend.length ? kommend : s.m).map(x => ({ zeit: hm(x.von), wetter: x.wetter })));
      const ortsteil = !ort || suche ? `<form autocomplete="off"><label for="ort">${ort ? 'Anderer Ort für das Wetter' : 'Für welchen Ort soll das Wetter gelten?'}</label><div class="paar"><input id="ort" maxlength="60" placeholder="Stadt oder Gemeinde" required><button class="btn">Suchen</button></div><p class="sub">Nur der Ortsname geht an den Wetterdienst, danach nur ein auf etwa 10 Kilometer gerundeter Punkt.</p></form>
          ${orte ? `<div class="knoepfe">${orte.map((o, i) => `<button type="button" class="btn leise" data-ort="${i}">${esc(o.name)}<span class="sub">${esc(o.zusatz)}</span></button>`).join('')}</div>` : ''}<p class="meldung" role="status">${esc(ortMeldung)}</p>`
        : `<p class="sub">Wetter für ${esc(ort.name)}${s.vorhersage ? `, Stand ${uhrzeit(s.vorhersage.um)}` : ''}${k.wetterFehler() ? '. Es konnte gerade nicht neu geladen werden' : ''}. <button type="button" class="klein" data-suche>Ort ändern</button></p>`;
      flaeche.innerHTML = naechste
        + (tipp ? `<div class="karte ruhig">${esc(tipp)}</div>` : '')
        + (s.h.length ? `<h2>Heute</h2><ul class="list">${s.h.map(x => zeile(x, 'heute')).join('')}</ul>` : '')
        + (s.m.length ? `<h2>Morgen</h2><ul class="list">${s.m.map(x => zeile(x, 'morgen')).join('')}</ul>` : '')
        + `<h2>Wetter und Fahrplan</h2>${ortsteil}
        <label class="haken"><input type="checkbox" data-live${k.liveAn() ? ' checked' : ''}><span>Verspätungen live abfragen</span></label>
        <p class="sub">Gilt für Fahrten, die du aus der Fahrplan-App in den Kalender geteilt hast, ab einer Stunde vorher. Haltestelle und Uhrzeit gehen dafür über dein Google-Skript an die Fahrplanauskunft Baden-Württemberg.</p>
        <p class="sub">Wetter: <a href="https://open-meteo.com/" target="_blank" rel="noopener">Open-Meteo.com</a> (CC BY 4.0). Fahrplan: <a href="https://www.mobidata-bw.de/" target="_blank" rel="noopener">MobiData BW, NVBW</a> (Datenlizenz Deutschland 2.0, Namensnennung).</p>`;
    };
    const k = kern(w, zeichne);
    async function andereSuchen() {
      const s = k.lies(), weg = s.n?.weg, f = weg?.teile.filter(t => !t.fuss);
      if (!f?.length) return;
      const ab = Math.max(s.jetzt, s.n.unterwegs ? s.jetzt : weg.von - 15);
      const dies = andere = { id: weg.id, laedt: true, liste: [] };
      zeichne();
      try {
        const r = await w.skript({ art: 'verbindungen', von: f[0].vonVoll, nach: f.at(-1).nachVoll, datum: s.heute, zeit: hm(ab).padStart(5, '0') });
        if (!r?.verbindungen) throw new Error('Die Fahrplanauskunft hat nichts gefunden.');
        dies.liste = auswahl(r.verbindungen, s.heute, { ab, ziel: weg.ziel?.von });
      } catch (e) { dies.fehler = e.message; }
      dies.laedt = false;
      if (!w.ende.aborted) zeichne();
    }
    flaeche.addEventListener('click', async e => {
      const b = e.target.closest('button')?.dataset;
      if (!b) return;
      if ('teilen' in b) {
        const { n, stand } = k.lies(), an = plan(stand) === undefined ? n?.weg.bis : stand.ankunft;
        if (an === undefined || an === null) return;
        const text = ankunftText(an);
        try { if (navigator.share) await navigator.share({ text }); else { await navigator.clipboard.writeText(text); w.melde(`Kopiert: ${text}`); } } catch (x) { if (x.name !== 'AbortError') w.melde('Teilen hat nicht geklappt.'); }
      }
      if ('andere' in b) andereSuchen();
      if ('suche' in b) { suche = true; orte = null; ortMeldung = ''; zeichne(); flaeche.querySelector('#ort').focus(); }
      if (b.ort !== undefined) { w.speicher.schreib('ort', orte[+b.ort]); orte = null; suche = false; zeichne(); k.laden(); }
    });
    flaeche.addEventListener('submit', async e => {
      e.preventDefault();
      const feld = flaeche.querySelector('#ort'), name = feld.value.trim();
      if (!name) return;
      feld.blur();
      try { orte = orteAus(await w.hole(ortsUrl(name))); ortMeldung = orte.length ? '' : `„${name}“ wurde nicht gefunden.`; } catch { orte = null; ortMeldung = 'Der Wetterdienst antwortet gerade nicht.'; }
      if (!w.ende.aborted) zeichne();
    });
    flaeche.addEventListener('change', e => { if ('live' in e.target.dataset) { w.speicher.schreib('live', e.target.checked); zeichne(); k.laden(); } });
    w.beiAenderung(zeichne);
    return halteAktuell(zeichne, k);
  },

  karte(flaeche, w) {
    const zeichne = () => {
      const s = k.lies(), { n, stand } = s;
      if (!fuerKarte(n, s.jetzt)) { flaeche.replaceChildren(); return; } // leer: Die App blendet die Karte aus
      const c = countdown(n, s.jetzt, plan(stand)), warnung = stand ? zuSpaet(n.weg, stand.ankunft) : '';
      flaeche.innerHTML = `<b>${w.esc(n.weg.titel)}</b><div>${n.tag === 'morgen' ? `${w.esc(c.klein.replace('zuerst', 'um ' + c.gross))}` : n.unterwegs ? w.esc(c.klein) : `in ${w.esc(c.gross)} (${hm(n.weg.von)})`}${n.weg.wetter ? ` · ${w.esc(n.weg.wetter.text)}` : ''}</div>${stand && stand.stand !== 'unbekannt' ? `<div class="${ERNST.includes(stand.stand) || warnung ? 'ernst' : 'sub'}">${w.esc(stand.text)}${warnung ? ' ' + w.esc(warnung) : ''}</div>` : ''}`;
    };
    const k = kern(w, zeichne);
    w.beiAenderung(zeichne);
    return halteAktuell(zeichne, k);
  }
};
