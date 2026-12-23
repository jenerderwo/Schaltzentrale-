// Vorübergehende Testseite für das geplante Radio-Modul (Spezifikation, Nachtrag 13 und 14). Unabhängig von der App.
const ALLE = 5000; // Abstand der Abfragen in ms
const RECHTE = 'user-read-playback-state user-modify-playback-state user-library-read user-library-modify playlist-modify-public playlist-modify-private playlist-read-private';
const RUECK = location.origin + location.pathname;
const $ = id => document.getElementById(id);
const lies = k => { try { return JSON.parse(localStorage.getItem('spotifytest-' + k)); } catch { return null; } };
const merke = (k, v) => localStorage.setItem('spotifytest-' + k, JSON.stringify(v));
const warte = ms => new Promise(r => setTimeout(r, ms));
const sek = ms => Math.round(ms / 1000) + ' s';

// ---------- Protokoll ----------
const protokoll = lies('protokoll') || [];
function notiere(text) {
  protokoll.push(new Date().toLocaleString('de-DE', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' }) + ' · ' + text);
  merke('protokoll', protokoll);
  zeigeProtokoll();
}
function zeigeProtokoll() {
  $('protokoll').replaceChildren(...protokoll.slice(-60).reverse().map(t => Object.assign(document.createElement('li'), { textContent: t })));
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
  await holeToken({ grant_type: 'authorization_code', code: p.get('code'), redirect_uri: RUECK, code_verifier: a.pruefer });
}

// ---------- Spotify ----------
async function api(methode, pfad, koerper) {
  if (lies('token').bis < Date.now()) await holeToken({ grant_type: 'refresh_token', refresh_token: lies('token').erneuern });
  const r = await fetch('https://api.spotify.com/v1' + pfad, { method: methode, headers: { Authorization: 'Bearer ' + lies('token').zugang, ...(koerper && { 'Content-Type': 'application/json' }) }, body: koerper && JSON.stringify(koerper) });
  const text = await r.text();
  let j = null;
  try { j = text ? JSON.parse(text) : null; } catch { /* manche Antworten sind kein JSON */ }
  if (!r.ok) throw Object.assign(new Error(`${methode} ${pfad.split('?')[0]}: ${r.status} ${j?.error?.reason || j?.error?.message || ''}`), { status: r.status, warten: +r.headers.get('Retry-After') || 0 });
  return j;
}
const name = t => t ? `${t.name} (${(t.artists || []).map(a => a.name).join(', ')})` : 'nichts';

// ---------- Test 1: laufender Song ----------
let jetzt = null, fehlerBis = 0, gemeldet = '', testLaeuft = false, abfrage = false;
async function frage() {
  if (abfrage || testLaeuft || Date.now() < fehlerBis) return;
  abfrage = true;
  const beginn = Date.now();
  try {
    const s = await api('GET', '/me/player'), t = Date.now();
    const neu = s?.item && { uri: s.item.uri, titel: name(s.item), stand: s.progress_ms, dauer: s.item.duration_ms, spielt: s.is_playing, t };
    if (neu) {
      // Erwartetes Ende: Bleibt Spotify am Songende hängen, zählt weiter der früher errechnete Zeitpunkt.
      neu.ende = t + neu.dauer - neu.stand;
      if (jetzt?.uri === neu.uri && jetzt.spielt && neu.spielt && neu.stand >= neu.dauer - 1000) neu.ende = Math.min(neu.ende, jetzt.ende);
    }
    if (neu && jetzt && neu.uri !== jetzt.uri) wechsel(jetzt, neu);
    if (neu && neu.spielt && neu.stand >= neu.dauer - 500 && jetzt?.uri === neu.uri && gemeldet !== neu.uri) {
      gemeldet = neu.uri;
      notiere(`Hängt: Spotify meldet „${neu.titel}“ noch, obwohl der Song zu Ende sein müsste.`);
    }
    jetzt = neu || null;
    $('song').textContent = neu ? neu.titel : 'Spotify meldet: Es läuft nichts.';
    $('lauf').textContent = neu ? `${neu.spielt ? 'läuft' : 'pausiert'}, ${sek(neu.stand)} von ${sek(neu.dauer)}, Antwort nach ${t - beginn} ms` : '';
  } catch (e) {
    fehlerBis = Date.now() + (e.warten || 15) * 1000;
    $('lauf').textContent = e.message;
    if (e.status) notiere('Fehler: ' + e.message);
  } finally { abfrage = false; }
}
/** Vergleicht den gemeldeten Wechsel mit dem Zeitpunkt, an dem der alte Song zu Ende sein musste. */
function wechsel(alt, neu) {
  gemeldet = '';
  const { ende } = alt;
  if (neu.t - alt.t > 30000) return notiere(`Nach ${sek(neu.t - alt.t)} ohne Abfrage: „${neu.titel}“ bei ${sek(neu.stand)}.`);
  if (!alt.spielt || neu.t < ende - 8000) return notiere(`Übersprungen zu „${neu.titel}“, laut Spotify vor ${sek(neu.stand)} begonnen.`);
  notiere(`Wechsel zu „${neu.titel}“ ${sek(Math.max(0, neu.t - ende))} nach dem erwarteten Ende gemeldet.`);
}
$('stimmt').onclick = () => notiere(`STIMMT: „${jetzt?.titel || 'nichts'}“ bei ${jetzt ? sek(jetzt.stand + (jetzt.spielt ? Date.now() - jetzt.t : 0)) : '–'}`);
$('falsch').onclick = () => notiere(`FALSCH: angezeigt wurde „${jetzt?.titel || 'nichts'}“ bei ${jetzt ? sek(jetzt.stand) : '–'}`);

// Läuft die Seite weiter, wenn das Handy gesperrt ist?
let versteckt = 0, takte = 0;
setInterval(() => { if (document.hidden) takte++; if (lies('token')) frage(); }, ALLE);
document.addEventListener('visibilitychange', () => {
  if (document.hidden) { versteckt = Date.now(); takte = 0; wachbleiben = null; return; }
  if (!versteckt || !lies('token')) return;
  const weg = Date.now() - versteckt;
  if (weg > 30000) notiere(`Seite war ${sek(weg)} im Hintergrund und hat dabei ${takte} von ${Math.floor(weg / ALLE)} Abfragen geschafft.`);
  fehlerBis = 0; frage();
});
let wachbleiben = null;
$('wach').onclick = async () => {
  try { wachbleiben = await navigator.wakeLock.request('screen'); notiere('Bildschirm bleibt an, solange diese Seite offen ist.'); } catch { notiere('Bildschirm anlassen geht hier nicht.'); }
};

// ---------- Test 2: Pause und weiter ----------
async function handgriff(knopf, tun) {
  knopf.disabled = true;
  try { await tun(); } catch (e) { notiere('Fehler: ' + e.message); } finally { knopf.disabled = false; }
}
const zeigeStelle = () => { $('weiter').disabled = !lies('stelle'); };
$('pause').onclick = () => handgriff($('pause'), async () => {
  const s = await api('GET', '/me/player');
  if (!s?.item) return notiere('Pause: Spotify meldet, dass nichts läuft.');
  const t = Date.now();
  await api('PUT', '/me/player/pause');
  merke('stelle', { uri: s.item.uri, titel: name(s.item), stand: s.progress_ms, kontext: s.context?.uri || '', geraet: s.device?.id || '', um: Date.now() });
  notiere(`Pause bei „${name(s.item)}“, ${sek(s.progress_ms)}. Antwort nach ${Date.now() - t} ms.`);
  zeigeStelle();
});
$('weiter').onclick = () => handgriff($('weiter'), async () => {
  const m = lies('stelle'), auftrag = m.kontext ? { context_uri: m.kontext, offset: { uri: m.uri }, position_ms: m.stand } : { uris: [m.uri], position_ms: m.stand };
  const geraet = m.geraet ? '?device_id=' + encodeURIComponent(m.geraet) : '';
  notiere(`Weiter nach ${sek(Date.now() - m.um)} Pause.`);
  try { await api('PUT', '/me/player/play' + geraet, auftrag); } catch (e) {
    notiere('Erster Versuch: ' + e.message);
    const { devices } = await api('GET', '/me/player/devices');
    notiere('Spotify kennt gerade diese Geräte: ' + (devices.map(d => d.type + (d.is_active ? ' (aktiv)' : '')).join(', ') || 'keine'));
    if (!devices.length) return;
    await api('PUT', '/me/player/play?device_id=' + encodeURIComponent(devices[0].id), auftrag);
  }
  await warte(3000);
  const s = await api('GET', '/me/player');
  notiere(`Danach läuft „${name(s?.item)}“ bei ${sek(s?.progress_ms || 0)}, gemerkt war „${m.titel}“ bei ${sek(m.stand)}. ${s?.is_playing && s.item?.uri === m.uri ? 'Klappt.' : 'Klappt nicht.'}`);
});

// ---------- Test 3: Nachschub ----------
async function naechste() { return ((await api('GET', '/me/player/queue'))?.queue || []).map(t => t.uri); }
async function nachschub() {
  const lieder = (await api('GET', '/me/tracks?limit=50')).items.map(i => i.track.uri).sort(() => Math.random() - 0.5);
  if (lieder.length < 9) return notiere('Nachschub: Dafür braucht es mindestens 9 Lieblingssongs.');
  const [a, b, c, d, e, f, g, h, i] = lieder;
  const platz = async uri => (await naechste()).indexOf(uri) + 1;
  await api('PUT', '/me/player/play', { uris: [a, b, c] });
  await warte(4000);
  notiere(`Nachschub A, eigene Liste starten: nächster Song ${await platz(b) === 1 ? 'stimmt' : 'stimmt nicht'}.`);
  await api('POST', '/me/player/queue?uri=' + encodeURIComponent(d));
  await warte(4000);
  notiere(`Nachschub B, Song in die Warteschlange: steht auf Platz ${await platz(d) || 'keinem'}.`);
  await api('PUT', '/me/player/play', { uris: [e, f] });
  await warte(4000);
  notiere(`Nachschub C, Liste durch neue ersetzen: neue Liste ${await platz(f) ? 'ist da' : 'fehlt'}, alter Song aus der Warteschlange ${await platz(d) ? 'ist noch drin' : 'ist weg'}.`);
  const pl = await api('POST', '/me/playlists', { name: 'Radio-Test', public: false });
  try {
    await api('POST', `/playlists/${pl.id}/items`, { uris: [a, b] });
    await api('PUT', '/me/player/play', { context_uri: pl.uri });
    await warte(4000);
    await api('POST', `/playlists/${pl.id}/items`, { uris: [g] });
    await beobachte('D, Song an laufende Playlist anhängen', g);
    await api('PUT', `/playlists/${pl.id}/items`, { uris: [a, h, i] });
    await beobachte('E, Rest der laufenden Playlist austauschen', h);
  } finally {
    await api('PUT', '/me/player/pause').catch(() => {});
    await api('DELETE', '/me/library?uris=' + encodeURIComponent(pl.uri)).then(() => notiere('Playlist „Radio-Test“ entfernt.'), x => notiere('„Radio-Test“ bitte von Hand löschen. ' + x.message));
  }
  async function beobachte(was, uri) {
    const start = Date.now();
    while (Date.now() - start < 60000) {
      if (await platz(uri)) return notiere(`Nachschub ${was}: nach ${sek(Date.now() - start)} angekommen.`);
      await warte(5000);
    }
    notiere(`Nachschub ${was}: nach 60 s nicht angekommen.`);
  }
}
$('nachschub').onclick = () => handgriff($('nachschub'), async () => {
  testLaeuft = true;
  $('nachschub').textContent = 'Test läuft …';
  notiere('Nachschub-Test beginnt.');
  try { await nachschub(); notiere('Nachschub-Test fertig.'); } finally { testLaeuft = false; jetzt = null; $('nachschub').textContent = 'Nachschub testen'; }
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
$('anmelden').hidden = !!lies('token');
$('tests').hidden = !lies('token');
zeigeProtokoll(); zeigeStelle();
if (lies('token')) frage();
