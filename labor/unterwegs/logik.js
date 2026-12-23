// Welcher Weg ist gerade dran, und was ist über ihn zu sagen? Reine Rechnung.
import { dauer, hm, tagesplan, tagestermine } from '../../logik/tag.js';
import { strecke } from './fahrplan.js';

export const LIVE_VORHER = 60; // Minuten vor der Fahrt, ab denen Live-Daten geholt werden

/** Alle Wege und Fahrten eines Tages in Reihenfolge */
export function wegeAm({ termine = [], tage = {}, standards = [], orte = [] }, tag) {
  const liste = tagestermine(termine, tag);
  return tagesplan(termine, tag, { tag: tage[tag], standards, orte }).zeilen.filter(z => z.art === 'abfahrt' || z.art === 'weg').map(z => {
    const fahrt = z.key && liste.find(t => t.key === z.key);
    const ziel = z.weg?.endsWith('|Danach') ? null : liste.find(t => t.art !== 'fahrt' && t.von >= z.bis - (z.zuSpaet ? 1440 : 0) && (fahrt ? t.von - z.bis <= 120 : z.weg === t.key + '|Weg'));
    return { id: z.key || z.weg, von: z.von, bis: z.bis, titel: z.titel, notiz: z.sub, fest: z.art === 'abfahrt', wecker: z.wecker, ziel: ziel ? { titel: ziel.titel, von: ziel.von } : null, teile: fahrt ? strecke(fahrt.text) : [] };
  });
}

/** Der laufende, sonst der nächste Weg heute, sonst der erste morgen. */
export function naechster(heute, morgen, jetzt) {
  const w = heute.find(w => w.von <= jetzt && jetzt < w.bis) || heute.find(w => w.von > jetzt);
  if (w) return { weg: w, tag: 'heute', unterwegs: w.von <= jetzt };
  return morgen.length ? { weg: morgen[0], tag: 'morgen', unterwegs: false } : null;
}

export const KARTE_VORHER = 180, ABENDS = 15 * 60;
/** Auf „Heute“ nur, was bald ansteht; morgen erst ab dem Nachmittag. Alles andere steht schon in der Zeitleiste. */
export const fuerKarte = (n, jetzt) => !!n && (n.tag === 'morgen' ? jetzt >= ABENDS : n.weg.von - jetzt <= KARTE_VORHER);

/** ankunft: Minute aus den Live-Daten, null = ungewiss, weggelassen = nach Plan */
export function countdown({ weg, tag, unterwegs }, jetzt, ankunft = weg.bis) {
  if (tag === 'morgen') return { gross: hm(weg.von), klein: `Morgen zuerst${weg.wecker !== undefined ? `, Weckzeit ${hm(weg.wecker)}` : ''}` };
  if (unterwegs && ankunft === null) return { gross: 'Unterwegs', klein: `geplante Ankunft ${hm(weg.bis)}, gerade ungewiss` };
  if (unterwegs) return { gross: `noch ${dauer(Math.max(1, ankunft - jetzt))}`, klein: `Unterwegs, Ankunft ${hm(ankunft)}` };
  return { gross: dauer(weg.von - jetzt), klein: `${weg.fest ? 'bis zur Abfahrt' : 'bis zum Losgehen'} um ${hm(weg.von)}` };
}

/** Lohnt eine Live-Abfrage? Nur bei Fahrten mit Linien und kurz vor oder während der Fahrt. */
export const liveSinnvoll = (n, jetzt) => !!n && n.tag === 'heute' && n.weg.teile.some(t => !t.fuss) && n.weg.von - jetzt <= LIVE_VORHER;
export const liveAnfrage = (weg, tag) => ({ art: 'live', liste: weg.teile.map(t => t.fuss ? null : { halt: t.vonVoll, datum: tag, zeit: hm(Math.max(0, t.ab - 2)).padStart(5, '0') }) });

export const ankunftText = m => `Ich bin voraussichtlich um ${hm(m % 1440)} Uhr da.`;
/** Kommt David mit der neuen Ankunft noch rechtzeitig? */
export const zuSpaet = (weg, ankunft) => weg.ziel && ankunft !== null && ankunft > weg.ziel.von ? `Du kommst etwa ${dauer(ankunft - weg.ziel.von)} zu spät zu „${weg.ziel.titel}“ (${hm(weg.ziel.von)}).` : '';
