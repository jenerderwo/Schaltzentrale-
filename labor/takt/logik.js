// Metronom: Schlagzeiten, Eintippen, stille Takte, Steigern. Reine Rechnung.
export const GRENZEN = [20, 300];
export const begrenze = bpm => Math.min(GRENZEN[1], Math.max(GRENZEN[0], Math.round(bpm)));
export const VORGABE = { bpm: 90, schlaege: 4, teilung: 1, still: 0, schritt: 0, alle: 4, ziel: 120 };

/** Tempo in Takt n (ab 0): „alle“ Takte um „schritt“ schneller, höchstens bis „ziel“ */
export function tempoInTakt(e, n) {
  if (!e.schritt || e.ziel <= e.bpm) return e.bpm;
  return Math.min(e.ziel, e.bpm + Math.floor(n / e.alle) * e.schritt);
}
/** Mit still = 1 schweigt jeder vierte Takt, mit still = 2 wechseln sich zwei hörbare und zwei stumme ab. */
export const taktStill = (e, n) => e.still === 1 ? n % 4 === 3 : e.still === 2 ? n % 4 >= 2 : false;

/** Läuft Klick für Klick weiter und rechnet immer vom Taktanfang aus, damit sich keine Rundung aufsummiert. */
export function laufwerk(e, start) {
  let takt = 0, klick = 0, anfang = start;
  return () => {
    const bpm = tempoInTakt(e, takt), je = 60 / bpm / e.teilung;
    const k = { zeit: anfang + klick * je, takt, schlag: Math.floor(klick / e.teilung), neben: klick % e.teilung !== 0, bpm, still: taktStill(e, takt) };
    if (++klick >= e.schlaege * e.teilung) { anfang += klick * je; klick = 0; takt++; }
    return k;
  };
}
/** Tempo aus getippten Zeiten (Millisekunden). Nach zwei Sekunden Pause beginnt es neu. */
export function tippen() {
  let l = [];
  return ms => {
    if (l.length && ms - l.at(-1) > 2000) l = [];
    l = [...l, ms].slice(-8);
    if (l.length < 3) return null;
    const d = l.slice(1).map((x, i) => x - l[i]).sort((a, b) => a - b);
    return begrenze(60000 / d[d.length >> 1]);
  };
}
/** Italienische Bezeichnung nach den üblichen Bereichen */
export const tempoWort = bpm => [[60, 'Largo'], [76, 'Adagio'], [108, 'Andante'], [120, 'Moderato'], [168, 'Allegro'], [200, 'Presto']].find(([bis]) => bpm < bis)?.[1] || 'Prestissimo';
