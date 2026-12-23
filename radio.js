// Ansicht und Steuerung des Radios. Wird nur geladen, wenn David es eingeschaltet hat.
// Rechnen und Auswählen: logik/radio.js. Spotify: spotify.js. Hörkatalog: über das Google-Skript (dienst.js).
import { alsZeile, anwendenRadio, anzahlGespielt, GEHOERT_AB, laufendesAuffuellen, liedZu, offeneUris, plane, vielleichtGespielt, verlauf, zeileZu } from './logik/radio.js';
import { erstelleAbgleich } from './logik/abgleich.js';
import { tagPlus } from './logik/aufgaben.js';
import * as dienst from './dienst.js';
import * as spotify from './spotify.js';

const FRIST = 5000, LISTE = 25, WENIG = 25, SEITE = 30;
const TAKT_SICHTBAR = 5000, TAKT_NEBENBEI = 20000, KATALOG_ALLE = 600000;
const RUHE = 3500; // so lange meldet Spotify nach einem Befehl womöglich noch den alten Song
const HERKUNFT = { Profil: 'Passt zu dir', Rand: 'Vom Rand', Nachzug: 'Mehr von einem neuen Liebling', Einstreu: 'Eingestreut' };
const FEHLER = {
  netz: 'Kein Netz. Spotify ist gerade nicht erreichbar.',
  geraet: 'Spotify ist nicht offen. Öffne kurz die Spotify-App, komm zurück und tippe noch einmal.',
  bremse: 'Spotify bremst gerade. Gleich geht es weiter.'
};
const SYMBOL = {
  herz: '<path d="M12 20C5 15 3 11.5 3 8.5A4.5 4.5 0 0 1 12 7a4.5 4.5 0 0 1 9 1.5C21 11.5 19 15 12 20z"/>',
  runter: '<path d="M7 4v10M7 14l4 6c1.5 0 2.5-1 2-3l-.7-3H18a2 2 0 0 0 2-2.4l-1.2-6A2 2 0 0 0 16.9 4H3v10h4"/>',
  weiter: '<path d="M5 5l10 7-10 7zM19 5v14"/>',
  spielen: '<path d="M7 4l13 8-13 8z"/>',
  pause: '<path d="M8 5v14M16 5v14"/>'
};
const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const zeit = ms => { const s = Math.max(0, Math.floor(ms / 1000)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };
const alsTag = ms => new Date(ms).toLocaleDateString('sv-SE'); // JJJJ-MM-TT in Ortszeit

/** toast(text, rueckgaengig) zeigt eine Meldung; imBlick() sagt, ob der Reiter gerade offen ist. */
export async function starteRadio({ toast, imBlick }) {
  // ---------- Zustand ----------
  /** liste: eigene Songliste; uri/stand/t: letzter bekannter Platz darin; pruefen: Songs, die bei gesperrtem Handy gelaufen sein können */
  const lauf = { liste: [], uri: '', stand: 0, t: 0, draussen: false, pruefen: [], gespeichert: [], geliebt: [], angesehen: [], nachholen: [], fuellt: 0, ...dienst.radioLauf() };
  const merke = () => dienst.radioLaufSpeichern(lauf);
  let jetzt = null;       // was Spotify zuletzt meldete (oder was gleich laufen wird)
  let frisch = false;     // erst nach einer frischen Abfrage gelten die Knöpfe (Nachtrag 15, Bauvorgabe 1)
  let folge = 0, ruheBis = 0, naechste = 0, fragt = false, meldung = '', geordnet = -1;
  let fremd = {};         // Reaktion auf den fremden Song, der gerade läuft
  let gedankeZu = null, offen = '', mehr = SEITE;

  const abgleich = erstelleAbgleich({
    stand: dienst.radioStand(), speichere: dienst.radioSpeichern, wirkung: anwendenRadio, kern: 'songs',
    felder: ['songs', 'notizen', 'gewichte', 'vorrat', 'vorratLauf', 'auffuellen'],
    sende: b => dienst.sende(b, undefined, b.length && Date.now() - abgleich.stand.zeit < KATALOG_ALLE ? 'schreiben' : 'lesen'),
    geaendert: () => { gelesen = null; zeichneListen(); zeichneStatus(); }, melde: t => toast(t)
  });
  let gelesen = null;     // Stand samt offener Änderungen, bis zur nächsten Änderung gemerkt
  const daten = () => gelesen ||= abgleich.sicht();
  const bereit = () => !!abgleich.stand.songs?.length;
  const holen = async () => { if (!dienst.verbindung()) return; await abgleich.abgleichen(); if (bereit()) pruefeLieblinge(); };

  // ---------- Buchen ----------
  function buche(lied, reaktion, { zurueck, tag = tagPlus(0) } = {}) {
    abgleich.befehl({ uuid: crypto.randomUUID(), art: 'gespielt', zeile: alsZeile(lied, reaktion, tag, anzahlGespielt(daten().songs) + 1), zurueck }, 0);
    holen();
  }
  const reaktionZu = uri => bereit() && zeileZu(daten().songs, uri)?.Reaktion || '';
  const radioLied = uri => lauf.liste.find(l => l.uri === uri) || bereit() && liedZu(daten(), uri) || null;
  /** Speichern in Spotify darf misslingen, die Reaktion selbst zählt trotzdem. */
  async function liebling(uri, soll) {
    try {
      if (soll) {
        if (!lauf.nachholen.includes(uri)) lauf.nachholen.push(uri);
        if (!(await spotify.lieblinge([uri])).length) { await spotify.merken(uri); lauf.gespeichert.push(uri); }
      } else if (lauf.gespeichert.includes(uri)) { // zurücknehmen nur, was die App selbst gespeichert hat
        await spotify.vergessen(uri);
        lauf.gespeichert = lauf.gespeichert.filter(u => u !== uri);
      }
      lauf.nachholen = lauf.nachholen.filter(u => u !== uri);
    } catch (e) {
      console.error(e);
      toast(soll ? 'Like ist gemerkt. In deine Lieblingssongs kommt er, sobald Spotify wieder antwortet.' : 'Der Song steht noch in deinen Lieblingssongs.');
    }
    merke();
  }
  function reagiere(lied, reaktion) {
    const war = reaktionZu(lied.uri);
    const neu = war === reaktion ? 'gehört' : reaktion;
    buche(lied, neu, { zurueck: neu === 'gehört' });
    if (neu === 'Like') liebling(lied.uri, true); else if (war === 'Like') liebling(lied.uri, false);
    zeichne();
    return neu;
  }
  function notiere(text, song, zusatz, meldungText) {
    const uuid = crypto.randomUUID(), ausRadio = !!radioLied(song.uri);
    abgleich.befehl({ uuid, art: 'gedanke', text, zeile: { Datum: tagPlus(0), 'Künstler': song.kuenstler, Werk: song.album, Song: song.titel, Quelle: ausRadio ? 'Radio (Player)' : 'sonst (Player)', 'Spotify-Kennung': song.uri, ...zusatz } }, FRIST);
    toast(meldungText, () => { abgleich.zurueck(uuid); fremd = {}; zeichne(); });
    setTimeout(holen, FRIST + 50);
  }

  // ---------- Auswahl ----------
  function plan(laufend = null, anzahl = LISTE) {
    return plane({ daten: daten(), heute: tagPlus(0), anzahl, laufend, ohne: new Set(lauf.geliebt) });
  }
  /** Lieblingssongs kommen nicht ins Radio. Jeder Vorratssong wird dafür einmal nachgesehen. */
  let sieht = null;
  const pruefeLieblinge = () => sieht ||= (async () => {
    const neu = offeneUris(daten().vorrat).filter(u => u && !lauf.angesehen.includes(u));
    if (!neu.length || !spotify.angemeldet()) return;
    try {
      const drin = await spotify.lieblinge(neu);
      lauf.geliebt.push(...drin); lauf.angesehen.push(...neu);
      merke(); zeichneListen();
    } catch (e) { console.error(e); }
  })().finally(() => { sieht = null; });

  // ---------- Spotify steuern ----------
  /** Führt einen Befehl aus. Bis Spotify ihn umgesetzt hat, zählt die eigene Anzeige. */
  async function befehl(tun) {
    const nr = ++folge;
    ruheBis = Date.now() + RUHE; meldung = '';
    zeichne();
    try {
      await tun();
      if (nr === folge) { ruheBis = Date.now() + RUHE; naechste = ruheBis; }
      return true;
    } catch (e) {
      if (nr === folge) { ruheBis = 0; naechste = 0; fehlerZeigen(e); }
      return false;
    }
  }
  function fehlerZeigen(e) {
    if (!e.art) console.error(e);
    meldung = FEHLER[e.art] || (e.art === 'anmelden' ? e.message : 'Spotify hat das nicht angenommen. Versuch es gleich noch einmal.');
    if (e.art === 'spotify') console.error(e.message);
    if (e.warten) naechste = Date.now() + e.warten;
    zeichne();
  }
  function starteListe(liste, stelle = 0) {
    const l = liste[0];
    jetzt = { bild: jetzt?.uri === l.uri ? jetzt.bild : '', dauer: jetzt?.uri === l.uri ? jetzt.dauer : 0, geraet: jetzt?.geraet || '', ...l, stand: stelle, spielt: true, t: Date.now() };
    Object.assign(lauf, { liste, uri: l.uri, stand: stelle, t: Date.now(), draussen: false });
    merke();
    return befehl(() => spotify.spiele(liste.map(x => x.uri), stelle));
  }
  /** Radio starten oder dort weitermachen, wo es unterbrochen wurde. */
  async function starten() {
    if (!bereit()) { meldung = 'Der Hörkatalog ist noch nicht geladen.'; return zeichne(); }
    knopfRuhe(true);
    await pruefeLieblinge();
    knopfRuhe(false);
    const i = lauf.liste.findIndex(l => l.uri === lauf.uri), hier = lauf.liste[i];
    const weiter = hier && !['entfernt', 'übersprungen'].includes(reaktionZu(hier.uri)) && !lauf.zuEnde;
    const { liste } = plan(weiter && !reaktionZu(hier.uri) ? hier : null);
    lauf.zuEnde = false;
    if (weiter) return starteListe([hier, ...liste], lauf.stand);
    if (liste.length) return starteListe(liste);
    leer();
  }
  /** Sagt bei leerem oder fehlendem Vorrat, was als Nächstes zu tun ist. */
  function vorratText(verfuegbar = 0) {
    const { vorrat } = daten(), fuellt = fuelltGerade();
    if (!vorrat?.length) return 'Der Vorrat ist noch nicht eingerichtet. Im Hörkatalog fehlt der Reiter „Vorrat“, vorher kann das Radio nichts spielen.';
    if (verfuegbar) return `Noch ${verfuegbar} ${verfuegbar === 1 ? 'Song' : 'Songs'} im Vorrat.` + (fuellt ? ' Claude sucht gerade neue.' : verfuegbar < WENIG ? ' Das wird knapp.' : '');
    const leerText = vorrat.length > 1 ? 'Im Vorrat ist kein passender Song mehr.' : 'Der Vorrat ist noch leer.';
    if (fuellt) return leerText + ' Claude sucht gerade neue Songs, das dauert etwa 5 bis 12 Minuten.';
    return leerText + (abgleich.stand.auffuellen?.geht ? ' Tippe auf „Vorrat auffüllen“, dann sucht Claude neue Songs. Das dauert etwa 5 bis 12 Minuten.' : ' Zum Auffüllen fehlt noch der Startschlüssel im Google-Skript.');
  }
  function leer() {
    meldung = vorratText();
    if (jetzt?.spielt) { jetzt.spielt = false; const text = meldung; befehl(spotify.pause); meldung = text; }
    zeichne();
  }
  /** Weiter oder Dislike: buchen, ab dem echten Stand neu rechnen, neue Liste starten. */
  let letztesWeiter = 0; // Ein Doppeltipp soll nicht auch den Song danach überspringen, den noch niemand gehört hat.
  function weiter(dislike) {
    if (Date.now() - letztesWeiter < 700) return;
    letztesWeiter = Date.now();
    const lied = radioLied(jetzt.uri);
    if (!lied || !lauf.liste.some(l => l.uri === jetzt.uri)) {
      if (dislike && !lied) fremdeReaktion('Dislike', 'negativ');
      else if (dislike && reaktionZu(lied.uri) !== 'entfernt') reagiere(lied, 'entfernt');
      return befehl(spotify.naechster);
    }
    const war = reaktionZu(lied.uri), stelle = stelleJetzt();
    if (dislike && war !== 'entfernt') reagiere(lied, 'entfernt');
    else if (!war) buche(lied, stelle < GEHOERT_AB ? 'übersprungen' : 'gehört');
    const { liste } = plan();
    lauf.zuEnde = true; merke();
    if (!liste.length) return leer();
    lauf.zuEnde = false;
    return starteListe(liste);
  }
  function fremdeReaktion(text, richtung) {
    if (fremd.uri === jetzt.uri) return;
    fremd = { uri: jetzt.uri, text };
    notiere(text, jetzt, { Richtung: richtung }, `${text} zu „${jetzt.titel}“ gemerkt`);
  }
  async function spielPause() {
    if (jetzt.spielt) { Object.assign(jetzt, { stand: stelleJetzt(), t: Date.now(), spielt: false }); return befehl(spotify.pause); }
    Object.assign(jetzt, { t: Date.now(), spielt: true });
    const geklappt = await befehl(spotify.weiterspielen);
    // Nach langer Pause hat Spotify das Gerät vergessen: eigene Liste an derselben Stelle neu starten.
    if (!geklappt && lauf.liste.some(l => l.uri === jetzt?.uri)) { Object.assign(lauf, { uri: jetzt.uri, stand: jetzt.stand }); return starten(); }
    if (!geklappt) { jetzt.spielt = false; zeichne(); }
  }

  // ---------- Nachsehen, was läuft ----------
  const stelleJetzt = () => jetzt ? Math.min(jetzt.stand + (jetzt.spielt ? Date.now() - jetzt.t : 0), jetzt.dauer || Infinity) : 0;
  async function nachsehen() {
    if (fragt || !spotify.angemeldet()) return;
    fragt = true;
    const nr = folge;
    try {
      const neu = await spotify.spieler();
      if (nr !== folge || Date.now() < ruheBis) return; // inzwischen kam ein Knopfdruck, die Antwort ist überholt
      verarbeite(neu);
      frisch = true;
      if (neu?.spielt || Object.values(FEHLER).includes(meldung) && neu) meldung = '';
      naechste = Date.now() + (imBlick() ? TAKT_SICHTBAR : TAKT_NEBENBEI);
      if (neu?.spielt) naechste = Math.min(naechste, Math.max(Date.now() + 700, neu.t + neu.dauer - neu.stand + 700));
      zeichne();
      await nachtragen();
      if (lauf.nachholen.length && nr === folge) await liebling(lauf.nachholen[0], reaktionZu(lauf.nachholen[0]) === 'Like');
    } catch (e) {
      naechste = Date.now() + TAKT_NEBENBEI;
      if (nr === folge) fehlerZeigen(e);
    } finally { fragt = false; }
  }
  function verarbeite(neu) {
    const eigen = neu && lauf.liste.some(l => l.uri === neu.uri);
    if (neu?.uri !== lauf.uri && !lauf.draussen && lauf.uri && bereit()) {
      const seit = lauf.t;
      for (const l of vielleichtGespielt(lauf.liste, lauf.uri, neu?.uri)) if (!reaktionZu(l.uri)) lauf.pruefen.push({ lied: l, seit, versuche: 0, um: 0 });
      // Läuft nun etwas anderes, ist offen, wie weit die eigene Liste kam. Auch das sagt der Spotify-Verlauf.
      if (!eigen) lauf.bisWohin = { seit, versuche: 0, um: 0 };
    }
    lauf.draussen = !eigen;
    if (eigen) {
      Object.assign(lauf, { uri: neu.uri, stand: neu.stand, t: neu.t, zuEnde: false, bisWohin: null });
      if (neu.stand >= GEHOERT_AB && bereit() && !reaktionZu(neu.uri)) buche(radioLied(neu.uri), 'gehört');
      if (neu.durcheinander && geordnet !== folge) { geordnet = folge; spotify.reihenfolgeFest().catch(e => console.error(e)); }
    }
    if (neu?.uri !== jetzt?.uri) fremd = {};
    jetzt = neu;
    merke();
    if (eigen && neu.spielt && bereit()) nachfuellen(neu);
  }
  /** Bevor die Liste ausläuft, eine neue anhängen. Der laufende Song geht an derselben Stelle weiter. */
  function nachfuellen(neu) {
    const rest = lauf.liste.length - 1 - lauf.liste.findIndex(l => l.uri === neu.uri);
    if (rest > 2 || lauf.versucht === neu.uri) return;
    lauf.versucht = neu.uri; // je Song höchstens einmal
    const hier = radioLied(neu.uri), { liste } = plan(reaktionZu(neu.uri) ? null : hier);
    if (liste.length > rest) starteListe([hier, ...liste], neu.stand + Date.now() - neu.t);
  }
  /** Bei gesperrtem Handy Gespieltes nachtragen. Was der Spotify-Verlauf nicht bestätigt, wird nicht gewertet. */
  async function nachtragen() {
    const faellig = [...lauf.pruefen, ...lauf.bisWohin ? [lauf.bisWohin] : []].filter(p => Date.now() - p.um > 8000);
    if (!faellig.length || !bereit()) return;
    const gehoert = await spotify.zuletzt(), seitDann = p => u => gehoert.get(u) > p.seit - 600000;
    for (const p of faellig) { p.um = Date.now(); p.versuche++; }
    for (const p of lauf.pruefen) if (seitDann(p)(p.lied.uri) && !reaktionZu(p.lied.uri)) buche(p.lied, 'gehört', { tag: alsTag(gehoert.get(p.lied.uri)) });
    lauf.pruefen = lauf.pruefen.filter(p => !reaktionZu(p.lied.uri) && p.versuche < 5);
    if (lauf.bisWohin && lauf.draussen) {
      const letzter = lauf.liste.findLast(l => seitDann(lauf.bisWohin)(l.uri));
      if (letzter && letzter.uri !== lauf.uri) Object.assign(lauf, { uri: letzter.uri, zuEnde: true });
      if (lauf.bisWohin.versuche >= 5) lauf.bisWohin = null;
    }
    merke();
  }

  // ---------- Vorrat auffüllen ----------
  const letzterLauf = () => laufendesAuffuellen(daten().vorratLauf, Date.now());
  // Die Aufgabe trägt sich erst nach ein paar Minuten selbst ein. Bis dahin zählt der eigene Start.
  const fuelltGerade = () => !!letzterLauf() || Date.now() - lauf.fuellt < 4 * 60000;
  async function auffuellen() {
    $('radioFuellen').disabled = true;
    const uuid = crypto.randomUUID();
    let r;
    try { r = await dienst.sende([{ uuid, art: 'auffuellen' }], undefined, 'schreiben'); } catch { r = {}; }
    if (r.ergebnisse?.[uuid] === 'ok') { lauf.fuellt = Date.now(); merke(); toast('Claude sucht neue Songs. Das dauert etwa 5 bis 12 Minuten.'); }
    else toast(r.ergebnisse?.[uuid] === 'abgelehnt' ? 'Nicht gestartet. Entweder läuft die Suche schon, oder der Startschlüssel im Google-Skript stimmt nicht.' : 'Das Google-Skript antwortet gerade nicht.');
    zeichneListen();
  }

  // ---------- Darstellung ----------
  $('radioKnoepfe').innerHTML = [['dislike', 'runter', 'Gefällt mir nicht'], ['play', 'spielen', 'Abspielen'], ['weiter', 'weiter', 'Weiter'], ['like', 'herz', 'Gefällt mir']]
    .map(([id, bild, name]) => `<button type="button" data-r="${id}" aria-label="${name}"><svg viewBox="0 0 24 24" aria-hidden="true">${SYMBOL[bild]}</svg></button>`).join('');
  const knopf = id => $('radioKnoepfe').querySelector(`[data-r="${id}"]`);
  const knopfRuhe = ruht => { $('radioStart').disabled = ruht; };

  function zeichne() {
    const an = spotify.angemeldet();
    $('radioAnmelden').hidden = an;
    $('radioSpieler').hidden = !an || !jetzt;
    const eigen = !!jetzt && lauf.liste.some(l => l.uri === jetzt.uri), lied = jetzt && radioLied(jetzt.uri);
    $('radioStart').hidden = !an || !frisch || eigen;
    $('radioStart').textContent = lauf.uri && !lauf.zuEnde ? 'Radio fortsetzen' : 'Radio starten';
    $('radioMeldung').textContent = meldung || (an && !frisch ? 'Schaue nach, was gerade läuft …' : '');
    $('radioSpotify').hidden = meldung !== FEHLER.geraet;
    if (!an || !jetzt) return;
    if ($('radioBild').dataset.url !== jetzt.bild) {
      $('radioBild').dataset.url = jetzt.bild;
      $('radioBild').innerHTML = jetzt.bild ? `<img src="${esc(jetzt.bild)}" alt="">` : '';
    }
    $('radioHerkunft').textContent = !lied ? 'Läuft außerhalb des Radios' : eigen ? HERKUNFT[lied.herkunft] || '' : 'Aus deinem Radio';
    $('radioTitel').textContent = jetzt.titel;
    $('radioKuenstler').textContent = jetzt.kuenstler;
    $('radioAlbum').textContent = [jetzt.album, jetzt.geraet && `läuft auf ${jetzt.geraet}`].filter(Boolean).join(' · ');
    const r = lied ? reaktionZu(jetzt.uri) : fremd.uri === jetzt.uri ? { Like: 'Like', Dislike: 'entfernt' }[fremd.text] : '';
    knopf('like').setAttribute('aria-pressed', r === 'Like');
    knopf('dislike').setAttribute('aria-pressed', r === 'entfernt');
    const p = knopf('play');
    if (p.dataset.spielt !== String(jetzt.spielt)) {
      p.dataset.spielt = jetzt.spielt; p.setAttribute('aria-label', jetzt.spielt ? 'Pause' : 'Abspielen');
      p.querySelector('svg').innerHTML = SYMBOL[jetzt.spielt ? 'pause' : 'spielen'];
    }
    for (const b of $('radioKnoepfe').children) b.disabled = !frisch || (!bereit() && ['like', 'dislike'].includes(b.dataset.r));
    zeichneZeit();
    if (!gedankeZu) $('gedankeIn').placeholder = 'Gedanke zu diesem Song';
  }
  function zeichneZeit() {
    if (!jetzt) return;
    const s = stelleJetzt();
    $('radioBalken').style.width = (jetzt.dauer ? s / jetzt.dauer * 100 : 0) + '%';
    $('radioZeit').textContent = jetzt.dauer ? `${zeit(s)} / ${zeit(jetzt.dauer)}` : '';
  }
  function zeichneStatus() {
    const f = abgleich.fehler();
    $('radioKatalog').textContent = !dienst.verbindung() ? 'Verbinde zuerst die App mit deinem Google-Skript (unter „Übersicht“).'
      : f === 'netz' || f === 'skript' ? 'Der Hörkatalog ist gerade nicht erreichbar. Änderungen werden gemerkt.'
        : f ? 'Das Google-Skript kommt nicht an den Hörkatalog. Bitte dort „pruefen“ ausführen.'
          : !bereit() && !abgleich.laeuft() ? 'Das Google-Skript kennt das Radio noch nicht. Bitte den neuen Code einfügen.'
            : !bereit() ? 'Der Hörkatalog wird geladen …' : '';
  }
  function zeichneListen() {
    if (!bereit()) return;
    const { verfuegbar } = plan(null, 0), angelegt = !!daten().vorrat?.length, fuellt = fuelltGerade();
    $('radioVorrat').textContent = vorratText(verfuegbar);
    $('radioVorrat').classList.toggle('knapp', angelegt && verfuegbar < WENIG && !fuellt);
    $('radioFuellen').hidden = !angelegt || !abgleich.stand.auffuellen?.geht;
    $('radioFuellen').disabled = fuellt;
    zeichneVerlauf();
  }
  function zeichneVerlauf() {
    const alle = verlauf(daten().songs, $('radioSuche').value), zeichen = { like: '♥', entfernt: '✕', 'übersprungen': '»' };
    let tag = '';
    $('radioVerlauf').innerHTML = alle.slice(0, mehr).map(s => {
      const id = s.uri + s.datum, kopf = s.datum !== tag ? `<li class="tagkopf">${esc(new Date(s.datum.slice(0, 10) + 'T12:00').toLocaleDateString('de-DE', { weekday: 'short', day: 'numeric', month: 'long' }))}</li>` : '';
      tag = s.datum;
      const art = Object.keys(zeichen).find(k => s.reaktion.toLowerCase().includes(k)), link = /^spotify:track:(\w+)$/.exec(s.uri)?.[1];
      const taste = (r, name) => `<button type="button" data-v="${r}"${s.reaktion === r ? ' class="ok"' : ''}>${name}</button>`;
      return kopf + `<li data-id="${esc(id)}" data-uri="${esc(s.uri)}"><button type="button" class="wahl lied" aria-expanded="${offen === id}"><span><b>${esc(s.titel)}</b><span class="sub">${esc(s.kuenstler)}</span></span><span class="reaktion ${art || ''}" title="${esc(s.reaktion)}">${zeichen[art] || ''}</span></button>${offen === id ? `<div class="act">${link ? `<a href="https://open.spotify.com/track/${link}" target="_blank" rel="noopener">In Spotify öffnen</a>` : ''}${s.radio ? taste('Like', 'Gefällt mir') + taste('entfernt', 'Gefällt mir nicht') : ''}</div>` : ''}</li>`;
    }).join('') || '<li class="note">Nichts gefunden.</li>';
    $('radioMehr').hidden = alle.length <= mehr;
  }

  // ---------- Bedienung ----------
  $('radioKnoepfe').addEventListener('click', e => {
    const was = e.target.closest('button')?.dataset.r;
    if (!was || !jetzt) return;
    if (was === 'play') spielPause();
    if (was === 'weiter') weiter(false);
    if (was === 'dislike') weiter(true);
    if (was === 'like') {
      const lied = radioLied(jetzt.uri);
      if (lied) reagiere(lied, 'Like'); else fremdeReaktion('Like', 'positiv');
      zeichne();
    }
  });
  $('radioStart').onclick = starten;
  $('radioFuellen').onclick = auffuellen;
  // Ein Gedanke gehört zu dem Song, der beim Antippen des Feldes lief, auch wenn inzwischen der nächste spielt.
  $('gedankeIn').addEventListener('focus', () => {
    if (!gedankeZu && jetzt) gedankeZu = { ...jetzt };
    $('gedankeSong').textContent = gedankeZu ? `zu „${gedankeZu.titel}“ von ${gedankeZu.kuenstler}` : '';
  });
  $('gedankeIn').addEventListener('blur', () => { if (!$('gedankeIn').value.trim()) { gedankeZu = null; $('gedankeSong').textContent = ''; } });
  $('gedankeForm').addEventListener('submit', e => {
    e.preventDefault();
    const text = $('gedankeIn').value.trim(), song = gedankeZu;
    if (!text || !song) return;
    if (!bereit()) return toast('Der Hörkatalog ist noch nicht geladen.');
    $('gedankeIn').value = ''; gedankeZu = null; $('gedankeSong').textContent = ''; $('gedankeIn').blur();
    notiere(text, { ...song, ...radioLied(song.uri) }, {}, `Gedanke zu „${song.titel}“ gemerkt`);
  });
  $('radioSuche').addEventListener('input', () => { mehr = SEITE; if (bereit()) zeichneVerlauf(); });
  $('radioMehr').onclick = () => { mehr += SEITE; zeichneVerlauf(); };
  $('radioVerlauf').addEventListener('click', e => {
    const li = e.target.closest('li[data-id]'), r = e.target.closest('button')?.dataset.v;
    if (!li || e.target.closest('a')) return;
    if (r) reagiere(liedZu(daten(), li.dataset.uri), r);
    else if (e.target.closest('.lied')) { offen = offen === li.dataset.id ? '' : li.dataset.id; zeichneVerlauf(); }
  });
  $('radioClientId').value = spotify.clientId();
  $('radioRueck').textContent = spotify.rueckadresse;
  $('radioAnmelden').addEventListener('submit', e => {
    e.preventDefault();
    const id = $('radioClientId').value.trim();
    if (!spotify.istClientId(id)) { meldung = 'Die Client-ID hat 32 Zeichen (Ziffern und Buchstaben a bis f).'; return zeichne(); }
    spotify.anmelden(id);
  });

  // ---------- Takt ----------
  setInterval(() => {
    if (document.hidden) return;
    if (imBlick()) zeichneZeit();
    if (Date.now() >= naechste && Date.now() >= ruheBis) nachsehen();
  }, 1000);
  setInterval(() => {
    if (document.hidden || !bereit() && !dienst.verbindung()) return;
    if (abgleich.stand.befehle.length || fuelltGerade() || Date.now() - abgleich.stand.zeit > KATALOG_ALLE) holen();
  }, 60000);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) { frisch = false; if (abgleich.stand.befehle.length) { abgleich.fristenBeenden(); holen(); } return; }
    naechste = 0; zeichne(); nachsehen(); holen();
  });
  addEventListener('online', () => { naechste = 0; holen(); });

  if (spotify.istRueckkehr()) try { await spotify.nachAnmeldung(); } catch (e) { fehlerZeigen(e); }
  zeichne(); zeichneListen(); zeichneStatus();
  nachsehen(); holen();
}
