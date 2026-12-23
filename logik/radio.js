// Auswahl und Buchführung des Radios (Spezifikation, Nachtrag 15 und 16). Ohne Browser testbar: tests/radio.test.js.
import { berechne, eigenschaften, istRand, norm, tagNr, zeilen } from './gewichte.js';

const RUNDE = 27, MIN_NEU = 10, PAUSE_TAGE = 4, NACHZUG_MAX = 2;
const PLATZ = { Einstreu: [1, 8, 15], Rand: [3, 10, 17, 24], Nachzug: [5, 12, 19, 22] };
const ERSATZ = ['Profil', 'Nachzug', 'Rand', 'Einstreu'];
const RAND_FADEN = 0.30, RAND_UNBEKANNT = 0.20, RAND_TABU = -0.30, ZUFALL = 0.3;
export const GEHOERT_AB = 30000; // ab dieser Stelle im Song (ms) gilt er als gespielt
export const PLAYLIST = 'Radio';

export const kennung = z => z['Spotify-URI'] || z['Spotify-Kennung'] || '';
const schluessel = z => norm(z['Künstler']) + '|' + norm(z.Titel);
/** Gleichmäßiger Zufall 0…1 aus einem Text: gleicher Tag und gleicher Song geben immer denselben Wert. */
function zufall(text) {
  let h = 2166136261;
  for (const c of text) h = Math.imul(h ^ c.codePointAt(0), 16777619);
  h = Math.imul(h ^ h >>> 15, 2246822507); h = Math.imul(h ^ h >>> 13, 3266489909);
  return ((h ^ h >>> 16) >>> 0) / 2 ** 32;
}
/** Bisher angespielte Radio-Songs, älteste zuerst, mit der Angabe, ob der Künstler damals neu war. */
function gespielte(S, N) {
  const notiert = new Map(), schonDa = new Set(), liste = [];
  for (const n of N) { const an = norm(n['Künstler']), t = tagNr(n.Datum); if (an && t !== null && !(notiert.get(an) <= t)) notiert.set(an, t); }
  for (const s of S) {
    const an = norm(s['Künstler']);
    if (s.Playlist === PLAYLIST) liste.push({ an, topf: s.Herkunft, neu: !schonDa.has(an) && !(notiert.get(an) < tagNr(s.Datum)) });
    schonDa.add(an);
  }
  return liste;
}

/**
 * Wählt die nächsten Songs aus dem Vorrat. Ergebnis ist nur eine Vorschau, gebucht wird erst, was wirklich läuft.
 * daten: { songs, notizen, gewichte, vorrat } als Tabellen; ohne: Set mit URIs, die nicht infrage kommen;
 * laufend: Song, der gerade läuft und noch nicht gebucht ist.
 */
export function plane({ daten, heute, anzahl = 25, ohne = new Set(), laufend = null }) {
  const S = zeilen(daten.songs), N = zeilen(daten.notizen), G = berechne({ ...daten, heute }), tag = tagNr(heute);
  const schon = new Set(S.map(schluessel)), pausiert = new Set();
  for (const s of S) { const t = tagNr(s.Datum); if (t !== null && tag - t >= 0 && tag - t <= PAUSE_TAGE) pausiert.add(norm(s['Künstler'])); }
  const verlauf = gespielte(S, N), bekannt = new Set([...S, ...N].map(z => norm(z['Künstler'])));
  const g = t => G.gewicht.get(t.name) || 0;
  const topf = { Profil: [], Nachzug: [], Rand: [], Einstreu: [] };

  for (const v of zeilen(daten.vorrat)) {
    const uri = kennung(v), an = norm(v['Künstler']), key = schluessel(v), tags = eigenschaften(v.Eigenschaften);
    if (!uri.startsWith('spotify:track:') || (v.Status || 'offen').trim().toLowerCase() !== 'offen' || schon.has(key) || ohne.has(uri)) continue;
    let h = istRand(v.Herkunft) ? 'Rand' : topf[v.Herkunft] ? v.Herkunft : 'Profil';
    if (h === 'Nachzug' && !G.nachzug.has(an)) h = 'Profil';
    if (h !== 'Einstreu' && G.gesperrt.has(an)) continue;
    if (h !== 'Einstreu' && h !== 'Nachzug' && pausiert.has(an)) continue;
    const werte = tags.map(g);
    let naehe = 0;
    if (h === 'Rand') {
      if (!werte.some(w => w >= RAND_FADEN) || werte.some(w => w <= RAND_TABU)) continue;
      naehe = Math.abs(werte.filter(w => Math.abs(w) < RAND_UNBEKANNT).length / werte.length - G.reichweite) - zufall(heute + uri) * 0.1;
    }
    schon.add(key); // derselbe Song zweimal im Vorrat zählt einmal
    const score = werte.reduce((x, w) => x + w, 0) / Math.sqrt(Math.max(1, tags.length)) + (G.kuenstler.get(an) || 0) + zufall(heute + uri) * ZUFALL;
    topf[h].push({ an, naehe, neu: !bekannt.has(an), lied: { uri, kuenstler: v['Künstler'], titel: v.Titel, album: v.Album, eigenschaften: v.Eigenschaften, herkunft: h, richtung: v.Richtung, score: Math.round(score * 1000) / 1000 } });
  }
  topf.Profil.sort((x, y) => y.lied.score - x.lied.score);
  topf.Nachzug.sort((x, y) => y.lied.score - x.lied.score);
  topf.Rand.sort((x, y) => x.naehe - y.naehe); // Einstreu bleibt in der Reihenfolge der Tabelle: älteste Zeile zuerst
  const verfuegbar = Object.values(topf).reduce((n, t) => n + t.length, 0);

  const fenster = verlauf.slice(-(RUNDE - 1)), liste = [], belegt = new Set();
  let n = verlauf.length;
  const dazu = k => { fenster.push(k); if (fenster.length >= RUNDE) fenster.shift(); belegt.add(k.an); n++; };
  if (laufend) dazu({ an: norm(laufend.kuenstler), topf: laufend.herkunft, neu: !bekannt.has(norm(laufend.kuenstler)) });
  const nachzugZahl = an => fenster.filter(f => f.an === an && f.topf === 'Nachzug').length;

  function nimm(name) {
    let frei = topf[name].filter(k => name === 'Einstreu' || (name === 'Nachzug' ? nachzugZahl(k.an) < NACHZUG_MAX : !belegt.has(k.an)));
    if (name === 'Profil') {
      const mindest = Math.floor(MIN_NEU * (fenster.length + 1) / RUNDE);
      const neue = frei.filter(k => k.neu);
      if (neue.length && fenster.filter(f => f.neu).length < mindest) frei = neue;
    }
    // Nachzug: erst jeder Künstler einmal, dann ein zweites Mal
    if (name === 'Nachzug') frei.sort((x, y) => nachzugZahl(x.an) - nachzugZahl(y.an));
    const k = frei[0];
    if (k) topf[name].splice(topf[name].indexOf(k), 1);
    return k;
  }
  while (liste.length < anzahl) {
    const p = n % RUNDE, soll = Object.keys(PLATZ).find(t => PLATZ[t].includes(p)) || 'Profil';
    let k;
    for (const t of new Set([soll, ...ERSATZ])) if ((k = nimm(t))) break;
    if (!k) break;
    liste.push(k.lied);
    dazu({ an: k.an, topf: k.lied.herkunft, neu: k.neu && !belegt.has(k.an) });
  }
  return { liste, verfuegbar };
}

// ---------- Buchführung ----------
/** Zeile für den Reiter „Songs“. reaktion: 'Like' | 'entfernt' | 'gehört' | 'übersprungen' (nie „Dislike“ oder „keine“, siehe Spezifikation). */
export const alsZeile = (lied, reaktion, heute, nr) => ({
  Datum: heute, Playlist: PLAYLIST, 'Nr.': nr, 'Künstler': lied.kuenstler, Titel: lied.titel, Album: lied.album, Eigenschaften: lied.eigenschaften,
  Einstreu: lied.herkunft === 'Einstreu' ? 'ja' : 'nein', Reaktion: reaktion, Herkunft: lied.herkunft, Richtung: lied.richtung, Score: lied.score, 'Spotify-Kennung': lied.uri, 'Reaktion geprüft am': heute
});
export const anzahlGespielt = songs => zeilen(songs).filter(s => s.Playlist === PLAYLIST).length;
/** Song samt Eigenschaften aus Vorrat oder Verlauf, auch wenn ihn ein anderes Gerät gestartet hat. */
export function liedZu({ songs, vorrat }, uri) {
  const z = zeileZu(songs, uri) || zeilen(vorrat).find(v => kennung(v) === uri);
  return z && { uri, kuenstler: z['Künstler'], titel: z.Titel, album: z.Album, eigenschaften: z.Eigenschaften, herkunft: istRand(z.Herkunft) ? 'Rand' : z.Herkunft || 'Profil', richtung: z.Richtung, score: Number(String(z.Score || 0).replace(',', '.')) || 0 };
}
export const offeneUris = vorrat => zeilen(vorrat).filter(v => (v.Status || 'offen').trim().toLowerCase() === 'offen').map(kennung);
export const zeileZu = (songs, uri) => zeilen(songs).find(s => s.Playlist === PLAYLIST && kennung(s) === uri);

/** Wirkung der Radio-Befehle auf den Stand. Dieselben Regeln stehen in skript/Code.gs. */
export function anwendenRadio(stand, befehle) {
  const s = { ...stand };
  for (const b of befehle) {
    if (b.art === 'gedanke' && s.notizen) s.notizen = [...s.notizen, s.notizen[0].map(k => b.zeile[k] ?? '')];
    if (b.art !== 'gespielt' || !s.songs) continue;
    const kopf = s.songs[0], uri = b.zeile['Spotify-Kennung'], i = s.songs.findIndex((z, nr) => nr && z[kopf.indexOf('Playlist')] === PLAYLIST && z[kopf.indexOf('Spotify-Kennung')] === uri);
    if (i < 0) s.songs = [...s.songs, kopf.map(k => b.zeile[k] ?? '')];
    else if (ersetzt(s.songs[i][kopf.indexOf('Reaktion')], b)) s.songs = s.songs.map((z, nr) => nr === i ? z.map((w, x) => kopf[x] === 'Reaktion' ? b.zeile.Reaktion : w) : z);
    if (s.vorrat) {
      const vk = s.vorrat[0], u = vk.findIndex(k => /^Spotify/.test(k)), st = vk.indexOf('Status');
      s.vorrat = s.vorrat.map((z, nr) => nr && z[u] === uri ? z.map((w, x) => x === st ? statusZu(b.zeile.Reaktion) : w) : z);
    }
  }
  return s;
}
/** „gehört“ und „übersprungen“ überschreiben ein Like oder Dislike nur, wenn David es zurücknimmt. */
const ersetzt = (bisher, b) => b.zeile.Reaktion !== bisher && (b.zurueck || !['gehört', 'übersprungen'].includes(b.zeile.Reaktion));
export const statusZu = reaktion => reaktion === 'übersprungen' ? 'übersprungen' : 'gespielt';

/**
 * Songs der eigenen Liste, die seit der letzten Abfrage durchgelaufen sein können (z. B. bei gesperrtem Handy).
 * jetzt = URI, die nun läuft; läuft etwas Fremdes oder nichts, kommen alle ab dem letzten bekannten Song infrage.
 */
export function vielleichtGespielt(liste, vorher, jetzt) {
  const von = liste.findIndex(l => l.uri === vorher), bis = liste.findIndex(l => l.uri === jetzt);
  if (von < 0 || bis === von) return [];
  return liste.slice(von, bis > von ? bis : undefined);
}

/** Verlauf für die Anzeige: neueste zuerst, nach allen Suchwörtern gefiltert. */
export function verlauf(songs, suche = '') {
  const worte = norm(suche).split(' ').filter(Boolean);
  return zeilen(songs).map(s => ({
    uri: kennung(s), kuenstler: s['Künstler'], titel: s.Titel, album: s.Album, datum: s.Datum, reaktion: s.Reaktion, radio: s.Playlist === PLAYLIST,
  })).filter(s => worte.every(w => norm(s.kuenstler).includes(w) || norm(s.titel).includes(w) || norm(s.album).includes(w))).reverse();
}
/** Kennung und Beginn eines Auffüll-Laufs, der noch läuft (höchstens 25 Minuten alt), sonst null */
export function laufendesAuffuellen(vorratLauf, jetzt) {
  const l = zeilen(vorratLauf).at(-1);
  if (!l || !/^läuft/i.test(l.Status || '')) return null;
  const alter = jetzt - Date.parse(String(l.Start).replace(' ', 'T'));
  return alter >= 0 && alter < 25 * 60000 ? l : null;
}
