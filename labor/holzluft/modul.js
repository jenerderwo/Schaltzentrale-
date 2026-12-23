// Holz und Luft: Ansicht. Rechnung in logik.js. Wetter von open-meteo (ohne Anmeldung), Ort nur auf 0,1 Grad genau.
import * as l from './logik.js';

const FRISCH = 3 * 3600e3; // so lange gilt eine geholte Vorhersage
const einstellung = w => ({ grad: 20, ...w.speicher.lies('raum', {}) });
const messungen = w => w.speicher.namen().filter(n => n.startsWith('messung-')).sort().map(n => ({ tag: n.slice(8), ...w.speicher.lies(n) }));

async function vorhersage(w) {
  const ort = w.speicher.lies('_ort'), alt = w.speicher.lies('_wetter');
  if (!ort) return null;
  if (alt && Date.now() - alt.zeit < FRISCH) return alt.antwort;
  try {
    const { hourly } = await w.hole(`https://api.open-meteo.com/v1/forecast?latitude=${ort.breite}&longitude=${ort.laenge}&hourly=temperature_2m,relative_humidity_2m&forecast_days=6&timezone=auto`);
    w.speicher.schreib('_wetter', { zeit: Date.now(), antwort: { hourly } });
    return { hourly };
  } catch { return alt?.antwort || null; }
}
/** Tage mit geschätzter Raumfeuchte, nach Davids eigenen Messungen berichtigt */
function tage(w, antwort) {
  const { grad } = einstellung(w), heute = w.daten().heute, mehr = l.versatz(messungen(w));
  return l.tageAus(antwort, grad, heute).map(t => ({ ...t, roh: t.innen, innen: l.begrenzt(t.innen + mehr) }));
}

export default {
  id: 'holzluft',
  name: 'Holz und Luft',
  kurz: 'Schätzt aus dem Wetter, wie trocken die Werkstatt wird, und wie viel Holz sich dadurch bewegt.',
  stil: 'stil.css',
  hosts: ['https://api.open-meteo.com'],

  async seite(flaeche, w) {
    const { esc } = w;
    let antwort = null, laedt = false;
    const s = () => ({ holz: 'sitka', breite: '380', luft: '45', spaeter: '30', liegend: false, ...w.speicher.lies('_holz', {}) });
    flaeche.innerHTML = '<div class="wetter"></div><div class="messen"></div><div class="holz"></div>';
    const $ = q => flaeche.querySelector(q);

    function zeichneWetter() {
      const liste = antwort ? tage(w, antwort) : [], heute = liste[0], u = heute && l.urteil(heute.innen), n = messungen(w).length;
      $('.wetter').innerHTML = !w.speicher.lies('_ort') ? `<div class="karte"><p>Aus der Vorhersage schätze ich, wie trocken die Luft in der beheizten Werkstatt wird. Dafür brauche ich einmal deinen ungefähren Ort, auf etwa 10 km genau. Er geht nur an den Wetterdienst.</p><button class="btn breit" type="button" data-tun="ort" ${laedt ? 'disabled' : ''}>Ort bestimmen</button></div>`
        : !heute ? `<p class="note">${laedt ? 'Das Wetter wird geladen …' : 'Gerade keine Wetterdaten. Versuch es später noch einmal.'}</p>`
          : `${n ? `<div class="karte ${u.art}"><div class="gross">${u.kurz}</div><div>Drinnen etwa ${l.de(heute.innen, 0)} % Luftfeuchte bei ${l.de(einstellung(w).grad)} °C</div><p class="sub">${u.text}</p></div>`
            : `<div class="karte"><div class="gross">ab ${l.de(heute.innen, 0)} %</div><div>Luftfeuchte drinnen bei ${l.de(einstellung(w).grad)} °C</div><p class="sub">Das ist die untere Grenze, denn Atem, nasses Holz und Kochen machen es feuchter. Miss einmal nach und trag es unten ein, dann sage ich dir, ob du leimen kannst.</p></div>`}
          <div class="tage" role="img" aria-label="Geschätzte Luftfeuchte der nächsten Tage">${liste.map(t => `<div><b>${l.de(t.innen, 0)}</b><i class="${t.innen >= 42 && t.innen <= 52 ? 'gut' : ''}" data-hoch="${Math.min(90, t.innen)}"></i>${l.tagName(t.tag, w.daten().heute).slice(0, 6)}</div>`).join('')}</div>
          <p class="sub">${n ? `Mit ${n === 1 ? 'deiner Messung' : `deinen letzten ${Math.min(5, n)} Messungen`} abgeglichen.` : 'Grün ist der Bereich zum Leimen von Decke und Boden.'}</p>`;
      for (const i of flaeche.querySelectorAll('[data-hoch]')) i.style.height = i.dataset.hoch + '%';
    }
    function zeichneMessen() {
      $('.messen').innerHTML = `<h2>Werkstatt</h2><div class="paar"><label>Temperatur dort (°C)<input data-f="grad" inputmode="decimal" value="${l.de(einstellung(w).grad)}"></label></div>
        <form class="zeile" data-form="messung"><label>Gemessene Luftfeuchte (%)<input name="luft" inputmode="decimal" placeholder="vom Hygrometer"></label><button class="btn leise">Merken</button></form><p class="note">Je öfter du misst, desto besser passt die Schätzung zu deinem Raum.</p>`;
    }
    function zeichneHolz() {
      const o = s();
      $('.holz').innerHTML = `<h2>Wie weit bewegt sich das Holz?</h2><div class="paar"><label>Holz<select data-h="holz">${Object.entries(l.HOELZER).map(([k, [n]]) => `<option value="${k}" ${k === o.holz ? 'selected' : ''}>${n}</option>`).join('')}</select></label><label>Breite quer zur Faser (mm)<input data-h="breite" inputmode="decimal" value="${esc(o.breite)}"></label>
        <label>Verleimt bei (% Luft)<input data-h="luft" inputmode="decimal" value="${esc(o.luft)}"></label><label>Später bei (% Luft)<input data-h="spaeter" inputmode="decimal" value="${esc(o.spaeter)}"></label></div>
        <label class="haken"><input type="checkbox" data-h="liegend" ${o.liegend ? 'checked' : ''}>Liegende Jahresringe</label><div class="erg" aria-live="polite"></div>`;
      rechne();
    }
    function rechne() {
      const o = s(), grad = einstellung(w).grad, von = l.holzfeuchte(grad, l.zahl(o.luft)), nach = l.holzfeuchte(grad, l.zahl(o.spaeter)), breite = l.zahl(o.breite);
      if (von == null || nach == null || !(breite > 0 && breite < 5000)) { $('.erg').innerHTML = '<p class="note">Trag Breite und beide Luftfeuchten ein (1 bis 98 %).</p>'; return; }
      const d = l.bewegung(o.holz, breite, von, nach, o.liegend);
      $('.erg').innerHTML = `<div class="karte"><div class="gross">${l.de(Math.abs(d))} mm</div>${Math.abs(d) < 0.05 ? 'kaum Bewegung' : d < 0 ? 'wird es schmaler' : 'wird es breiter'}<p class="sub">Die Holzfeuchte geht dabei von ${l.de(von)} auf ${l.de(nach)} %. So weit kommt es erst nach Tagen bis Wochen, Lack bremst zusätzlich.</p></div>`;
    }
    async function lade() { laedt = true; zeichneWetter(); antwort = await vorhersage(w); laedt = false; if (!w.ende.aborted) zeichneWetter(); }

    flaeche.addEventListener('click', e => {
      if (e.target.closest('button')?.dataset.tun !== 'ort') return;
      if (!navigator.geolocation) return w.melde('Dieses Gerät verrät keinen Ort.');
      laedt = true; zeichneWetter();
      navigator.geolocation.getCurrentPosition(p => { w.speicher.schreib('_ort', { breite: +p.coords.latitude.toFixed(1), laenge: +p.coords.longitude.toFixed(1) }); lade(); },
        () => { laedt = false; zeichneWetter(); w.melde('Der Ort ist nicht freigegeben. Der Holzrechner unten geht auch so.'); }, { maximumAge: 864e5, timeout: 20000 });
    });
    flaeche.addEventListener('input', e => {
      const f = e.target.dataset.h;
      if (f) { w.speicher.schreib('_holz', { ...s(), [f]: e.target.type === 'checkbox' ? e.target.checked : e.target.value.slice(0, 10) }); rechne(); }
    });
    flaeche.addEventListener('change', e => {
      if (e.target.dataset.f !== 'grad') return;
      const grad = l.zahl(e.target.value);
      if (!(grad >= 5 && grad <= 40)) { w.melde('Bitte zwischen 5 und 40 °C.'); e.target.value = l.de(einstellung(w).grad); return; }
      w.speicher.schreib('raum', { grad }); zeichneWetter(); rechne();
    });
    flaeche.addEventListener('submit', e => {
      e.preventDefault();
      const luft = l.zahl(e.target.elements.luft.value), heute = w.daten().heute, t = antwort && tage(w, antwort)[0];
      if (!(luft >= 5 && luft <= 95)) return w.melde('Bitte zwischen 5 und 95 %.');
      const name = 'messung-' + heute, alt = w.speicher.lies(name);
      w.speicher.schreib(name, { gemessen: luft, geschaetzt: t?.tag === heute ? t.roh : null });
      for (const m of messungen(w).slice(0, -30)) w.speicher.loesche('messung-' + m.tag);
      w.speicher.schreib('_holz', { ...s(), luft: String(luft) });
      zeichneWetter(); zeichneMessen(); zeichneHolz();
      w.melde(`Gemerkt. ${l.urteil(luft).kurz}.`, () => { alt ? w.speicher.schreib(name, alt) : w.speicher.loesche(name); zeichneWetter(); });
    });
    w.beiAenderung(zeichneWetter);
    zeichneMessen(); zeichneHolz(); lade();
  },

  karte(flaeche, w) {
    const zeige = antwort => {
      const t = antwort && tage(w, antwort)[0];
      flaeche.innerHTML = `<b>Werkstattluft</b>${t ? `<div>${messungen(w).length ? `${l.urteil(t.innen).kurz}, etwa ${l.de(t.innen, 0)} %` : `Mindestens ${l.de(t.innen, 0)} % Luftfeuchte. Miss einmal nach.`}</div>` : '<div class="sub">Öffnen, um den Ort zu bestimmen.</div>'}`;
    };
    zeige(w.speicher.lies('_wetter')?.antwort);
    vorhersage(w).then(a => { if (a) zeige(a); });
  }
};
