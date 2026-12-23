// Auswertung der Check-ins. Nur Zahlen, keine Deutung. Tests: logik.test.js
// Zeile vom Skript: [Datum 'JJJJ-MM-TT', 'morgens'|'abends', 'Schlaf 7 · Stimmung 6 · Energie 5']; die Texte bleiben in der Tabelle.
import { tagPlus } from '../../logik/aufgaben.js';

export const FELDER = {
  schlaf: { name: 'Schlaf', art: 'morgens' }, energie: { name: 'Energie', art: 'morgens' },
  stimmung: { name: 'Stimmung', art: 'beide' }, belastung: { name: 'Belastung', art: 'abends', hochIstSchwer: true }
};
export const FRAGEN = { morgens: ['schlaf', 'stimmung', 'energie'], abends: ['stimmung', 'belastung'] };
const schnitt = l => l.length ? l.reduce((a, b) => a + b, 0) / l.length : null;

/** „Schlaf 7,5 · Stimmung 6“ → { schlaf: 7.5, stimmung: 6 }; Unsinniges fällt weg */
export function leseWerte(text) {
  const r = {};
  for (const [, wort, zahl] of String(text || '').matchAll(/(Schlaf|Stimmung|Energie|Belastung)\s*:?\s*(\d{1,2}(?:[.,]\d)?)/gi)) {
    const n = +zahl.replace(',', '.');
    if (n >= 1 && n <= 10) r[wort.toLowerCase()] = n;
  }
  return r;
}
/** Zusammengefasst je Tag. Stimmung ist das Mittel aus morgens und abends, beide bleiben einzeln erhalten. */
export function jeTag(zeilen) {
  const tage = {};
  for (const [datum, art, werte] of zeilen || []) {
    if (!/^\d{4}-\d\d-\d\d$/.test(datum) || !FRAGEN[art]) continue;
    Object.assign((tage[datum] ||= { datum })[art] ||= {}, leseWerte(werte));
  }
  return Object.values(tage).sort((a, b) => a.datum.localeCompare(b.datum)).map(t => ({ ...t, schlaf: t.morgens?.schlaf ?? null, energie: t.morgens?.energie ?? null, belastung: t.abends?.belastung ?? null, stimmung: schnitt([t.morgens?.stimmung, t.abends?.stimmung].filter(x => x !== undefined)) }));
}
/** Verlauf mit Lücken: jeder Kalendertag kommt vor, ohne Check-in steht null. */
export function verlauf(tage, feld, anzahl, jetzt) {
  const nach = new Map(tage.map(t => [t.datum, t[feld]]));
  return Array.from({ length: anzahl }, (_, i) => { const datum = tagPlus(i - anzahl + 1, jetzt); return { datum, wert: nach.get(datum) ?? null }; });
}
/** Mittel des Zeitraums und Abstand zum gleich langen davor. Unter 5 Werten je Seite kein Vergleich. */
export function vergleich(tage, feld, anzahl, jetzt) {
  const werte = verlauf(tage, feld, 2 * anzahl, jetzt).map(t => t.wert), da = l => l.filter(x => x !== null);
  const neu = da(werte.slice(anzahl)), alt = da(werte.slice(0, anzahl));
  return { mittel: schnitt(neu), n: neu.length, abstand: neu.length >= 5 && alt.length >= 5 ? schnitt(neu) - schnitt(alt) : null };
}
/** Mittel je Wochentag (Mo bis So); unter 3 Werten null */
export function wochentage(tage, feld) {
  const l = Array.from({ length: 7 }, () => []);
  for (const t of tage) if (t[feld] !== null) { const [j, m, d] = t.datum.split('-').map(Number); l[(new Date(j, m - 1, d).getDay() + 6) % 7].push(t[feld]); }
  return l.map(x => ({ mittel: x.length >= 3 ? schnitt(x) : null, n: x.length }));
}
const PAARE = [['schlaf', 'energie', 0], ['schlaf', 'stimmung', 0], ['schlaf', 'belastung', 0], ['belastung', 'schlaf', 1], ['belastung', 'stimmung', 1]];
/**
 * Beobachtungen: Tage oberhalb gegen Tage unterhalb des Medians. folge 1 = am nächsten Tag.
 * Genannt wird nur, was mindestens 8 Tage je Seite und einen ganzen Punkt Unterschied hat und klar über dem Zufall liegt.
 */
export function beobachtungen(tage) {
  const nach = new Map(tage.map(t => [t.datum, t])), r = [];
  for (const [a, b, folge] of PAARE) {
    const paare = [];
    for (const t of tage) {
      const [j, m, d] = t.datum.split('-').map(Number), z = folge ? nach.get(tagPlus(folge, new Date(j, m - 1, d))) : t;
      if (t[a] !== null && z && z[b] !== null) paare.push([t[a], z[b]]);
    }
    if (paare.length < 16) continue;
    const mitte = paare.map(p => p[0]).sort((x, y) => x - y)[Math.floor(paare.length / 2)];
    const hoch = paare.filter(p => p[0] >= mitte).map(p => p[1]), tief = paare.filter(p => p[0] < mitte).map(p => p[1]);
    if (hoch.length < 8 || tief.length < 8) continue;
    const mh = schnitt(hoch), mt = schnitt(tief), streu = (l, m) => l.reduce((s, x) => s + (x - m) ** 2, 0) / (l.length - 1);
    const fehler = Math.sqrt(streu(hoch, mh) / hoch.length + streu(tief, mt) / tief.length);
    if (Math.abs(mh - mt) >= 1 && Math.abs(mh - mt) > 2.6 * fehler) r.push({ a, b, folge, ab: mitte, hoch: mh, tief: mt, nHoch: hoch.length, nTief: tief.length });
  }
  return r;
}
/** Genau die Schreibweise des Check-in-Ablaufs, damit beide dieselbe Tabelle benutzen können. */
export function schreibeWerte(art, werte) {
  return FRAGEN[art].filter(f => werte[f]).map(f => `${FELDER[f].name} ${String(werte[f]).replace('.', ',')}`).join(' · ');
}
export const artJetzt = (jetzt) => jetzt.getHours() < 14 ? 'morgens' : 'abends'; // Grenze wie im Check-in-Ablauf
/** Auf „Heute“ wird nur erinnert, wenn es passt: bis mittags und ab 20 Uhr. */
export const erinnern = jetzt => jetzt.getHours() < 12 || jetzt.getHours() >= 20;
/** Zeilen aus der Tabelle und vom Gerät. Was auf dem Gerät noch wartet, ist neuer und gilt. */
export function zusammen(tabelle, geraet) {
  const r = new Map();
  for (const z of [...tabelle || [], ...geraet || []]) r.set(z[0] + z[1], z);
  return [...r.values()];
}
