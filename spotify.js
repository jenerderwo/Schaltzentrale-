// Einzige Stelle, an der die App mit Spotify spricht. Zugang bleibt nur auf diesem Gerät (Authorization Code mit PKCE, ohne Geheimnis).
import { lies, schreib } from './dienst.js';

const ZUGANG = 'zentrale-spotify', ANMELDUNG = 'zentrale-spotify-anmeldung';
const RECHTE = 'user-read-playback-state user-modify-playback-state user-read-recently-played user-library-read user-library-modify';
const RUECK = location.origin + location.pathname.replace(/index\.html$/, '');
const warte = ms => new Promise(r => setTimeout(r, ms));
const fehler = (art, text, mehr) => Object.assign(new Error(text || art), { art, ...mehr });

// Die Anmeldung von der Testseite gilt weiter, dann muss David sich nicht neu anmelden.
(() => {
  const id = lies('spotifytest-id'), token = lies('spotifytest-token');
  if (!lies(ZUGANG) && id) schreib(ZUGANG, { id, token: lies('spotifytest-rechte') === RECHTE ? token : null });
  for (const k of Object.keys(localStorage)) if (k.startsWith('spotifytest-')) localStorage.removeItem(k);
})();

export const rueckadresse = RUECK;
export const clientId = () => lies(ZUGANG)?.id || '';
export const angemeldet = () => !!lies(ZUGANG)?.token;
export const istClientId = id => /^[0-9a-f]{32}$/i.test(id);
export const istRueckkehr = () => { const p = new URLSearchParams(location.search); return p.has('state') && (p.has('code') || p.has('error')); };

// ---------- Anmeldung ----------
const b64 = bytes => btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
export async function anmelden(id) {
  const pruefer = b64(crypto.getRandomValues(new Uint8Array(48))), state = b64(crypto.getRandomValues(new Uint8Array(12)));
  schreib(ZUGANG, { ...lies(ZUGANG), id }); schreib(ANMELDUNG, { pruefer, state });
  const hash = b64(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(pruefer))));
  location.href = 'https://accounts.spotify.com/authorize?' + new URLSearchParams({ client_id: id, response_type: 'code', redirect_uri: RUECK, state, scope: RECHTE, code_challenge_method: 'S256', code_challenge: hash });
}
export async function nachAnmeldung() {
  const p = new URLSearchParams(location.search), a = lies(ANMELDUNG);
  history.replaceState(null, '', RUECK);
  localStorage.removeItem(ANMELDUNG);
  if (p.has('error') || !a || p.get('state') !== a.state) throw fehler('anmelden', 'Die Anmeldung bei Spotify wurde abgebrochen.');
  await holeToken({ grant_type: 'authorization_code', code: p.get('code'), redirect_uri: RUECK, code_verifier: a.pruefer });
}
async function holeToken(felder) {
  const z = lies(ZUGANG);
  const r = await nochmal(() => fetch('https://accounts.spotify.com/api/token', { method: 'POST', body: new URLSearchParams({ client_id: z.id, ...felder }) }), 1);
  const j = await r.json().catch(() => ({}));
  if (r.ok) return schreib(ZUGANG, { ...z, token: { zugang: j.access_token, bis: Date.now() + (j.expires_in - 60) * 1000, erneuern: j.refresh_token || z.token?.erneuern } });
  if (r.status >= 500) throw fehler('spotify');
  schreib(ZUGANG, { ...z, token: null }); // abgelaufen (nach 6 Monaten) oder widerrufen
  throw fehler('anmelden', 'Bitte einmal neu bei Spotify anmelden.');
}
let erneuert = null; // zwei Abfragen gleichzeitig dürfen den Zugang nur einmal erneuern
const erneuern = () => erneuert ||= holeToken({ grant_type: 'refresh_token', refresh_token: lies(ZUGANG).token.erneuern }).finally(() => { erneuert = null; });

// ---------- Abfragen ----------
/** Kurze Netzlücken überbrücken. */
async function nochmal(tun, versuche = 2) {
  for (let i = 0; ; i++) try { return await tun(); } catch { if (i >= versuche) throw fehler('netz'); await warte(1200); }
}
async function api(methode, pfad, koerper) {
  if (!angemeldet()) throw fehler('anmelden');
  if (lies(ZUGANG).token.bis < Date.now()) await erneuern();
  const los = () => nochmal(() => fetch('https://api.spotify.com/v1' + pfad, { method: methode, headers: { Authorization: 'Bearer ' + lies(ZUGANG).token.zugang, ...(koerper && { 'Content-Type': 'application/json' }) }, body: koerper && JSON.stringify(koerper), signal: AbortSignal.timeout(15000) }));
  let r = await los();
  if (r.status === 401) { await erneuern(); r = await los(); }
  const j = await r.json().catch(() => null); // manche Antworten sind leer oder kein JSON
  if (r.ok) return j;
  if (r.status === 404 && pfad.startsWith('/me/player')) throw fehler('geraet');
  if (r.status === 429) throw fehler('bremse', '', { warten: (+r.headers.get('Retry-After') || 30) * 1000 });
  throw fehler('spotify', `${methode} ${pfad.split('?')[0]}: ${r.status} ${j?.error?.reason || j?.error?.message || ''}`);
}
/** Spotify ersetzt Songs manchmal durch eine gleichwertige Fassung; die ursprüngliche Kennung steht dann daneben. */
const uriVon = t => t.linked_from?.uri || t.uri;

/** Was läuft gerade? null, wenn nichts. */
export async function spieler() {
  const s = await api('GET', '/me/player');
  if (!s?.item) return null;
  const i = s.item, bilder = i.album?.images || i.images || [];
  return {
    uri: uriVon(i), titel: i.name, kuenstler: (i.artists || []).map(a => a.name).join(', '), album: i.album?.name || i.show?.name || '',
    bild: (bilder.find(b => b.width && b.width <= 320) || bilder.at(-1))?.url || '', stand: s.progress_ms || 0, dauer: i.duration_ms, spielt: s.is_playing, t: Date.now(),
    geraet: s.device?.name || '', durcheinander: !!s.shuffle_state || (s.repeat_state || 'off') !== 'off'
  };
}
/** Startet eine eigene Liste. Die Warteschlange bleibt unbenutzt, weil sie sich nicht leeren lässt. */
export async function spiele(uris, stelle = 0) {
  const { devices = [] } = await api('GET', '/me/player/devices') || {};
  const d = devices.find(x => x.is_active) || devices.find(x => x.type === 'Smartphone') || devices[0];
  if (!d) throw fehler('geraet');
  await api('PUT', '/me/player/play?device_id=' + encodeURIComponent(d.id), { uris, offset: { position: 0 }, position_ms: Math.round(stelle) });
}
export const pause = () => api('PUT', '/me/player/pause');
export const weiterspielen = () => api('PUT', '/me/player/play');
export const naechster = () => api('POST', '/me/player/next');
export async function reihenfolgeFest() {
  await api('PUT', '/me/player/shuffle?state=false');
  await api('PUT', '/me/player/repeat?state=off');
}
/** Zuletzt gehörte Songs: Map URI → Zeitpunkt (ms) */
export async function zuletzt() {
  const { items = [] } = await api('GET', '/me/player/recently-played?limit=50') || {};
  return new Map(items.reverse().map(x => [uriVon(x.track), Date.parse(x.played_at)]));
}
/** Welche der Songs stehen in den Lieblingssongs? */
export async function lieblinge(uris) {
  const drin = [];
  for (let i = 0; i < uris.length; i += 40) {
    const teil = uris.slice(i, i + 40), r = await api('GET', '/me/library/contains?uris=' + encodeURIComponent(teil.join(',')));
    drin.push(...teil.filter((_, n) => r[n]));
  }
  return drin;
}
export const merken = uri => api('PUT', '/me/library?uris=' + encodeURIComponent(uri));
export const vergessen = uri => api('DELETE', '/me/library?uris=' + encodeURIComponent(uri));
