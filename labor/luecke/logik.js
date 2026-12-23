// Was passt in die freie Zeit bis zum nächsten Termin? Tests: logik.test.js
import { tagPlus } from '../../logik/aufgaben.js';

export const DAUERN = [5, 15, 30, 60, 120];
export const PUFFER = 5;       // Minuten, die vor dem nächsten Termin frei bleiben
const TAGESENDE = 22 * 60;
// Grobe Schätzung nach Tätigkeit. Was David selbst einstellt, geht immer vor.
const SCHAETZUNG = [
  [/(?<!\p{L})(anrufen|ruf|mail|e-mail|schreiben an|antworten|nachricht|überweisen|bestellen|buchen|reservieren|termin (?:machen|ausmachen)|kündigen|gießen|müll)(?!\p{L})/iu, 15],
  [/(?<!\p{L})(einkaufen|kaufen|nachkaufen|abholen|wegbringen|post|paket)(?!\p{L})/iu, 30],
  [/(?<!\p{L})(rechnung|ausdrucken|aufräumen|putzen|wäsche|korrigieren)(?!\p{L})/iu, 30],
  [/(?<!\p{L})(bauen|schleifen|steuer|vorbereiten|reparieren|lackieren|planen|lernen|üben)(?!\p{L})/iu, 60]
];
/** Dauer in Minuten und ob sie geschätzt ist */
export function dauerVon(aufgabe, eigene = {}) {
  if (eigene[aufgabe.id]) return { min: eigene[aufgabe.id], geschaetzt: false };
  return { min: SCHAETZUNG.find(([re]) => re.test(aufgabe.inhalt))?.[1] || 30, geschaetzt: true };
}
/** Auf „Heute“ nur eine echte Lücke: tagsüber, höchstens drei Stunden, danach kommt noch etwas. Freie Tage und Abende bleiben in Ruhe. */
export const istLuecke = (f, minute) => !!f.naechste && f.frei > 0 && f.frei <= 180 && minute >= 8 * 60 && minute < 20 * 60;
/** Freie Zeit ab jetzt. zeilen = Zeilen aus tagesplan. → { frei: Minuten, bis, naechste } oder { frei: 0, laeuft } */
export function freieZeit(zeilen, minute) {
  const laeuft = zeilen.find(z => z.von <= minute && minute < z.bis);
  if (laeuft) return { frei: 0, bis: laeuft.bis, laeuft, naechste: null };
  const naechste = zeilen.find(z => z.von > minute) || null, bis = naechste ? naechste.von : Math.max(minute, TAGESENDE);
  return { frei: Math.max(0, bis - minute - (naechste ? PUFFER : 0)), bis, laeuft: null, naechste };
}
/**
 * Bis zu drei Vorschläge: Dringendes zuerst (überfällig, heute, morgen, bald, ohne Datum),
 * bei gleicher Dringlichkeit das, was die Zeit am besten füllt. Aufgaben mit späterer Uhrzeit heute bleiben draußen.
 */
export function passt(aufgaben, frei, eigene, jetzt, max = 3) {
  const h = tagPlus(0, jetzt), m = tagPlus(1, jetzt), w = tagPlus(7, jetzt);
  const uhr = `${h}T${String(jetzt.getHours()).padStart(2, '0')}:${String(jetzt.getMinutes()).padStart(2, '0')}`;
  const rang = t => { const d = t.faellig.slice(0, 10); return !d ? 4 : d < h ? 0 : d === h ? 1 : d === m ? 2 : d <= w ? 3 : 5; };
  return (aufgaben || []).filter(t => !t.wartet && !(t.faellig.length > 10 && t.faellig > uhr))
    .map(t => ({ ...t, ...dauerVon(t, eigene), rang: rang(t) }))
    .filter(t => t.min <= frei && t.rang < 5 && !(t.serie && t.rang > 1))
    .sort((a, b) => a.rang - b.rang || b.min - a.min).slice(0, max);
}
