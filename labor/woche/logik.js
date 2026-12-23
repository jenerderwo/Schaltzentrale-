// Wochenblick: wie voll sind die nächsten Tage, wo ist Luft? Tests: logik.test.js
import { tagPlus } from '../../logik/aufgaben.js';
import { tagesplan } from '../../logik/tag.js';

export const VON = 7 * 60, BIS = 22 * 60;  // Ausschnitt der Tagesleiste
const LUFT_VON = 9 * 60, LUFT_BIS = 21 * 60; // in dieser Zeit zählt eine Lücke als nutzbar
export const MIN_LUFT = 60;

/** Überlappendes zusammenlegen, damit Doppeltes nicht doppelt zählt */
export function belegt(zeilen) {
  const r = [];
  for (const z of [...zeilen].sort((a, b) => a.von - b.von)) {
    const l = r.at(-1);
    if (l && z.von <= l.bis) l.bis = Math.max(l.bis, z.bis); else r.push({ von: z.von, bis: z.bis });
  }
  return r;
}
export function luecken(zeilen, von = LUFT_VON, bis = LUFT_BIS, min = MIN_LUFT) {
  const r = [];
  let ab = von;
  for (const b of belegt(zeilen)) { if (Math.min(b.von, bis) - ab >= min) r.push({ von: ab, bis: Math.min(b.von, bis) }); ab = Math.max(ab, b.bis); }
  if (bis - ab >= min) r.push({ von: ab, bis });
  return r;
}

/** Feiertage und Ferien sind frei, jeder andere ganztägige Eintrag (Reise, Besuch) heißt: kein Platz für Aufgaben. */
const verplant = t => t.ganztags.some(x => !/ferien|feiertag/i.test(x));
/** Was auf „Heute“ stehen soll: sonntags ab mittags der Blick auf die Woche, sonst abends nur, wenn morgen voll ist und noch Verschiebbares darauf liegt. */
export function kartenlage(woche, jetzt) {
  const da = woche.slice(1).filter(t => t.kalender), morgen = woche[1], stunde = jetzt.getHours();
  if (jetzt.getDay() === 0 && stunde >= 12 && da.length > 2) {
    const voll = da.reduce((a, b) => b.minuten > a.minuten ? b : a), offen = da.filter(t => !verplant(t) && t !== voll);
    if (voll.minuten) return { art: 'woche', voll, luft: offen.length ? offen.reduce((a, b) => b.freiMin > a.freiMin ? b : a) : null };
  }
  const n = morgen.aufgaben.filter(t => !t.serie && t.faellig.length === 10).length;
  return stunde >= 17 && morgen.kalender && morgen.voll && n ? { art: 'morgen', voll: morgen, aufgaben: n } : null;
}

/**
 * Sieben Tage ab heute. Tage, für die der Kalender (noch) nicht geladen ist, haben kalender: false
 * und werden nicht als „frei“ ausgegeben. stand.termineBis: letzter geladener Tag, ohne Angabe morgen.
 */
export function wochenblick(stand, jetzt, anzahl = 7) {
  const bis = stand.termineBis || tagPlus(1, jetzt), minute = jetzt.getHours() * 60 + jetzt.getMinutes();
  return Array.from({ length: anzahl }, (_, i) => {
    const datum = tagPlus(i, jetzt), kalender = !!stand.termine && datum <= bis;
    const plan = kalender ? tagesplan(stand.termine, datum, { tag: stand.tage?.[datum], standards: stand.standards, orte: stand.orte }) : { zeilen: [], ganztags: [], flexibel: [], hinweise: [] };
    const aufgaben = (stand.aufgaben || []).filter(t => t.faellig.slice(0, 10) === datum).sort((a, b) => a.faellig.localeCompare(b.faellig));
    const frei = kalender ? luecken(plan.zeilen, i ? LUFT_VON : Math.max(LUFT_VON, Math.ceil(minute / 15) * 15)) : [];
    const minuten = belegt(plan.zeilen).reduce((s, b) => s + b.bis - b.von, 0);
    return { datum, kalender, zeilen: plan.zeilen, ganztags: plan.ganztags, konflikte: plan.hinweise, aufgaben, frei, freiMin: frei.reduce((s, f) => s + f.bis - f.von, 0), minuten, voll: minuten >= 9 * 60 };
  });
}

