// Klopfton: Töne aus einer Aufnahme lesen und daraus Holzwerte rechnen. Längen in mm, Gewicht in g, Frequenz in Hz.

/** Schnelle Fourier-Transformation an Ort und Stelle, Länge muss eine Zweierpotenz sein */
export function fft(re, im) {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) { [re[i], re[j]] = [re[j], re[i]]; [im[i], im[j]] = [im[j], im[i]]; }
  }
  for (let laenge = 2; laenge <= n; laenge <<= 1) {
    const w = -2 * Math.PI / laenge, halb = laenge / 2, cr = new Float64Array(halb), ci = new Float64Array(halb);
    for (let k = 0; k < halb; k++) { cr[k] = Math.cos(w * k); ci[k] = Math.sin(w * k); }
    for (let i = 0; i < n; i += laenge) for (let k = 0; k < halb; k++) {
      const a = i + k, b = a + halb, xr = re[b] * cr[k] - im[b] * ci[k], xi = re[b] * ci[k] + im[b] * cr[k];
      re[b] = re[a] - xr; im[b] = im[a] - xi; re[a] += xr; im[a] += xi;
    }
  }
}
/** Lautstärke je Frequenz bis „bis“ Hz. Ergebnis: { schritt, werte } */
export function spektrum(probe, rate, bis = 1000) {
  const n = 2 ** Math.floor(Math.log2(probe.length)), re = new Float64Array(n), im = new Float64Array(n);
  let mittel = 0;
  for (let i = 0; i < n; i++) mittel += probe[i] / n;
  // Der Anschlag sitzt am Anfang, darum nur zum Ende hin ausblenden
  for (let i = 0; i < n; i++) re[i] = (probe[i] - mittel) * Math.cos(Math.PI / 2 * i / n) ** 2 * Math.min(1, i / 64);
  fft(re, im);
  const schritt = rate / n, werte = new Float64Array(Math.min(n / 2, Math.ceil(bis / schritt)));
  for (let i = 0; i < werte.length; i++) werte[i] = Math.hypot(re[i], im[i]);
  return { schritt, werte };
}
/** Die deutlichsten Töne, lauteste zuerst: [{ hz, anteil }]. anteil = Lautstärke im Vergleich zum lautesten */
export function spitzen({ schritt, werte }, { von = 40, anzahl = 5, abstand = 8, schwelle = 0.12 } = {}) {
  const l = [];
  let hoechst = 0;
  for (let i = Math.max(2, Math.ceil(von / schritt)); i < werte.length - 2; i++) {
    const [a, b, c] = [werte[i - 1], werte[i], werte[i + 1]];
    if (b <= a || b < c) continue;
    const d = (a - c) / (2 * (a - 2 * b + c) || 1); // Scheitel zwischen den Messpunkten
    l.push({ hz: (i + d) * schritt, hoehe: b }); hoechst = Math.max(hoechst, b);
  }
  const gut = [];
  for (const s of l.sort((x, y) => y.hoehe - x.hoehe)) if (s.hoehe >= hoechst * schwelle && gut.length < anzahl && gut.every(g => Math.abs(g.hz - s.hz) >= abstand)) gut.push(s);
  return gut.map(s => ({ hz: s.hz, anteil: s.hoehe / hoechst }));
}
export function lautstaerke(probe, ab = 0) { let s = 0; for (let i = ab; i < probe.length; i++) s += probe[i] ** 2; return Math.sqrt(s / Math.max(1, probe.length - ab)); }

const NAMEN = ['C', 'Cis', 'D', 'Es', 'E', 'F', 'Fis', 'G', 'As', 'A', 'B', 'H'];
/** Nächster Ton mit Abweichung in Cent (100 Cent = ein Halbton) */
export function ton(hz) {
  const x = 69 + 12 * Math.log2(hz / 440), n = Math.round(x), cent = Math.round((x - n) * 100);
  return { name: NAMEN[((n % 12) + 12) % 12] + (Math.floor(n / 12) - 1), cent };
}
export const tonText = hz => { const t = ton(hz); return t.name + (Math.abs(t.cent) < 10 ? '' : ` ${t.cent > 0 ? '+' : '−'}${Math.abs(t.cent)}`); };

/** Holzwerte eines rechteckigen Bretts, als frei schwingender Stab gerechnet: f = 1,028 · Dicke / Länge² · Schallgeschwindigkeit */
export function brettwerte({ laenge, breite, dicke, gewicht, laengs, quer }) {
  const ok = x => Number.isFinite(x) && x > 0;
  if (![laenge, breite, dicke, gewicht].every(ok)) return null;
  const dichte = gewicht / (laenge * breite * dicke) * 1e6; // kg/m³
  const richtung = (hz, mass) => { if (!ok(hz)) return null; const tempo = hz * (mass / 1000) ** 2 / (1.028 * dicke / 1000); return { tempo, steif: dichte * tempo ** 2 / 1e9 }; };
  const l = richtung(laengs, laenge), q = richtung(quer, breite);
  return { dichte, laengs: l, quer: q, abstrahlung: l && l.tempo / dichte };
}
/** Wo der gesuchte Ton bei Tonholz ungefähr liegt */
export function erwartet({ laenge, breite, dicke }, art) {
  const mass = art === 'laengs' ? laenge : breite, [a, b] = art === 'laengs' ? [3500, 6800] : [700, 2300];
  if (!(mass > 0 && dicke > 0)) return null;
  const f = c => 1.028 * dicke / 1000 / (mass / 1000) ** 2 * c;
  return [f(a), f(b)];
}
/** Aus mehreren Tönen den aussuchen, der zur Erwartung passt: der lauteste im Bereich */
export const passend = (liste, bereich) => bereich ? liste.find(s => s.hz >= bereich[0] && s.hz <= bereich[1]) || null : null;
/** Bei welcher Dicke Brett B längs so steif ist wie Brett A, und wie schwer es dann im Verhältnis ist */
export function gleichSteif(a, dickeA, b) {
  if (!a?.laengs || !b?.laengs || !(dickeA > 0)) return null;
  const dicke = dickeA * (a.laengs.steif / b.laengs.steif) ** (1 / 3);
  return { dicke, gewicht: dicke * b.dichte / (dickeA * a.dichte) };
}
export const mitte = l => { const s = [...l].sort((a, b) => a - b), n = s.length; return n ? (n % 2 ? s[(n - 1) / 2] : (s[n / 2 - 1] + s[n / 2]) / 2) : null; };
export const zahl = t => { const s = String(t ?? '').trim().replace(',', '.'); return /^\d*\.?\d+$/.test(s) ? +s : NaN; };
export const de = (x, n = 0) => x.toLocaleString('de-DE', { maximumFractionDigits: n });
