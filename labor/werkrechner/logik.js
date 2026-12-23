// Rechner für die Werkbank. Längen in mm, Widerstände in kΩ, Kapazitäten in nF.
const z = x => typeof x === 'number' && Number.isFinite(x);
const alle = (...x) => x.every(z);

/** Abstand vom Sattel bis zu einem Bund */
export const bund = (mensur, n) => mensur * (1 - 2 ** (-n / 12));
export const bundtabelle = (mensur, anzahl) => Array.from({ length: anzahl }, (_, i) => ({ nr: i + 1, vomSattel: bund(mensur, i + 1), vomVorigen: bund(mensur, i + 1) - bund(mensur, i) }));

const BEKANNT = [[610, '24 Zoll'], [622.3, '24,5 Zoll'], [628.7, '24,75 Zoll'], [635, '25 Zoll, z. B. PRS'], [645.2, '25,4 Zoll, z. B. Martin'], [647.7, '25,5 Zoll, z. B. Fender'], [650, 'Konzertgitarre'], [660, 'Konzertgitarre, lang'], [685.8, '27 Zoll, Bariton'], [762, '30 Zoll, kurzer Bass'], [863.6, '34 Zoll, langer Bass']];
/** Mensur aus einer Messung vom Sattel bis zu irgendeinem Bund. Mit Versatz am Sattel oder Steg stimmt nur diese Art zu messen. */
export function mensurAus(abstand, nr) {
  if (!alle(abstand, nr) || abstand <= 0 || nr < 1) return null;
  const mensur = abstand / (1 - 2 ** (-nr / 12));
  return { mensur, nah: BEKANNT.map(([mm, name]) => ({ mm, name, ab: Math.abs(mm - mensur) })).filter(b => b.ab < 4).sort((a, b) => a.ab - b.ab).slice(0, 2) };
}

/** Sattelkerben mit gleichem Luftabstand zwischen den Saiten. staerken: höchste Saite zuerst. Ergebnis: Kerbenmitte ab Bass-Kante. */
export function kerben({ breite, randBass, randDiskant, staerken }) {
  const n = staerken.length, dicke = staerken.reduce((a, b) => a + b, 0);
  if (!alle(breite, randBass, randDiskant, ...staerken) || n < 2 || staerken.some(d => d <= 0) || randBass < 0 || randDiskant < 0) return null;
  const luft = (breite - randBass - randDiskant - dicke) / (n - 1);
  if (luft <= 0) return null;
  let x = randBass;
  const liste = [];
  for (let i = n - 1; i >= 0; i--) { liste.push({ nr: i + 1, mitte: x + staerken[i] / 2, staerke: staerken[i] }); x += staerken[i] + luft; }
  return { luft, liste };
}

/** Um wie viel sich die Höhe am Steg ändern muss. messBund: wo gemessen wurde (0 = Sattel). Minus heißt tiefer. */
export function stegAenderung({ ist, soll, messBund = 12 }) {
  if (!alle(ist, soll, messBund) || messBund < 1) return null;
  return (soll - ist) / (1 - 2 ** (-messBund / 12));
}

/** Radius aus Sehne und Höhe: Lineal quer anlegen, Lücke in der Mitte messen */
export const radiusAus = (sehne, hoehe) => alle(sehne, hoehe) && sehne > 0 && hoehe > 0 && hoehe <= sehne / 2 ? (sehne * sehne / 4 + hoehe * hoehe) / (2 * hoehe) : null;
export const hoeheAus = (sehne, radius) => alle(sehne, radius) && sehne > 0 && radius >= sehne / 2 ? radius - Math.sqrt(radius * radius - sehne * sehne / 4) : null;
/** Radius am Steg, wenn er von Sattel bis Griffbrettende gleichmäßig zunimmt (Kegel) */
export const kegel = (r0, r12, anteil = 1) => alle(r0, r12) && r0 > 0 && r12 > 0 ? r0 + (r12 - r0) * 2 * anteil : null;
/** Wie viel jede Saite am Steg tiefer liegt als die Mitte */
export function stegBogen(radius, spreizung, anzahl) {
  if (!alle(radius, spreizung, anzahl) || anzahl < 2 || radius <= spreizung / 2) return null;
  return Array.from({ length: anzahl }, (_, i) => hoeheAus(Math.abs(spreizung * (i / (anzahl - 1) - 0.5)) * 2 || 1e-9, radius));
}

/** Keil in der Halstasche: Die Saiten sollen am Steg um „hoch“ höher liegen dürfen. Drehpunkt ist die Kante der Tasche zum Hals hin. */
export function halskeil({ hoch, tasche, bisSteg }) {
  if (!alle(hoch, tasche, bisSteg) || tasche <= 0 || bisSteg <= tasche) return null;
  return { dicke: hoch * tasche / bisSteg, winkel: Math.atan(hoch / bisSteg) * 180 / Math.PI };
}

/** Aufdruck auf Kondensatoren: „473“, „104K“, „.022“, „47n“, „4n7“, „0,047“ → nF */
export function kondensator(text) {
  const t = String(text || '').trim().toLowerCase().replace(',', '.').replace('µ', 'u').replace('μ', 'u')
    .replace(/[\s/]*\b\d+(?:\.\d+)?\s*v(?:dc|ac)?\b/, '') // Spannung: „400V“, „/400V“
    .replace(/^[123][a-l](?=\d{3}[a-z]?$)/, '')            // Spannungscode davor: „2A473J“
    .replace(/\s+/g, '');
  let m;
  if ((m = /^(\d+)([pnu])(\d+)$/.exec(t))) return +`${m[1]}.${m[3]}` * { p: 0.001, n: 1, u: 1000 }[m[2]];
  if ((m = /^(\d*\.?\d+)([pnu])f?$/.exec(t))) return +m[1] * { p: 0.001, n: 1, u: 1000 }[m[2]];
  if ((m = /^(\d)(\d)([0-7])[a-z]?$/.exec(t))) return +(m[1] + m[2]) * 10 ** +m[3] / 1000;
  if ((m = /^(\d*\.\d+)[a-z]?$/.exec(t))) return +m[1] * 1000; // „.022“ ist in µF gemeint
  if ((m = /^\d{1,2}$/.exec(t))) return +t / 1000;
  return null;
}
export function kapText(nf) {
  if (nf == null) return '';
  const r = x => +x.toPrecision(3);
  return nf >= 1000 ? de(r(nf / 1000), 3) + ' µF' : nf >= 1 ? de(r(nf), 2) + ' nF' + (nf >= 10 ? ` (${de(r(nf / 1000), 4)} µF)` : '') : de(r(nf * 1000), 1) + ' pF';
}
/** Tonabnehmer durch das voll aufgedrehte Volumenpoti an der Buchse gemessen */
export const tonabnehmer = (gemessen, poti) => alle(gemessen, poti) && gemessen > 0 && gemessen < poti ? gemessen * poti / (poti - gemessen) : null;
export const parallel = (...r) => r.length && r.every(x => z(x) && x > 0) ? 1 / r.reduce((n, x) => n + 1 / x, 0) : null;

// ---------- Eingabe und Ausgabe ----------
export const de = (x, stellen = 2) => x.toLocaleString('de-DE', { maximumFractionDigits: stellen });
/** „0,8“, „2.4“ → Zahl, sonst NaN */
export const zahl = t => { const s = String(t ?? '').trim().replace(',', '.'); return /^-?\d*\.?\d+$/.test(s) ? +s : NaN; };
export const zollText = mm => de(mm / 25.4, 2) + ' Zoll';
/** Saitenstärken in Tausendstel Zoll („10 13 17 26 36 46“) → mm */
export function staerkenAus(text) {
  let t = String(text || '').trim();
  // Kommas trennen, wenn mehr als eins ohne Leerzeichen dazwischen steht: „10,13,17“. „9,5 13“ bleibt neuneinhalb.
  if (/\d,\d+,\d/.test(t) || /,\s/.test(t)) t = t.replace(/,/g, ' ');
  // „.010“ und „0.010“ sind Zoll, sonst Tausendstel
  const l = t.split(/[\s;/–-]+/).filter(Boolean).map(zahl).map(x => x < 1 ? x * 1000 : x);
  return l.length >= 2 && l.length <= 12 && l.every(x => x > 4 && x < 200) ? l.map(x => x * 0.0254) : null;
}
