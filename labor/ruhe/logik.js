// Ruhe-Modus: eine Uhr, eine Sache, sonst nichts. Tests: logik.test.js
/** Doppelstunden zählen als eine: gleicher Titel, höchstens 10 Minuten Pause dazwischen */
export function bloecke(zeilen, pause = 10) {
  const r = [];
  for (const z of zeilen.filter(x => x.bis > x.von)) {
    const l = r.findLast(b => b.titel === z.titel);
    if (l && z.von - l.bis <= pause && z.von >= l.von) l.bis = Math.max(l.bis, z.bis); else r.push({ titel: z.titel, sub: z.sub || '', art: z.art, von: z.von, bis: z.bis });
  }
  return r;
}
/** Was gerade zu sehen ist. minute darf Bruchteile haben (Sekunden). */
export function lageJetzt(zeilen, minute) {
  const b = bloecke(zeilen), laeuft = b.filter(z => z.von <= minute && minute < z.bis).at(-1) || null;
  return {
    laeuft, rest: laeuft ? Math.ceil(laeuft.bis - minute) : 0, anteil: laeuft ? (minute - laeuft.von) / (laeuft.bis - laeuft.von) : 0,
    danach: b.find(z => z.von >= (laeuft ? laeuft.bis : minute)) || null
  };
}
/** Anbieten nur im Unterricht, damit der Knopf sonst nicht stört. */
export const anbieten = (zeilen, minute) => lageJetzt(zeilen, minute).laeuft?.art === 'schule';

/** Arbeitszeit-Uhr: gerechnet wird mit dem Endzeitpunkt, damit ein gesperrtes Handy nichts verfälscht. */
export const starteUhr = (minuten, jetzt) => ({ ab: jetzt, ende: jetzt + minuten * 60000 });
export function uhrStand(uhr, jetzt) {
  const rest = Math.max(0, uhr.ende - jetzt), s = Math.ceil(rest / 1000);
  return { fertig: rest === 0, text: `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`, anteil: Math.min(1, (jetzt - uhr.ab) / (uhr.ende - uhr.ab)) };
}
