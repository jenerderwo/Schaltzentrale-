// Tonhöhe aus Mikrofonwerten, Saiten, Abweichung in Cent (100 Cent = ein Halbton) und Oktavreinheit. Reine Rechnung.
const NAMEN = ['C', 'Cis', 'D', 'Es', 'E', 'F', 'Fis', 'G', 'Gis', 'A', 'B', 'H'];
/** Töne als Nummern (MIDI): 69 = a¹ = Kammerton, 40 = tiefe E-Saite. Von der tiefsten zur höchsten Saite. */
export const STIMMUNGEN = [
  { id: 'standard', name: 'Gitarre', toene: [40, 45, 50, 55, 59, 64] },
  { id: 'halb', name: 'Gitarre, Halbton tiefer', toene: [39, 44, 49, 54, 58, 63] },
  { id: 'dropd', name: 'Drop D', toene: [38, 45, 50, 55, 59, 64] },
  { id: 'dadgad', name: 'DADGAD', toene: [38, 45, 50, 55, 57, 62] },
  { id: 'openg', name: 'Offenes G', toene: [38, 43, 50, 55, 59, 62] },
  { id: 'opend', name: 'Offenes D', toene: [38, 45, 50, 54, 57, 62] },
  { id: 'bariton', name: 'Bariton in H', toene: [35, 40, 45, 50, 54, 59] },
  { id: 'bass', name: 'Bass', toene: [28, 33, 38, 43] },
  { id: 'ukulele', name: 'Ukulele', toene: [67, 60, 64, 69] },
  { id: 'mandoline', name: 'Mandoline, Geige', toene: [55, 62, 69, 76] }
];
export const tonName = n => NAMEN[((n % 12) + 12) % 12];
export const hzVon = (n, kammerton = 440) => kammerton * 2 ** ((n - 69) / 12);
export const cent = (hz, soll) => 1200 * Math.log2(hz / soll);
/** Nächster Ton im Zwölftonsystem */
export function naechsterTon(hz, kammerton = 440) {
  const n = Math.round(69 + 12 * Math.log2(hz / kammerton));
  return { ton: n, cent: cent(hz, hzVon(n, kammerton)) };
}
/** Nächstgelegene Saite; weiter als vier Halbtöne daneben gilt keine. */
export function naechsteSaite(hz, toene, kammerton = 440) {
  const liste = toene.map((ton, i) => ({ i, ton, cent: cent(hz, hzVon(ton, kammerton)) })).sort((a, b) => Math.abs(a.cent) - Math.abs(b.cent));
  return Math.abs(liste[0].cent) <= 400 ? liste[0] : null;
}
export function lautstaerke(x) {
  let s = 0;
  for (const v of x) s += v * v;
  return Math.sqrt(s / x.length);
}

/**
 * Grundton nach dem YIN-Verfahren (de Cheveigné/Kawahara 2002): sucht die Verschiebung, bei der das Signal sich selbst
 * am ähnlichsten ist. Danach wird an einem späteren Vielfachen der Schwingung nachgemessen, das macht hohe Töne genauer.
 * Liefert Hertz oder null, wenn kein klarer Ton da ist.
 */
export function tonhoehe(x, rate, { von = 28, bis = 1100, klar = 0.15 } = {}) {
  const lang = Math.min(Math.ceil(rate / von), Math.floor(x.length / 2)), kurz = Math.floor(rate / bis), breite = x.length - lang - 1;
  const d = new Float64Array(lang + 1);
  let summe = 0;
  d[0] = 1;
  for (let t = 1; t <= lang; t++) {
    let s = 0;
    for (let i = 0; i < breite; i++) { const u = x[i] - x[i + t]; s += u * u; }
    summe += s;
    d[t] = summe ? s * t / summe : 1;
  }
  let t = kurz;
  while (t < lang && d[t] >= klar) t++;
  if (t >= lang) return null;
  const talsohle = i => { while (i < lang && d[i + 1] < d[i]) i++; while (i > 1 && d[i - 1] < d[i]) i--; return i; };
  const genau = i => { const a = d[i - 1], b = d[i], c = d[i + 1], n = a - 2 * b + c; return i + (n > 0 ? (a - c) / (2 * n) : 0); };
  let periode = genau(talsohle(t));
  // Schrittweise verdoppeln, damit die Schätzung das nächste Tal sicher trifft.
  for (let k = 2; periode * k < lang - 2; k *= 2) {
    const i = talsohle(Math.round(periode * k));
    if (d[i] > klar * 1.5 || Math.abs(i - periode * k) > Math.max(2, periode * 0.2) || i >= lang) break;
    periode = genau(i) / k;
  }
  return rate / periode;
}

export const median = l => { const s = [...l].sort((a, b) => a - b), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
/** Beruhigt die Anzeige: Mittelwert der letzten Messungen, springt aber sofort mit, wenn ein anderer Ton kommt. */
export function glaetter(laenge = 5) {
  let l = [];
  return hz => {
    if (hz === null) { l = []; return null; }
    if (l.length && Math.abs(cent(hz, median(l))) > 80) l = [];
    l = [...l, hz].slice(-laenge);
    return median(l);
  };
}

/**
 * Wartet auf einen neu angeschlagenen, ruhig klingenden Ton nahe an einer der erwarteten Höhen und gibt ihn einmal zurück.
 * Der Anschlag selbst ist zu hoch (die Saite ist noch stark ausgelenkt), deshalb zählen die ersten Messungen nicht.
 */
export function ruhigerTon(soll, { anschlag = 5, anzahl = 10, streuung = 2 } = {}) {
  let l = [], stille = 0, bereit = true, vorher = 0, fertig = null;
  return {
    neu() { l = []; fertig = null; bereit = false; stille = 0; },
    gib(hz, laut = 0) {
      const passt = hz !== null && Math.abs(cent(hz, soll)) < 150;
      if (!passt) { l = []; if (++stille >= 3) bereit = true; vorher = laut; return null; }
      stille = 0;
      if (laut > vorher * 2.5 && vorher > 0) { bereit = true; l = []; }
      vorher = laut;
      if (!bereit || fertig) return null;
      l.push(hz);
      if (l.length > anschlag + anzahl) l.splice(anschlag, 1);
      const w = l.slice(anschlag);
      if (w.length < anzahl || cent(Math.max(...w), Math.min(...w)) > streuung) return null;
      fertig = median(w);
      return fertig;
    }
  };
}

/**
 * Oktavreinheit: gegriffener Ton im 12. Bund gegen das Flageolett dort (= Oktave der leeren Saite).
 * Zu hoch heißt, die Saite muss länger werden, also Sattelstelle am Steg nach hinten. Näherung nur aus der Länge:
 * leere Saite L + x, gegriffen L/2 + x; gesucht ist x, sodass das Verhältnis wieder genau 2 wird.
 */
export function oktavreinheit(flageolett, gegriffen, mensur) {
  const c = cent(gegriffen, flageolett), r = 2 ** (c / 1200);
  return { cent: c, mm: mensur * (r - 1) / (2 - r), gut: Math.abs(c) <= 2 };
}
export const zahl = (n, stellen = 1) => n.toFixed(stellen).replace('.', ',').replace(/^-(?=0(,0+)?$)/, '').replace('-', '−');
export function reinheitText({ cent: c, mm, gut }) {
  if (gut) return `Sauber, nur ${zahl(Math.abs(c))} Cent daneben.`;
  return c > 0 ? `${zahl(c)} Cent zu hoch. Auflagepunkt am Steg etwa ${zahl(mm)} mm nach hinten.` : `${zahl(-c)} Cent zu tief. Auflagepunkt am Steg etwa ${zahl(-mm)} mm nach vorn, Richtung Hals.`;
}
