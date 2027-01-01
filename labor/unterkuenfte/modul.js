import { alsText, auswahl, filtere, jeNacht, karte as googleKarte, MERKMALE, nachtHinweis, naechte, pruefe, suche } from './logik.js';
import { euro } from './geld.js';
import { gruppen, inDerNaehe, KARTE, ortsUrl, suchbegriffe, vorschlaege } from './orte.js';

const WIEDER = { ja: 'Wieder hin', vielleicht: 'Vielleicht wieder', nein: 'Nie wieder', wunsch: 'Wollen wir hin' };
/** Kartenbibliothek erst laden, wenn jemand die Seite öffnet. */
async function kartenwerk(flaeche) {
  const stil = Object.assign(document.createElement('link'), { rel: 'stylesheet', href: new URL('./leaflet.css', import.meta.url).href });
  const da = new Promise((gut, schlecht) => { stil.onload = gut; stil.onerror = schlecht; });
  flaeche.before(stil);
  await Promise.all([da, import('./leaflet.fremd.js')]);
  return globalThis.leaflet;
}

export default {
  id: 'unterkuenfte',
  name: 'Unterkünfte',
  kurz: 'Hält fest, wo ihr gut geschlafen habt, was es gekostet hat und ob ihr wieder hinwollt.',
  stil: 'stil.css',
  hosts: ['https://geocoding-api.open-meteo.com'],
  bilder: ['https://tile.openstreetmap.org'],
  async seite(flaeche, w) {
    const s = w.speicher, $ = q => flaeche.querySelector(q);
    const alle = () => s.namen().filter(n => n.startsWith('u-')).map(n => s.lies(n)).filter(Boolean);
    let offen = '', ort = '', frage = '', form = null, setzen = ''; // offen: aufgeklappt; ort: angetippter Punkt; form: wird bearbeitet; setzen: bekommt gerade einen Punkt
    const leer = () => ({ wieder: [], merkmale: [], preis: 0 });
    let filter = leer(), ziel = null, filterBild = ''; // ziel: Ort, in dessen Nähe gesucht wird
    let L, karte, punkte, gezeigt = '', stoerung = '';
    const datum = d => d.split('-').reverse().join('.');
    const unter = u => [u.ort, u.von && u.von.slice(0, 4), u.preis !== null && jeNacht(u) === null && `${euro(u.preis)} zusammen`].filter(Boolean).join(' · ');
    const nacht = u => jeNacht(u) === null ? '' : `<span class="nacht"><b>${w.esc(euro(jeNacht(u)))}</b> pro Nacht</span>`;
    flaeche.innerHTML = `<div id="schau"><input id="suche" type="search" placeholder="Ort, Name oder z. B. Sauna" aria-label="Unterkünfte durchsuchen" hidden><div id="filter"></div>
      <details id="mehr"><summary id="mehrText">Mehr Filter</summary><div id="merkmalFilter"></div><form id="naheForm" autocomplete="off"><label for="nahe">In der Nähe von</label><div class="paar such"><input id="nahe" maxlength="100" placeholder="Wohin soll es gehen?"><button class="btn">Suchen</button></div><p class="note" id="naheNotiz" role="status"></p></form></details>
      <div id="karte" data-pfeiltasten role="region" aria-label="Karte mit euren Unterkünften"></div><p class="note" id="kartenNotiz" role="status"></p><button type="button" class="btn leise" data-a="zurueck" hidden>Alle wieder zeigen</button><div id="auswahl"></div><div id="ohne"></div>
      <div class="knoepfe"><button type="button" class="btn" data-a="neu">Unterkunft festhalten</button></div></div><div id="maske" hidden></div>`;

    // ---------- Karte ----------
    function zeichnePunkte(l) {
      if (!karte) return;
      punkte.clearLayers();
      const g = gruppen(l);
      for (const p of g) {
        const preise = p.wer.map(jeNacht).filter(x => x !== null), name = p.wer.map(u => u.name).join(', ');
        const zeichen = Object.assign(document.createElement('span'), { className: `fahne ${['nein', 'wunsch'].find(x => p.wer.every(u => u.wieder === x)) || ''} ${p.key === ort ? 'an' : ''}`, textContent: p.wer.length > 1 ? `${p.wer.length} Unterkünfte` : preise.length ? euro(preise[0]) : '•' });
        const m = L.marker([p.lat, p.lon], { icon: L.divIcon({ html: zeichen, className: 'punkt', iconSize: [0, 0] }), title: name, zIndexOffset: p.key === ort ? 1000 : 0 }).addTo(punkte);
        m.getElement()?.setAttribute('aria-label', name);
        m.on('click', () => { if (setzen) return fertigGesetzt(p.wer[0].pos); ort = p.key; offen = p.wer.length === 1 ? p.wer[0].id : ''; zeichne(); });
      }
      // Ausschnitt nur neu wählen, wenn andere Punkte da sind, nicht bei jedem Antippen.
      if (ziel) L.circleMarker([ziel.lat, ziel.lon], { radius: 9, color: '#1a73e8', weight: 3, interactive: false }).addTo(punkte);
      const welche = g.map(p => p.key).sort().join('|') + (ziel ? `|${ziel.lat} ${ziel.lon}` : ''), nah = ziel ? [ziel, ...inDerNaehe(l, ziel, 3).map(x => x.u.pos)] : g;
      if (welche && welche !== gezeigt) karte.fitBounds(nah.map(p => [p.lat, p.lon]), { padding: [45, 45], maxZoom: 10, animate: false });
      gezeigt = welche;
    }
    const zeige = u => { ort = gruppen(alle()).find(p => p.wer.some(x => x.id === u.id))?.key || ''; offen = u.id; if (karte && u.pos) karte.panInside([u.pos.lat, u.pos.lon], { padding: [60, 60] }); };

    // ---------- Filter ----------
    const haken = (art, wert, text) => `<label class="wahl haken"><input type="checkbox" data-filter="${art}" value="${w.esc(wert)}"${filter[art].includes(wert) ? ' checked' : ''}><span>${w.esc(text)}</span></label>`;
    const aktiv = () => filter.wieder.length + filter.merkmale.length + !!filter.preis + !!ziel;
    function zeichneFilter(ganz) {
      const a = auswahl(ganz), bild = JSON.stringify(a);
      if (bild !== filterBild) { // sonst verlöre das angetippte Häkchen den Fokus
        filterBild = bild;
        filter.merkmale = filter.merkmale.filter(m => a.merkmale.includes(m));
        if (!a.grenzen.includes(filter.preis)) filter.preis = 0;
        filter.wieder = filter.wieder.filter(k => a.wieder[k] || k !== 'wunsch');
        $('#filter').innerHTML = `<div class="reihe" role="group" aria-label="Nach Bewertung filtern">${Object.entries(WIEDER).filter(([k]) => k !== 'wunsch' || a.wieder[k]).map(([k, t]) => haken('wieder', k, `${t} (${a.wieder[k]})`)).join('')}</div>`;
        $('#merkmalFilter').innerHTML = (a.merkmale.length ? `<div class="reihe" role="group" aria-label="Nach Merkmalen filtern">${a.merkmale.map(m => haken('merkmale', m, m)).join('')}</div>` : '')
          + (a.grenzen.length ? `<label for="grenze">Preis pro Nacht</label><select id="grenze"><option value="0">egal</option>${a.grenzen.map(g => `<option value="${g}"${filter.preis === g ? ' selected' : ''}>bis ${w.esc(euro(g))}</option>`).join('')}</select>` : '');
      }
      $('#filter').hidden = $('#mehr').hidden = !ganz.length;
      const n = aktiv() - filter.wieder.length;
      $('#mehrText').textContent = n ? `Mehr Filter (${n} aktiv)` : 'Mehr Filter';
      $('[data-a=zurueck]').hidden = !aktiv() || !!setzen;
    }
    function allesZeigen() { filter = leer(); ziel = null; frage = ''; filterBild = ''; $('#suche').value = $('#nahe').value = $('#naheNotiz').textContent = ''; }

    // ---------- Anzeige ----------
    const eintrag = (u, km) => `<li data-id="${w.esc(u.id)}"><button type="button" class="eintrag" aria-expanded="${offen === u.id}"><span><b>${w.esc(u.name)}</b>${u.kurz ? `<span class="kurz">${w.esc(u.kurz)}</span>` : ''}<span class="sub">${w.esc([typeof km === 'number' && `${km} km Luftlinie`, unter(u)].filter(Boolean).join(' · '))}</span>${nacht(u)}</span><span class="marke ${u.wieder}">${WIEDER[u.wieder]}</span></button>
        ${offen === u.id ? `<div>${u.merkmale?.length ? `<p class="sub">${w.esc(u.merkmale.join(' · '))}</p>` : ''}${u.gut ? `<p><b>Gut:</b> ${w.esc(u.gut)}</p>` : ''}${u.schlecht ? `<p><b>Nicht so gut:</b> ${w.esc(u.schlecht)}</p>` : ''}${u.von ? `<p class="sub">${datum(u.von)}${u.bis ? ` bis ${datum(u.bis)}, ${naechte(u)} ${naechte(u) === 1 ? 'Nacht' : 'Nächte'}` : ''}${u.preis !== null ? `, zusammen ${euro(u.preis)}` : ''}</p>` : ''}
          ${u.pos ? `<p class="sub">Auf der Karte: ${w.esc(u.pos.text || 'von Hand gesetzt')}</p>` : ''}
          <div class="knoepfe">${u.link ? `<a class="btn" href="${w.esc(u.link)}" target="_blank" rel="noopener noreferrer">Seite öffnen</a>` : ''}<a class="btn leise" href="${w.esc(googleKarte(u))}" target="_blank" rel="noopener noreferrer">In Google Maps</a><button type="button" class="btn leise" data-a="punkt">${u.pos ? 'Punkt ändern' : 'Auf die Karte setzen'}</button><button type="button" class="btn leise" data-a="teilen">Schicken</button><button type="button" class="btn leise" data-a="aendern">Ändern</button><button type="button" class="btn leise" data-a="loeschen">Löschen</button></div></div>` : ''}</li>`;
    function zeichne() {
      $('#schau').hidden = !!form; $('#maske').hidden = !form;
      if (form) return;
      $('#maske').textContent = '';
      const ganz = alle(), l = filtere(suche(ganz, frage), filter), dort = gruppen(l).find(p => p.key === ort), ohne = l.filter(u => !karte || !u.pos);
      $('#suche').hidden = ganz.length < 5;
      zeichneFilter(ganz);
      $('#karte').hidden = !karte;
      zeichnePunkte(l);
      $('#kartenNotiz').textContent = stoerung || (!ganz.length ? 'Noch keine Unterkunft festgehalten.' : !l.length ? 'Dazu gibt es nichts.' : aktiv() && !setzen ? `${l.length} von ${ganz.length} Unterkünften${ziel ? `, die nächsten an ${ziel.text} zuerst` : ''}` : setzen || dort || ohne.length === l.length ? '' : 'Tippe auf einen Punkt, dann siehst du die Unterkunft.');
      if (setzen) return; // das Eingabefeld dort nicht neu zeichnen
      const nahe = ziel ? inDerNaehe(l, ziel) : [], weit = new Map(nahe.map(x => [x.u.id, x.km]));
      const liste = [...new Set([...dort?.wer || [], ...nahe.map(x => x.u)])]; // angetippter Punkt oben, dann die nächsten
      $('#auswahl').innerHTML = liste.length ? `<ul class="list">${liste.map(u => eintrag(u, weit.get(u.id))).join('')}</ul>` : '';
      $('#ohne').innerHTML = ohne.length ? `${karte ? '<h2>Noch nicht auf der Karte</h2>' : ''}<ul class="list">${ohne.map(u => eintrag(u)).join('')}</ul>` : '';
    }
    function zeichneMaske() {
      const u = form, feld = (n, t, m = '') => `<label for="${n}">${t}</label><input id="${n}" name="${n}" value="${w.esc(u[n] ?? '')}" ${m}>`;
      $('#maske').innerHTML = `<form id="eingabe" autocomplete="off">${feld('name', 'Name', 'maxlength="100" required')}<label for="kurz">Kurze Beschreibung</label><textarea id="kurz" name="kurz" rows="2" maxlength="300" placeholder="z. B. kleines Haus am Waldrand, Platz für vier">${w.esc(u.kurz)}</textarea>${feld('ort', 'Ort (für die Karte)', 'maxlength="100" placeholder="z. B. Musterdorf, Italien"')}
        <label>Wieder hin?</label><div class="reihe">${Object.entries(WIEDER).map(([k, t]) => `<label class="wahl"><input type="radio" name="wieder" value="${k}"${(u.wieder || 'ja') === k ? ' checked' : ''}><span>${t}</span></label>`).join('')}</div>
        <label>Was es dort gibt</label><div class="reihe">${MERKMALE.map(m => `<label class="wahl haken"><input type="checkbox" name="merkmale" value="${m}"${u.merkmale?.includes(m) ? ' checked' : ''}><span>${m}</span></label>`).join('')}</div>
        <label for="gut">Was war gut?</label><textarea id="gut" name="gut" rows="2" maxlength="1000">${w.esc(u.gut)}</textarea><label for="schlecht">Was nicht?</label><textarea id="schlecht" name="schlecht" rows="2" maxlength="1000">${w.esc(u.schlecht)}</textarea>
        <div class="paar"><div>${feld('von', 'Anreise', 'type="date"')}</div><div>${feld('bis', 'Abreise', 'type="date"')}</div></div>${feld('preis', 'Preis zusammen in €', 'inputmode="decimal"')}<p class="note" id="jeNacht" role="status"></p>${feld('link', 'Link', 'inputmode="url" maxlength="500"')}
        <p class="meldung" id="fehler" role="alert"></p><div class="knoepfe"><button class="btn">Sichern</button><button type="button" class="btn leise" data-a="abbrechen">Abbrechen</button></div></form>`;
      if (typeof u.preis === 'number') $('#preis').value = String(u.preis).replace('.', ',');
      rechne(); zeichne();
    }
    const rechne = () => { $('#jeNacht').textContent = nachtHinweis({ preis: $('#preis').value, von: $('#von').value, bis: $('#bis').value }); };

    // ---------- Orte finden ----------
    /** Schickt nur den Ortsnamen, nie den Namen der Unterkunft oder die Straße. */
    async function finde(text) {
      const b = suchbegriffe(text);
      for (const name of b.namen) { const v = vorschlaege(await w.hole(ortsUrl(name)), b); if (v.length) return v; }
      return [];
    }
    function setze(id, pos, text) {
      const alt = s.lies('u-' + id); if (!alt) return;
      s.schreib('u-' + id, { ...alt, pos });
      if (text) w.melde(text, () => { const jetzt = s.lies('u-' + id); if (!jetzt) return; s.schreib('u-' + id, { ...jetzt, pos: alt.pos || null }); if (!w.ende.aborted) zeichne(); });
    }
    let sucht = false;
    /** Neue und ältere Einträge mit Ort bekommen von selbst einen Punkt. Was nicht zu finden war, wird nicht noch einmal gesucht. */
    async function nachtragen() {
      if (sucht || w.ende.aborted) return;
      sucht = true;
      try {
        for (const u of alle()) {
          const erfolglos = s.lies('_erfolglos', {});
          if (u.pos || !u.ort || erfolglos[u.id] === u.ort || u.pos === null) continue;
          const [erster] = await finde(u.ort);
          if (w.ende.aborted) return;
          if (s.lies('u-' + u.id)?.ort !== u.ort) continue; // inzwischen geändert oder gelöscht
          if (!erster) { s.schreib('_erfolglos', { ...erfolglos, [u.id]: u.ort }); continue; }
          setze(u.id, erster);
          if (offen === u.id) zeige(s.lies('u-' + u.id));
          zeichne();
        }
      } catch { /* kein Netz: beim nächsten Mal */ } finally { sucht = false; }
    }
    function zeichneSetzen() {
      const u = s.lies('u-' + setzen);
      $('#ohne').textContent = '';
      $('#auswahl').innerHTML = `<form id="setzForm" class="karte" autocomplete="off"><b>Wo liegt „${w.esc(u.name)}“?</b><p class="note">Tippe auf die Karte oder such den Ort.</p><div class="paar such"><input id="setzOrt" maxlength="100" value="${w.esc(u.ort)}" aria-label="Ort suchen"><button class="btn">Suchen</button></div><ul class="list" id="vorschlaege"></ul><p class="note" id="setzNotiz" role="status"></p><button type="button" class="btn leise" data-a="setzEnde">Abbrechen</button></form>`;
      zeichne();
    }
    async function sucheNahe(text) {
      const melde = t => { $('#naheNotiz').textContent = t; };
      if (!text.trim()) { ziel = null; melde(''); return zeichne(); }
      melde('Ich suche …');
      let treffer;
      try { [treffer] = await finde(text); } catch { if (!w.ende.aborted) melde('Die Ortssuche ist gerade nicht erreichbar.'); return; }
      if (w.ende.aborted || $('#nahe').value !== text) return;
      if (!treffer) return melde('Den Ort finde ich nicht. Versuch den nächsten größeren Ort.');
      ziel = treffer; ort = offen = ''; melde(`Gefunden: ${treffer.text}. Falscher Ort? Schreib das Land dazu.`); $('#mehr').open = false; zeichne();
    }
    let vorschlag = [];
    function fertigGesetzt(pos) { const id = setzen; setzen = ''; setze(id, pos, 'Punkt gesetzt'); zeige(s.lies('u-' + id)); zeichne(); }

    // ---------- Bedienung ----------
    const TUN = {
      zurueck: () => { allesZeigen(); zeichne(); },
      neu: () => { form = {}; setzen = ''; zeichneMaske(); $('#name').focus(); }, abbrechen: () => { form = null; zeichne(); },
      aendern: id => { form = s.lies('u-' + id); zeichneMaske(); },
      punkt: id => { setzen = id; zeichneSetzen(); $('#karte').scrollIntoView({ block: 'nearest' }); },
      setzEnde: () => { setzen = ''; zeichne(); },
      loeschen: id => { const alt = s.lies('u-' + id); s.loesche('u-' + id); offen = ''; zeichne(); w.melde(`„${alt.name}“ gelöscht`, () => { s.schreib('u-' + id, alt); if (!w.ende.aborted && !form) zeichne(); }); },
      async teilen(id) { const text = alsText(s.lies('u-' + id)); try { if (navigator.share) await navigator.share({ text }); else { await navigator.clipboard.writeText(text); w.melde('Kopiert'); } } catch (e) { if (e.name !== 'AbortError') w.melde('Das hat nicht geklappt.'); } }
    };
    flaeche.addEventListener('click', e => {
      const b = e.target.closest('button'); if (!b) return;
      const id = b.closest('[data-id]')?.dataset.id;
      if (b.dataset.v) return fertigGesetzt(vorschlag[b.dataset.v]);
      if (b.dataset.a) return TUN[b.dataset.a](id);
      if (id) { offen = offen === id ? '' : id; zeichne(); }
    });
    flaeche.addEventListener('input', e => { if (e.target.id === 'suche') { frage = e.target.value; zeichne(); } else if (form) rechne(); });
    flaeche.addEventListener('change', e => {
      const art = e.target.dataset.filter;
      if (art) filter[art] = [...flaeche.querySelectorAll(`[data-filter=${art}]:checked`)].map(x => x.value);
      else if (e.target.id === 'grenze') filter.preis = +e.target.value;
      else return;
      ort = offen = ''; zeichne();
    });
    flaeche.addEventListener('submit', async e => {
      e.preventDefault();
      if (e.target.id === 'naheForm') return sucheNahe($('#nahe').value);
      if (e.target.id === 'setzForm') {
        const fuer = setzen; $('#setzNotiz').textContent = 'Ich suche …';
        try { vorschlag = await finde($('#setzOrt').value); } catch { if (setzen === fuer && fuer) $('#setzNotiz').textContent = 'Die Ortssuche ist gerade nicht erreichbar. Tippe auf die Karte.'; return; }
        if (setzen !== fuer || w.ende.aborted) return;
        $('#setzNotiz').textContent = vorschlag.length ? '' : 'Dazu finde ich keinen Ort. Versuch den nächsten größeren Ort oder tippe auf die Karte.';
        $('#vorschlaege').innerHTML = vorschlag.slice(0, 5).map((v, i) => `<li><button type="button" class="eintrag" data-v="${i}">${w.esc(v.text)}</button></li>`).join('');
        return;
      }
      const r = pruefe({ ...Object.fromEntries(new FormData(e.target)), merkmale: new FormData(e.target).getAll('merkmale') });
      if (r.fehler) { $('#fehler').textContent = r.fehler; return; }
      const id = form.id || Date.now().toString(36) + 'u', pos = form.pos && form.ort === r.u.ort ? { pos: form.pos } : {};
      s.schreib('u-' + id, { ...r.u, ...pos, id }); form = null; allesZeigen(); zeige(s.lies('u-' + id)); zeichne(); w.melde('Gesichert'); nachtragen();
    });
    w.beiAenderung(() => { if (!form) zeichne(); nachtragen(); });
    // Aus „Teilen“ geöffnet: gleich vorausfüllen
    const { titel = '', link = '' } = w.start || {};
    if (titel || link) { form = { name: String(titel).slice(0, 100), link: String(link).slice(0, 500), wieder: 'wunsch' }; zeichneMaske(); } else zeichne();

    try { L = await kartenwerk(flaeche); } catch { stoerung = 'Die Karte braucht beim ersten Mal Netz. Bis dahin siehst du deine Unterkünfte als Liste.'; zeichne(); return; }
    if (w.ende.aborted) return;
    $('#karte').hidden = false;
    karte = L.map($('#karte'), { zoomControl: false, center: [50, 10], zoom: 4, maxBounds: [[-85, -200], [85, 200]] });
    L.control.zoom({ zoomInTitle: 'Näher', zoomOutTitle: 'Weiter weg' }).addTo(karte);
    karte.attributionControl.setPrefix(false);
    // Der Kartendienst verlangt zu wissen, welche Seite fragt. Er erfährt nur die Adresse der App und den Ausschnitt.
    const kacheln = L.tileLayer(KARTE + '/{z}/{x}/{y}.png', { maxZoom: 18, minZoom: 2, referrerPolicy: 'strict-origin-when-cross-origin', attribution: '© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap-Mitwirkende</a>, Orte: GeoNames' }).addTo(karte);
    kacheln.on('tileerror', () => { if (!stoerung) { stoerung = 'Die Karte lädt gerade nicht. Die Punkte stimmen trotzdem.'; zeichne(); } });
    kacheln.on('tileload', () => { if (stoerung) { stoerung = ''; zeichne(); } });
    punkte = L.layerGroup().addTo(karte);
    karte.on('click', e => { if (setzen) fertigGesetzt({ lat: +e.latlng.lat.toFixed(5), lon: +e.latlng.wrap().lng.toFixed(5), text: '' }); });
    // Im verborgenen Reiter hat die Karte keine Größe. Sobald sie eine bekommt, neu einpassen.
    const mass = new ResizeObserver(() => { if (!$('#karte').clientWidth) return; karte.invalidateSize(); if (!gezeigt) zeichne(); });
    mass.observe($('#karte'));
    zeichne(); nachtragen();
    return () => { mass.disconnect(); karte.remove(); };
  }
};
