// Vorübergehende Testseite für das geplante Radio-Modul (Spezifikation, Nachtrag 13 bis 15). Unabhängig von der App.
const RECHTE = 'user-read-playback-state user-modify-playback-state user-read-recently-played user-library-read user-library-modify';
const RUECK = location.origin + location.pathname;
const $ = id => document.getElementById(id);
const lies = k => { try { return JSON.parse(localStorage.getItem('spotifytest-' + k)); } catch { return null; } };
const merke = (k, v) => localStorage.setItem('spotifytest-' + k, JSON.stringify(v));
const warte = ms => new Promise(r => setTimeout(r, ms));
const sek = ms => Math.round(ms / 1000) + ' s';

// ---------- Protokoll ----------
let protokoll = lies('protokoll') || [];
function notiere(text) {
  protokoll.push(new Date().toLocaleString('de-DE', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' }) + ' · ' + text);
  merke('protokoll', protokoll);
  zeigeProtokoll();
}
function zeigeProtokoll() {
  $('protokoll').replaceChildren(...[...protokoll].reverse().map(t => Object.assign(document.createElement('li'), { textContent: t })));
}

// ---------- Anmeldung (Authorization Code mit PKCE, ohne Geheimnis) ----------
const b64 = bytes => btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
async function anmelden() {
  const id = $('clientId').value.trim();
  if (!/^[0-9a-f]{32}$/i.test(id)) { $('anmeldenMeldung').textContent = 'Die Client-ID hat 32 Zeichen (Ziffern und Buchstaben a bis f).'; return; }
  const pruefer = b64(crypto.getRandomValues(new Uint8Array(48))), state = b64(crypto.getRandomValues(new Uint8Array(12)));
  merke('id', id); merke('anmeldung', { pruefer, state });
  const hash = b64(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(pruefer))));
  location.href = 'https://accounts.spotify.com/authorize?' + new URLSearchParams({ client_id: id, response_type: 'code', redirect_uri: RUECK, state, scope: RECHTE, code_challenge_method: 'S256', code_challenge: hash });
}
async function holeToken(felder) {
  const r = await fetch('https://accounts.spotify.com/api/token', { method: 'POST', body: new URLSearchParams({ client_id: lies('id'), ...felder }) });
  const j = await r.json();
  if (!r.ok) throw new Error('Anmeldung: ' + (j.error_description || j.error || r.status));
  merke('token', { zugang: j.access_token, bis: Date.now() + (j.expires_in - 60) * 1000, erneuern: j.refresh_token || lies('token')?.erneuern });
}
async function nachAnmeldung() {
  const p = new URLSearchParams(location.search);
  if (!p.has('code') && !p.has('error')) return;
  history.replaceState(null, '', RUECK);
  const a = lies('anmeldung');
  localStorage.removeItem('spotifytest-anmeldung');
  if (p.has('error') || !a || p.get('state') !== a.state) throw new Error('Die Anmeldung wurde abgebrochen.');
  merke('rechte', RECHTE);
  await holeToken({ grant_type: 'authorization_code', code: p.get('code'), redirect_uri: RUECK, code_verifier: a.pruefer });
}

// ---------- Spotify ----------
/** Kurze Netzlücken überbrücken. Alle Aufrufe hier dürfen doppelt ankommen. */
async function nochmal(tun) {
  for (let i = 0; ; i++) try { return await tun(); } catch (e) { if (i === 3) throw e; await warte(2000); }
}
async function api(methode, pfad, koerper) {
  if (lies('token').bis < Date.now()) await holeToken({ grant_type: 'refresh_token', refresh_token: lies('token').erneuern });
  const r = await nochmal(() => fetch('https://api.spotify.com/v1' + pfad, { method: methode, headers: { Authorization: 'Bearer ' + lies('token').zugang, ...(koerper && { 'Content-Type': 'application/json' }) }, body: koerper && JSON.stringify(koerper) }));
  const text = await r.text();
  let j = null;
  try { j = text ? JSON.parse(text) : null; } catch { /* manche Antworten sind kein JSON */ }
  if (!r.ok) throw Object.assign(new Error(`${methode} ${pfad.split('?')[0]}: ${r.status} ${j?.error?.reason || j?.error?.message || ''}`), { status: r.status, warten: +r.headers.get('Retry-After') || 0 });
  return j;
}
const name = t => t ? `${t.name} (${(t.artists || []).map(a => a.name).join(', ')})` : 'nichts';

const spieler = async () => {
  const s = await api('GET', '/me/player');
  return s?.item ? { uri: s.item.uri, stand: s.progress_ms, dauer: s.item.duration_ms, spielt: s.is_playing, t: Date.now() } : null;
};

// ---------- Anzeige ----------
const sage = text => { $('anleitung').textContent = text; };
function zeigeSong(uri) { $('song').textContent = uri ? titelVon(uri) : 'Es läuft nichts.'; }
/** runde: { liste: [{uri, titel, dauer}], anker: {uri, stand, t}, fertig } – übersteht, dass Android die Seite schließt. */
let runde = lies('runde');
const sichern = () => merke('runde', runde);
const titelVon = uri => runde?.liste.find(l => l.uri === uri)?.titel || 'ein Song außerhalb der Testliste';

// ---------- Teil 1: gleich nach dem Start, etwa 2 Minuten ----------
async function liste() {
  const gesehen = new Set();
  const alle = (await api('GET', '/me/tracks?limit=50')).items.map(i => i.track).filter(t => t?.uri.startsWith('spotify:track:') && t.is_playable !== false && !gesehen.has(t.uri) && gesehen.add(t.uri));
  if (alle.length < 8) throw new Error('Dafür braucht es mindestens 8 Lieblingssongs.');
  return alle.sort(() => Math.random() - 0.5).slice(0, 25);
}
/** Speichert einen Song, der noch kein Lieblingssong ist, prüft das und nimmt ihn gleich wieder heraus. */
async function likeTest(songs) {
  const drin = async uri => (await api('GET', '/me/library/contains?uris=' + encodeURIComponent(uri)))[0];
  for (const s of songs.slice(0, 6)) {
    const { items } = await api('GET', `/albums/${s.album.id}/tracks?limit=20`);
    for (const { uri } of items.slice(0, 4)) {
      if (await drin(uri)) continue;
      merke('testlike', uri);
      await api('PUT', '/me/library?uris=' + encodeURIComponent(uri));
      const da = await drin(uri);
      await likeAufraeumen();
      return notiere(`Like speichern: ${da ? 'klappt' : 'klappt nicht'}. Wieder entfernt: ${await drin(uri) ? 'NEIN' : 'ja'}.`);
    }
  }
  notiere('Like speichern: kein passender Song gefunden.');
}
/** Auch nach einem Abbruch darf kein Test-Like übrig bleiben. */
async function likeAufraeumen() {
  const uri = lies('testlike');
  if (!uri) return;
  await api('DELETE', '/me/library?uris=' + encodeURIComponent(uri));
  localStorage.removeItem('spotifytest-testlike');
}
async function geraet() {
  const { devices } = await api('GET', '/me/player/devices');
  const d = devices.find(x => x.is_active) || devices.find(x => x.type === 'Smartphone') || devices[0];
  if (!d) throw new Error('Spotify ist nicht offen. Öffne kurz die Spotify-App, starte irgendeinen Song und tippe hier noch einmal auf „Test starten“.');
  return '?device_id=' + encodeURIComponent(d.id);
}
/** Springt kurz vor das Songende und misst, wie spät Spotify den Wechsel meldet. */
async function wechselTest(nr) {
  const alt = await spieler();
  if (!alt) return notiere(`Wechsel ${nr}: Es läuft nichts.`);
  await api('PUT', '/me/player/seek?position_ms=' + (alt.dauer - 12000));
  const ende = Date.now() + 12000;
  let verdeckt = document.hidden;
  while (Date.now() < ende + 90000) {
    await warte(1500);
    verdeckt ||= document.hidden;
    const neu = await spieler();
    if (!neu || neu.uri === alt.uri) continue;
    zeigeSong(neu.uri);
    const soll = runde.liste[runde.liste.findIndex(l => l.uri === alt.uri) + 1]?.uri;
    return notiere(`Wechsel ${nr}: ${sek(Math.max(0, Date.now() - ende))} nach dem Songende gemeldet, ${neu.uri === soll ? 'richtiger Song' : 'NICHT der erwartete Song'}.${verdeckt ? ' (Seite war zwischendurch verdeckt.)' : ''}`);
  }
  notiere(`Wechsel ${nr}: nach 90 s immer noch der alte Song gemeldet. HÄNGT.`);
}
let beschaeftigt = false;
$('start').onclick = async () => {
  if (beschaeftigt) return;
  beschaeftigt = true;
  $('start').hidden = true; $('kopieren').hidden = true;
  let wach = null;
  try {
    wach = await navigator.wakeLock?.request('screen').catch(() => null);
    protokoll = []; runde = null; localStorage.removeItem('spotifytest-runde');
    sage('Läuft. Lass diese Seite etwa 2 Minuten offen, die Musik springt dabei ein paarmal.');
    notiere('Test beginnt.');
    const ziel = await geraet(), songs = await liste();
    runde = { liste: songs.map(t => ({ uri: t.uri, titel: name(t), dauer: t.duration_ms })) };
    try { await likeTest(songs); } catch (e) { notiere('Like speichern: Fehler ' + e.message); await likeAufraeumen().catch(() => {}); }
    await api('PUT', '/me/player/play' + ziel, { uris: runde.liste.map(l => l.uri) });
    await warte(2500);
    await api('PUT', '/me/player/shuffle?state=false').catch(e => notiere('Zufallswiedergabe aus: ' + e.message));
    await api('PUT', '/me/player/repeat?state=off').catch(e => notiere('Wiederholen aus: ' + e.message));
    for (let i = 1; i <= 3; i++) { await wechselTest(i); await warte(3000); }
    await ankern();
    if (!runde.anker) throw new Error('Spotify spielt die Testliste nicht mehr. Bitte noch einmal starten.');
    sage('Erster Teil fertig. Sperr jetzt das Handy und hör einfach weiter, mindestens 10 Minuten und ohne zu springen. Danach öffnest du nur diese Seite wieder.');
  } catch (e) {
    notiere('Abgebrochen: ' + e.message);
    runde = null; localStorage.removeItem('spotifytest-runde');
    sage(e.message); $('start').hidden = false;
  } finally { beschaeftigt = false; wach?.release?.(); }
};

// ---------- Teil 2: beim Zurückkommen ----------
/** Merkt sich, was gerade läuft. Daraus lässt sich später errechnen, was laufen müsste. */
async function ankern() {
  const s = await spieler();
  runde.anker = s?.spielt && runde.liste.some(l => l.uri === s.uri) ? { uri: s.uri, stand: s.stand, t: s.t } : null;
  sichern(); zeigeSong(s?.uri);
}
/** Was müsste zum Zeitpunkt t laufen, wenn niemand eingegriffen hat? fertig = inzwischen zu Ende gespielte Songs. */
function erwartet({ liste: l, anker }, t) {
  let i = l.findIndex(x => x.uri === anker.uri), stand = anker.stand + t - anker.t;
  const fertig = [];
  while (i < l.length && stand >= l[i].dauer) { stand -= l[i].dauer; fertig.push(l[i++].uri); }
  return { uri: l[i]?.uri, stand, fertig };
}
async function zurueck() {
  if (beschaeftigt || !runde?.anker) return;
  const dauer = Date.now() - runde.anker.t;
  if (dauer < 60000) return;
  beschaeftigt = true;
  sage('Wird ausgewertet, bitte etwa eine Minute offen lassen …');
  try {
    const start = Date.now();
    let s = await spieler(), soll = erwartet(runde, Date.now());
    const { fertig } = soll;
    const passt = () => s?.uri === soll.uri;
    notiere(`Nach ${Math.round(dauer / 60000)} Min.: Spotify meldet „${s ? titelVon(s.uri) : 'nichts'}“ bei ${sek(s?.stand || 0)}${s?.spielt ? '' : ' (pausiert)'}. Erwartet: „${soll.uri ? titelVon(soll.uri) : 'Ende der Liste'}“ bei ${sek(soll.stand)}. ${passt() ? 'STIMMT.' : 'WEICHT AB.'}`);
    if (!passt() && s?.spielt) {
      while (!passt() && Date.now() - start < 40000) { await warte(4000); s = await spieler(); soll = erwartet(runde, Date.now()); }
      notiere(passt() ? `Nach ${sek(Date.now() - start)} stimmt es.` : `Auch nach ${sek(Date.now() - start)} noch abweichend: „${s ? titelVon(s.uri) : 'nichts'}“.`);
    }
    let fehlt = fertig;
    for (let i = 0; i < 3 && fertig.length; i++) {
      if (i) await warte(10000);
      const gehoert = new Set((await api('GET', '/me/player/recently-played?limit=50')).items.filter(x => Date.parse(x.played_at) > runde.anker.t - 600000).map(x => x.track.uri));
      fehlt = fertig.filter(u => !gehoert.has(u));
      if (!fehlt.length) break;
    }
    notiere(fertig.length ? `Verlauf: ${fertig.length - fehlt.length} von ${fertig.length} zu Ende gespielten Songs stehen drin (nach ${sek(Date.now() - start)}).${fehlt.length ? ' Es fehlen: ' + fehlt.map(titelVon).join(', ') : ''}` : 'Verlauf: Es war noch kein Song zu Ende.');
    if (fertig.length >= 2) runde.fertig = true;
    await ankern();
    sage(runde.fertig ? 'Fertig, danke! Tippe auf „Ergebnis kopieren“ und füge es im Chat ein.' : runde.anker ? 'Das war noch etwas kurz. Sperr das Handy noch einmal und hör mindestens 10 Minuten weiter.' : 'Die Testliste läuft nicht mehr. Das Ergebnis kannst du trotzdem kopieren, oder du startest neu.');
  } catch (e) { notiere('Fehler beim Auswerten: ' + e.message); sage('Das hat nicht geklappt: ' + e.message + ' Lade die Seite neu, dann versucht sie es noch einmal.'); }
  finally {
    beschaeftigt = false;
    if (runde) sichern();
    $('kopieren').hidden = false; $('start').hidden = !!runde?.anker && !runde.fertig; $('start').textContent = 'Noch einmal testen';
  }
}
document.addEventListener('visibilitychange', () => {
  if (lies('token') && !document.hidden) zurueck();
});

// ---------- Ergebnis ----------
$('kopieren').onclick = async () => {
  try { await navigator.clipboard.writeText('Spotify-Test\n' + protokoll.join('\n')); $('kopieren').textContent = 'Kopiert'; } catch { $('kopieren').textContent = 'Bitte von Hand markieren'; }
  setTimeout(() => { $('kopieren').textContent = 'Ergebnis kopieren'; }, 2500);
};
let sicher = false;
$('loeschen').onclick = () => {
  if (!sicher) { sicher = true; $('loeschen').textContent = 'Wirklich alles löschen?'; setTimeout(() => { sicher = false; $('loeschen').textContent = 'Abmelden und alles löschen'; }, 4000); return; }
  for (const k of Object.keys(localStorage)) if (k.startsWith('spotifytest-')) localStorage.removeItem(k);
  location.reload();
};

// ---------- Start ----------
$('rueckadresse').textContent = RUECK;
$('clientId').value = lies('id') || '';
$('anmeldenKnopf').onclick = anmelden;
try { await nachAnmeldung(); } catch (e) { $('anmeldenMeldung').textContent = e.message; }
const angemeldet = !!lies('token') && lies('rechte') === RECHTE;
$('anmelden').hidden = angemeldet;
$('neuAnmelden').hidden = !lies('id');
$('tests').hidden = !angemeldet;
zeigeProtokoll();
if (angemeldet) {
  $('kopieren').hidden = !protokoll.length;
  if (lies('testlike')) likeAufraeumen().catch(e => notiere('Test-Like noch nicht entfernt: ' + e.message));
  if (runde?.anker) {
    $('start').hidden = true; zeigeSong(runde.anker.uri);
    sage('Sperr das Handy und hör einfach weiter, mindestens 10 Minuten. Danach öffnest du nur diese Seite wieder.');
    zurueck();
  } else {
    $('song').textContent = 'Spotify offen? Dann los.';
    sage('Starte in Spotify irgendeinen Song, komm hierher zurück und tippe auf „Test starten“. Den Rest sagt dir die Seite.');
  }
}
