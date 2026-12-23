// Gewichte des Radios: übernimmt die Rechnung aus bus.py v2 („Active Listening“, 18.12.2026) unverändert.
// Regeln und Testfälle T1–T8 stehen in der Spezifikation, Nachtrag 15.
export const WERTE = { // je Eigenschaft / je Künstler
  like: [0.30, 0.50], notiz: [0.60, 0.80], keine: [-0.05, -0.10], entfernt: [-0.15, -0.25]
};
const HALBWERT = 12, BODEN = 0.25, HALBWERT_START = 30, KEINE_TAGE = 14;
const NACHZUG_TAGE = 14, NEU_TAGE = 30, SPERR_TAGE = 30, RAND_TAGE = 30;

/** Tabelle (erste Zeile = Spaltenköpfe) → Objekte */
export function zeilen(werte) {
  if (!werte?.length) return [];
  const kopf = werte[0].map(k => String(k).trim());
  return werte.slice(1).filter(z => z.some(f => String(f).trim())).map(z => Object.fromEntries(kopf.map((k, i) => [k, String(z[i] ?? '')])));
}
const ERSATZ = { 'ı': 'i', 'ü': 'u', 'ö': 'o', 'ä': 'a', 'é': 'e', 'è': 'e', 'ā': 'a', 'ō': 'o' };
/** Vergleichsform für Künstler und Titel */
export const norm = s => String(s ?? '').toLowerCase().replace(/[ıüöäéèāō]/g, c => ERSATZ[c])
  .replace(/\s*[([].*?[)\]]/g, '').replace(/\s+-\s+(live|remaster).*$/, '').replace(/[^a-z0-9]+/g, ' ').trim();
/** „a; b (−)“ → [{ name, vz }], vz = 1, −1 oder 0 (ohne Zeichen) */
export function eigenschaften(s) {
  return String(s ?? '').split(/[;\n]/).map(t => t.trim()).filter(Boolean).map(t => {
    const m = /\((\+|−|-)\)$/.exec(t);
    return m ? { name: t.slice(0, m.index).trim(), vz: m[1] === '+' ? 1 : -1 } : { name: t, vz: 0 };
  });
}
const zahl = x => { const n = Number(String(x || 0).replace(',', '.')); return Number.isFinite(n) ? n : 0; };
/** 'JJJJ-MM-TT…', 'T.M.JJJJ' oder Tabellen-Tageszahl → Tage seit 1.1.1970, sonst null */
export function tagNr(x) {
  const s = String(x ?? '').trim();
  if (/^\d{5}$/.test(s)) return +s - 25569;
  let m = /^(\d{1,2})\.(\d{1,2})\.(\d{4})/.exec(s);
  if (m) return Date.UTC(+m[3], m[2] - 1, +m[1]) / 864e5;
  m = /^(\d{4})-(\d\d)-(\d\d)/.exec(s);
  return m ? Date.UTC(+m[1], m[2] - 1, +m[3]) / 864e5 : null;
}
const START = tagNr('2026-12-12');
const halb = (tage, hwz = HALBWERT) => 0.5 ** (Math.max(0, tage) / hwz);
const runde = x => Math.round(x * 1000) / 1000;
export const istRand = h => ['rand', 'neuland'].includes(String(h ?? '').trim().toLowerCase());

/** Datierte Ereignisse: pos verblasst mit Boden, neg verblasst, keine verblasst und endet, dauer bleibt. */
function konto() {
  const ev = [];
  return {
    dazu(art, tag, w) { ev.push([art, tag, w]); },
    wert(heute) {
      const pos = new Map();
      let n = 0;
      for (const [art, tag, w] of ev) {
        const alter = heute - tag;
        if (alter < 0) continue;
        if (art === 'pos') pos.set(tag, (pos.get(tag) || 0) + w);
        else if (art === 'neg' || (art === 'keine' && alter <= KEINE_TAGE)) n += w * halb(alter);
        else if (art === 'dauer') n += w;
      }
      // Laufende Summe über die Tage: jeder Like-Tag kann der Höchststand gewesen sein.
      let summe = 0, hoch = 0, davor = null;
      for (const tag of [...pos.keys()].sort((a, b) => a - b)) {
        summe = (davor === null ? 0 : summe * halb(tag - davor)) + pos.get(tag);
        hoch = Math.max(hoch, summe); davor = tag;
      }
      if (davor !== null) summe *= halb(heute - davor);
      return Math.max(summe, BODEN * hoch) + n;
    }
  };
}

/** songs, notizen, gewichte: Tabellen aus dem Hörkatalog; heute: 'JJJJ-MM-TT' */
export function berechne({ songs, notizen, gewichte, heute: datum }) {
  const heute = tagNr(datum), S = zeilen(songs), N = zeilen(notizen);
  const start = new Map(), konten = new Map(), kuenstler = new Map();
  for (const g of zeilen(gewichte)) if (g.Eigenschaft.trim()) start.set(g.Eigenschaft.trim(), zahl(g.Startwert));
  const hole = (m, k) => { if (!m.has(k)) m.set(k, konto()); return m.get(k); };
  const k = t => hole(konten, t), a = name => hole(kuenstler, norm(name));
  const erst = new Map(), entferntAm = new Map(), sperre = new Map(), gemocht = new Map(), songTags = new Map();
  const gesehen = (name, tag) => { const n = norm(name); if (n && !(erst.get(n) <= tag)) erst.set(n, tag); };
  const anhaengen = (m, key, w) => { if (!m.has(key)) m.set(key, []); m.get(key).push(w); };
  const sperren = (an, tag) => sperre.set(an, Math.max(sperre.get(an) ?? tag, tag));

  let mag = 0, weg = 0, rand = 0;
  for (const s of S) {
    const tag = tagNr(s.Datum) ?? heute, an = norm(s['Künstler']), tags = eigenschaften(s.Eigenschaften), r = (s.Reaktion || '').toLowerCase(), amRand = istRand(s.Herkunft);
    songTags.set(an + '|' + norm(s.Titel), tags);
    if (tag < heute) gesehen(s['Künstler'], tag);
    const art = r.includes('like') ? 'like' : r.includes('entfernt') ? 'entfernt' : r.includes('keine') && !amRand ? 'keine' : '';
    if (art) {
      const kontoArt = { like: 'pos', entfernt: 'neg', keine: 'keine' }[art];
      for (const t of tags) k(t.name).dazu(kontoArt, tag, WERTE[art][0]);
      a(s['Künstler']).dazu(kontoArt, tag, WERTE[art][1]);
      if (art === 'like') anhaengen(gemocht, an, tag);
      if (art === 'entfernt') anhaengen(entferntAm, an, tag);
    }
    if (amRand && heute - tag >= 0 && heute - tag <= RAND_TAGE) {
      rand++;
      if (r.includes('like') || r.includes('notiz')) mag++; else if (r.includes('entfernt')) weg++;
    }
  }
  for (const n of N) {
    const tag = tagNr(n.Datum) ?? heute, richtung = (n.Richtung || '').toLowerCase();
    const vz = richtung.startsWith('pos') ? 1 : richtung.startsWith('neg') ? -1 : 0, w = WERTE.notiz[0];
    for (const t of eigenschaften(n.Eigenschaften)) {
      if (t.vz === 1 || (!t.vz && vz > 0)) k(t.name).dazu('pos', tag, w);
      else if (t.vz === -1) k(t.name).dazu('dauer', tag, -w); // ausdrückliche Abneigung
      else if (vz < 0) k(t.name).dazu('neg', tag, -w);
    }
    const an = norm(n['Künstler']);
    if (vz) for (const t of songTags.get(an + '|' + norm(n.Song)) || []) k(t.name).dazu(vz > 0 ? 'pos' : 'neg', tag, vz * w);
    if (!n['Künstler']) continue;
    gesehen(n['Künstler'], tag);
    if (vz > 0) { a(n['Künstler']).dazu('pos', tag, WERTE.notiz[1]); anhaengen(gemocht, an, tag); }
    else if (vz < 0 && !(n.Song || '').trim()) sperren(an, tag);
    else if (vz < 0) a(n['Künstler']).dazu('neg', tag, -WERTE.notiz[1]);
  }
  for (const [an, tage] of entferntAm) {
    tage.sort((x, y) => x - y);
    for (let i = 1; i < tage.length; i++) if (tage[i] - tage[i - 1] <= SPERR_TAGE) sperren(an, tage[i]);
  }
  for (const [an, tag] of [...sperre]) if ((gemocht.get(an) || []).some(x => x > tag)) sperre.delete(an); // später wieder gemocht

  // Nachzug: beim Like noch neue Künstler, 14 Tage lang
  const nachzug = new Set();
  for (const [an, tage] of gemocht) {
    const frisch = tage.filter(x => heute - x >= 0 && heute - x <= NACHZUG_TAGE);
    if (!sperre.has(an) && frisch.length && Math.max(...frisch) - (erst.get(an) ?? Math.max(...frisch)) <= NEU_TAGE) nachzug.add(an);
  }
  const verblasst = halb(heute - START, HALBWERT_START), gewicht = new Map();
  for (const t of new Set([...start.keys(), ...konten.keys()])) gewicht.set(t, runde((start.get(t) || 0) * verblasst + (konten.get(t)?.wert(heute) || 0)));
  return {
    gewicht, kuenstler: new Map([...kuenstler].map(([an, x]) => [an, runde(x.wert(heute))])),
    gesperrt: new Set(sperre.keys()), nachzug, bekannt: new Set(erst.keys()),
    reichweite: Math.round(Math.min(0.9, Math.max(0.35, 0.6 + 0.3 * (mag - weg) / Math.max(rand, 6))) * 100) / 100
  };
}
