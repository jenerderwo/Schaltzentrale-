// Das Labor: Experimente ein- und ausschalten, öffnen und einsperren. Ein Fehler hier drin berührt die übrige App nicht.
import { lies, schreib } from '../dienst.js';
import { tagPlus } from '../logik/aufgaben.js';
import { erstelleGeraeteabgleich } from './abgleich.js';
import { EXPERIMENTE } from './liste.js';
import { bewertungText, nutzungText } from './nutzung.js';
import { beiSpeichern, esc, flaeche, speicherFuer, werkzeugFuer } from './werkzeug.js';

const eigener = speicherFuer('labor'); // Nutzung und Notizen, gleicht sich zwischen den Geräten ab wie alles andere
const AN = 'labor-an', VON_ANFANG = 'labor-von-anfang', WACHE = 'labor-wache', STARTFRIST = 2500;
const $ = id => document.getElementById(id);

// Die App kann in mehreren Fenstern offen sein, alle teilen sich den Speicher. Jedes hält eine Sperre, solange es lebt.
const FENSTER = crypto.randomUUID();
navigator.locks?.request('labor-' + FENSTER, () => new Promise(() => {}));
/** Ist ein Experiment beim letzten Start hängen geblieben? Ein anderes Fenster, das gerade startet, zählt nicht. */
async function haenger() {
  const davor = sessionStorage.getItem('labor-fenster'), wache = lies(WACHE);
  sessionStorage.setItem('labor-fenster', FENSTER);
  if (!wache?.fenster) return '';
  const lebt = wache.fenster !== davor && (!navigator.locks || (await navigator.locks.query()).held.some(l => l.name === 'labor-' + wache.fenster));
  if (lebt) return '';
  localStorage.removeItem(WACHE);
  return wache.id;
}

/** app: siehe werkzeug.js; zusätzlich beiWechsel() nach dem Öffnen und Schließen */
export async function starteLabor(app) {
  const haengt = await haenger();
  const an = new Set((lies(AN) || []).filter(id => EXPERIMENTE.some(x => x.id === id)));
  const fehler = {};                 // id → letzter Fehlertext in dieser Sitzung
  const laufend = new Map();         // Ort ('seite', 'karte:<id>' oder 'reiter:<id>') → { id, z, aufraeumen }
  const sichern = () => schreib(AN, [...an]);
  const zu = id => EXPERIMENTE.find(x => x.id === id);

  // Manches ist auf jedem Gerät einmal von selbst an. Danach gilt Davids Schalter.
  const bekannt = lies(VON_ANFANG) || [], neu = EXPERIMENTE.filter(x => x.vonAnfang && !bekannt.includes(x.id));
  if (neu.length) { neu.forEach(x => an.add(x.id)); sichern(); schreib(VON_ANFANG, [...bekannt, ...neu.map(x => x.id)]); }

  // Hat sich ein Experiment beim letzten Start aufgehängt, steht die Wache noch da: abschalten.
  if (haengt && an.delete(haengt)) { sichern(); app.melde(`Das Experiment „${zu(haengt).name}“ hat sich beim letzten Mal aufgehängt und ist jetzt aus.`); }
  let wache;
  function bewachen(id) {
    schreib(WACHE, { id, fenster: FENSTER });
    clearTimeout(wache);
    wache = setTimeout(() => localStorage.removeItem(WACHE), STARTFRIST);
  }
  // Wer die App selbst schließt, hat keinen Hänger erlebt.
  addEventListener('pagehide', () => localStorage.removeItem(WACHE));
  document.addEventListener('visibilitychange', () => { if (document.hidden) localStorage.removeItem(WACHE); });

  function merkeFehler(id, e) {
    console.error(`Labor ${id}:`, e);
    fehler[id] = String(e?.message || e).slice(0, 200);
    if (!$('laborListe').hidden) zeichneListe();
  }
  const auswaerts = e => { const id = /\/labor\/([a-z0-9-]+)\//.exec((e.filename || '') + ' ' + (e.error?.stack || e.reason?.stack || ''))?.[1]; if (id && zu(id)) merkeFehler(id, e.error || e.reason); };
  addEventListener('error', auswaerts);
  addEventListener('unhandledrejection', auswaerts);

  async function starte(id, teil, huelle, { start, ort = teil === 'seite' ? 'seite' : 'karte:' + id, sichtbar } = {}) {
    beende(ort);
    bewachen(id);
    const z = werkzeugFuer(id, app, start, sichtbar), eintrag = { id, z };
    laufend.set(ort, eintrag);
    try {
      const { default: modul } = await import(`./${id}/modul.js`);
      z.erlaube(modul);
      if (!modul[teil]) { laufend.delete(ort); return false; }
      const inhalt = await flaeche(huelle, `labor/${id}`, modul.stil);
      if (laufend.get(ort) !== eintrag) return false; // inzwischen geschlossen
      const aufraeumen = await modul[teil](inhalt, z.werkzeug);
      if (laufend.get(ort) !== eintrag) aufraeumen?.(); else eintrag.aufraeumen = aufraeumen;
      return true;
    } catch (e) {
      if (laufend.get(ort) !== eintrag) return false;
      merkeFehler(id, e);
      if (ort.startsWith('reiter:')) beende(ort); // beim nächsten Betreten noch einmal versuchen
      if (teil === 'seite') huelle.shadowRoot?.replaceChildren(Object.assign(document.createElement('p'), { textContent: navigator.onLine ? 'Dieses Experiment ist abgestürzt. Der Rest der App läuft weiter. Schalte es im Labor aus, wenn es wieder passiert.' : 'Dieses Experiment braucht beim ersten Mal Netz.' }));
      return teil === 'seite';
    }
  }
  function beende(ort) {
    const l = laufend.get(ort);
    if (!l) return;
    laufend.delete(ort);
    l.z.beenden();
    try { l.aufraeumen?.(); } catch (e) { merkeFehler(l.id, e); }
  }

  // ---------- Vollbild: Liste oder ein Experiment ----------
  let offen = '';
  const zurueckZu = []; // Experimente, die ein anderes geöffnet haben
  function zeigeVoll(was) {
    if (!offen) history.pushState({ labor: true }, ''); // Zurück-Taste des Handys schließt
    offen = was;
    $('labor').hidden = false; $('track').inert = $('tabs').inert = true;
    $('laborListe').hidden = was !== 'liste'; $('laborSeite').hidden = was === 'liste';
    $('laborTitel').textContent = was === 'liste' ? 'Labor' : zu(was).name;
    $('laborInhalt').scrollTop = 0; $('laborZurueck').focus({ preventScroll: true });
  }
  function schliessen() {
    if (!offen) return;
    offen = ''; beende('seite');
    $('laborSeite').replaceChildren();
    $('labor').hidden = true; $('track').inert = $('tabs').inert = false;
    auffrischen(); // auf der Seite Geändertes gleich auf der Karte zeigen
    app.beiWechsel?.();
  }
  function zurueck() {
    const id = zurueckZu.pop();
    if (!id || !an.has(id)) return schliessen();
    offen = ''; oeffne(id); // neuer Eintrag im Verlauf, der alte ist gerade verbraucht
  }
  /** Ein Experiment öffnet ein anderes. Schließt David es, kommt er zum ersten zurück. */
  app.oeffnen = (von, id) => {
    if (!an.has(id)) return false;
    if (offen === von) zurueckZu.push(von);
    oeffne(id);
    return true;
  };
  app.istAn = id => an.has(id);
  app.schliessen = () => { if (offen) history.back(); };
  addEventListener('popstate', zurueck);
  $('laborZurueck').onclick = () => app.schliessen();
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && offen && !document.querySelector('dialog[open]')) app.schliessen(); });
  function zaehle(id) {
    const n = eigener.lies(`nutzung-${id}`, { mal: 0 });
    eigener.schreib(`nutzung-${id}`, { mal: n.mal + 1, zuletzt: tagPlus(0) });
  }
  function oeffne(id, start) {
    if (zu(id).direkt) { // nie zweimal zugleich: immer der Reiter, kein Vollbild
      if (offen) { zurueckZu.length = 0; app.schliessen(); }
      gewaehlt[zu(id).bereich] = id;
      app.zeigeReiter(zu(id).bereich);
      return reiterWechsel(app.reiter(), start); // beim Start über die Adresse kennt die App das Labor noch nicht
    }
    zeigeVoll(id);
    zaehle(id);
    const huelle = document.createElement('div');
    $('laborSeite').replaceChildren(huelle);
    starte(id, 'seite', huelle, { start });
  }

  // ---------- Fest in einem Reiter, mit Unterreitern ----------
  const gewaehlt = {}; // Bereich → Unterreiter; nach jedem Start der erste
  /** Ein Unterreiter startet beim ersten Betreten und läuft dann weiter, damit beim Zurückkommen alles noch so dasteht. */
  function imReiter(bereich, start) {
    const teil = EXPERIMENTE.filter(x => x.direkt && x.bereich === bereich);
    if (!teil.length) return;
    const platz = $('direkt-' + bereich), da = teil.filter(x => an.has(x.id));
    for (const x of teil) if (!an.has(x.id)) { beende('reiter:' + x.id); platz.querySelector(`[data-teil="${x.id}"]`)?.remove(); }
    const x = da.find(x => x.id === gewaehlt[bereich]) || da[0], leiste = $('leiste-' + bereich);
    leiste.hidden = !da.length;
    leiste.innerHTML = da.map(y => `<button type="button" data-unter="${y.id}" aria-current="${y === x}">${esc(y.direkt)}</button>`).join('');
    const jetzt = leiste.querySelector('[aria-current=true]');
    if (jetzt) leiste.scrollLeft = jetzt.offsetLeft - leiste.offsetLeft - 40; // auf dem Handy passen nicht alle nebeneinander
    for (const k of platz.children) k.hidden = k.dataset.teil !== x?.id;
    if (!x || app.reiter() !== bereich) return;
    const ort = 'reiter:' + x.id;
    if (laufend.has(ort) && !start) return laufend.get(ort).z.geaendert();
    platz.querySelector(`[data-teil="${x.id}"]`)?.remove();
    const huelle = document.createElement('div');
    huelle.dataset.teil = x.id;
    platz.append(huelle);
    zaehle(x.id);
    starte(x.id, 'seite', huelle, { start, ort, sichtbar: () => !offen && app.reiter() === bereich && !huelle.hidden });
  }
  document.addEventListener('click', e => {
    const id = e.target.closest('[data-unter]')?.dataset.unter;
    if (!id) return;
    const { bereich } = zu(id);
    gewaehlt[bereich] = id; imReiter(bereich);
    $('leiste-' + bereich).querySelector(`[data-unter="${id}"]`)?.focus({ preventScroll: true }); // die Leiste ist neu gezeichnet
  });
  let vorher = app.reiter();
  function reiterWechsel(id, start) {
    if (vorher !== id && [...laufend.keys()].some(o => o.startsWith('reiter:'))) auffrischen(); // Karte auf „Heute“ zeigt gleich den neuen Stand
    vorher = id;
    imReiter(id, start);
  }
  /** Steht in einem Reiter ein angefangenes Formular? Dann darf die App sich nicht neu laden. */
  const angefangen = () => [...document.querySelectorAll('[data-teil]')].some(h => [...h.shadowRoot?.querySelectorAll('form input:not([type=radio],[type=checkbox]), form textarea') || []].some(f => f.value));

  // ---------- Darstellung ----------
  const kachel = x => `<button type="button" class="tile" data-labor="${x.id}"><b>${esc(x.name)}</b><span>${esc(x.kurz)}</span></button>`;
  function zeichneKacheln() {
    for (const bereich of ['uebersicht', 'werkstatt', 'urlaub']) {
      const teil = EXPERIMENTE.filter(x => an.has(x.id) && x.bereich === bereich && !x.direkt);
      $('labor-' + bereich).innerHTML = teil.length ? `<h2>Aus dem Labor</h2><div class="tiles">${teil.map(kachel).join('')}</div>` : '';
    }
    $('leer-urlaub').hidden = EXPERIMENTE.some(x => x.bereich === 'urlaub' && an.has(x.id));
    $('laborKnopf').textContent = `Labor öffnen (${an.size} von ${EXPERIMENTE.length} an)`;
    $('laborBlock').hidden = !EXPERIMENTE.length;
  }
  function zeichneListe() {
    const gruppen = { uebersicht: 'Alltag', werkstatt: 'Werkstatt', urlaub: 'Urlaub' };
    $('laborListe').innerHTML = '<p class="note">Lauter Versuche. Alles ist anfangs aus. Was dir gefällt, bleibt an, den Rest lässt du einfach aus.</p>'
      + Object.entries(gruppen).map(([b, titel]) => {
        const teil = EXPERIMENTE.filter(x => x.bereich === b);
        return teil.length ? `<h2>${titel}</h2><ul class="list">${teil.map(x => `<li class="versuch"><label class="haken"><input type="checkbox" data-schalter="${x.id}"${an.has(x.id) ? ' checked' : ''}><span><b>${esc(x.name)}</b><span class="sub">${esc(x.kurz)}</span>${an.has(x.id) ? `<span class="sub">${nutzungText(eigener.lies(`nutzung-${x.id}`), tagPlus(0))}</span>` : x.skript && !app.skriptNeu?.() ? '<span class="sub">Braucht das neue Google-Skript.</span>' : ''}${fehler[x.id] ? `<span class="sub fehler">Fehler: ${esc(fehler[x.id])}</span>` : ''}</span></label>${an.has(x.id) ? `<button type="button" class="btn leise" data-labor="${x.id}">Öffnen</button><input class="urteil" maxlength="300" data-notiz="${x.id}" value="${esc(eigener.lies(`notiz-${x.id}`, ''))}" placeholder="Was fällt dir auf? Behalten oder weg?" aria-label="Notiz zu ${esc(x.name)}">` : ''}</li>`).join('')}</ul>` : '';
      }).join('') + '<div class="knoepfe"><button type="button" class="btn leise" id="laborKopieren">Notizen für Claude kopieren</button></div><p class="note">Kopiert, was du aufgeschrieben hast und wie oft du etwas geöffnet hast. Daraus wird später entschieden, was bleibt.</p>';
  }
  function zeichneKarten() {
    for (const [ort] of laufend) if (ort.startsWith('karte:')) beende(ort);
    $('laborKarten').replaceChildren();
    for (const x of EXPERIMENTE.filter(x => x.karte && an.has(x.id))) {
      const huelle = Object.assign(document.createElement('div'), { className: 'laborKarte' }), innen = document.createElement('div');
      const knopf = Object.assign(document.createElement('button'), { type: 'button', textContent: x.name });
      knopf.dataset.labor = x.id;
      huelle.append(knopf, innen); $('laborKarten').append(huelle);
      // Nicht aufeinander warten: Eine Karte, die hängt, hält die übrigen nicht auf. Kaputte fallen weg.
      starte(x.id, 'karte', innen).then(gut => {
        if (!gut) return huelle.remove();
        zeigeVolleKarten();
        // Eine leere Karte kann sich später von selbst füllen und umgekehrt.
        const inhalt = innen.shadowRoot?.querySelector('.inhalt');
        if (inhalt) new MutationObserver(zeigeVolleKarten).observe(inhalt, { childList: true, subtree: true, characterData: true });
      });
    }
  }
  /** Karten, die gerade nichts zu sagen haben, nehmen auf „Heute“ keinen Platz weg. */
  function zeigeVolleKarten() {
    for (const k of document.querySelectorAll('.laborKarte')) {
      const inhalt = k.lastChild.shadowRoot?.querySelector('.inhalt');
      k.hidden = !!inhalt && !inhalt.textContent.trim() && !inhalt.querySelector('svg,canvas,img');
    }
  }
  function auffrischen() { for (const { z } of laufend.values()) z.geaendert(); zeigeVolleKarten(); }
  document.addEventListener('click', e => { const id = e.target.closest('[data-labor]')?.dataset.labor; if (id && zu(id)) oeffne(id); });
  $('laborKnopf').onclick = () => { zeichneListe(); zeigeVoll('liste'); };
  $('laborListe').addEventListener('click', e => {
    if (e.target.id !== 'laborKopieren') return;
    const text = bewertungText(EXPERIMENTE.map(x => ({ ...x, an: an.has(x.id), nutzung: eigener.lies(`nutzung-${x.id}`), notiz: eigener.lies(`notiz-${x.id}`, '') })), tagPlus(0));
    navigator.clipboard.writeText(text).then(() => app.melde('Kopiert. Füg es im Chat ein.'), () => app.melde('Kopieren ging nicht.'));
  });
  $('laborListe').addEventListener('change', e => {
    if (e.target.dataset.notiz) return eigener.schreib(`notiz-${e.target.dataset.notiz}`, e.target.value.trim());
    const id = e.target.dataset.schalter;
    if (!id) return;
    if (e.target.checked) an.add(id); else an.delete(id);
    delete fehler[id];
    sichern(); zeichneListe(); zeichneKacheln(); zeichneKarten(); imReiter(zu(id).bereich);
    $('laborListe').querySelector(`[data-schalter="${id}"]`).focus({ preventScroll: true });
  });

  /** Kurzbefehle und „Teilen“ aus Android: ?labor=<id>&… oder ?titel=…&text=…&link=… */
  function ausAdresse() {
    const angaben = Object.fromEntries(new URLSearchParams(location.search));
    const id = angaben.labor || (['titel', 'text', 'link'].some(k => k in angaben) ? 'erfassen' : '');
    if (!id || 'state' in angaben) return; // state gehört zur Spotify-Anmeldung
    history.replaceState(null, '', location.pathname);
    delete angaben.labor;
    if (an.has(id)) oeffne(id, angaben);
    // Teilen soll auch ohne Labor gehen: ins normale Eingabefeld.
    else if (id === 'erfassen' && ['titel', 'text', 'link'].some(k => angaben[k])) app.eingeben([...new Set([angaben.titel, angaben.text, angaben.link].filter(Boolean))].join(' ').slice(0, 500));
    else if (zu(id)) app.melde(`Dafür bitte erst „${zu(id).name}“ im Labor einschalten.`);
  }
  // Notizen und Einstellungen der Experimente zwischen Handy und PC abgleichen, sobald das Google-Skript es kann.
  const geraete = erstelleGeraeteabgleich({ frage: a => app.skript('_abgleich', a), geaendert: ids => { for (const { id, z } of laufend.values()) if (ids.has(id)) z.geaendert(); zeigeVolleKarten(); } });
  beiSpeichern(geraete.bald);
  const holen = () => { if (an.size && !document.hidden) geraete.jetzt(); };
  document.addEventListener('visibilitychange', () => { if (document.hidden) geraete.sofortSenden(); else holen(); });
  zeichneKacheln(); zeichneKarten(); imReiter(vorher); ausAdresse(); holen();
  return {
    geaendert: auffrischen,
    reiter: reiterWechsel,
    offen: () => !!offen || angefangen()
  };
}
