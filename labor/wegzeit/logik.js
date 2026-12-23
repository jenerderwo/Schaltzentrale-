// Gemessene Wegzeiten auswerten. Reine Rechnung, Zeiten kommen von außen.
// Messung: { von, nach, start, ende } (Millisekunden)
import { tagestermine } from '../../logik/tag.js';
import { eingetragen, min, standardFuer, wegeDesTages } from '../../logik/wege.js';

export const GENUG = 3;            // ab so vielen Messungen gibt es einen Vorschlag
export const VERGESSEN = 3 * 60;   // Minuten, ab denen wohl das „Da“ vergessen wurde
export const LAENGSTENS = 10 * 60; // längere Messungen gelten nicht
const HOECHSTENS = 20;             // nur die letzten Messungen je Strecke zählen

export const minuten = m => Math.max(1, Math.round((m.ende - m.start) / 60000));
export const gueltig = m => m.ende > m.start && (m.ende - m.start) / 60000 <= LAENGSTENS;

/** Wege eines Tages mit ungefährer Startzeit; der wahrscheinlichste zuerst, schon gemessene zuletzt. jetzt = Minuten seit Mitternacht, gemessen = ['A → B'] von heute */
export function wegeZurAuswahl({ termine = [], tage = {}, standards = [], orte = [] }, tag, jetzt, gemessen = []) {
  const wege = wegeDesTages(tagestermine(termine, tag), tage[tag] || {}, orte).map(w => {
    const r = eingetragen(w) || standardFuer(w, standards) || {};
    const um = r.abfahrt ? min(r.abfahrt) : w.ziel ? Math.max(w.herkunft?.bis || 0, w.ziel.von - (r.wegzeit || 30)) : w.herkunft.bis;
    return { von: w.von, nach: w.nach, um, geplant: r.wegzeit || 0 };
  });
  const fertig = w => gemessen.includes(w.von + ' → ' + w.nach);
  return wege.map(w => ({ ...w, fertig: fertig(w) })).sort((a, b) => fertig(a) - fertig(b) || Math.abs(a.um - jetzt) - Math.abs(b.um - jetzt));
}

/** Weg für die Karte: noch nicht gemessen und höchstens eine Stunde überfällig, sonst null */
export const fuerKarte = (auswahl, jetzt) => auswahl.find(w => !w.fertig && w.um >= jetzt - 60) || null;

/** Wert, unter dem der Anteil p der Messungen liegt (nächsthöhere echte Messung) */
export function anteil(werte, p) {
  const s = [...werte].sort((a, b) => a - b);
  return s[Math.max(0, Math.ceil(p * s.length) - 1)];
}
const mitte = werte => { const s = [...werte].sort((a, b) => a - b), n = s.length; return n % 2 ? s[(n - 1) / 2] : Math.round((s[n / 2 - 1] + s[n / 2]) / 2); };

/**
 * Je Strecke: übliche Dauer und Vorschlag. Geplant ist der Standardweg ohne Uhrzeit, sonst der erste passende.
 * Vorschlag = so lange, dass es in vier von fünf Fällen gereicht hätte, auf 5 Minuten aufgerundet.
 */
export function strecken(messungen, standards = []) {
  const nach = {};
  for (const m of messungen.filter(gueltig)) (nach[m.von + ' → ' + m.nach] ||= []).push(m);
  return Object.entries(nach).map(([name, alle]) => {
    const l = alle.sort((a, b) => a.start - b.start).slice(-HOECHSTENS), w = l.map(minuten), { von, nach } = l[0];
    const passend = standards.filter(s => s.von === von && s.nach === nach && s.wegzeit);
    const geplant = (passend.find(s => !s.beginn) || passend[0])?.wegzeit || 0;
    const reicht = Math.ceil(anteil(w, .8) / 5) * 5;
    // Ein paar Minuten mehr Puffer sind gewollt; erst deutliche Abweichungen melden.
    const aendern = l.length >= GENUG && geplant && (reicht > geplant || reicht <= geplant - 15);
    return { name, von, nach, zahl: l.length, mitte: mitte(w), kurz: Math.min(...w), lang: Math.max(...w), geplant, vorschlag: l.length >= GENUG && (!geplant || aendern) ? reicht : 0, letzte: l.at(-1).start };
  }).sort((a, b) => b.letzte - a.letzte);
}

/** 'HH:MM' an dem Tag, an dem die Messung begann; vor dem Start gemeint ist der nächste Tag. */
export function endeAus(start, zeit) {
  if (!/^\d{1,2}:\d{2}$/.test(zeit)) return null;
  const d = new Date(start), [h, m] = zeit.split(':').map(Number);
  d.setHours(h, m, 0, 0);
  // Der Start hat Sekunden, die eingetippte Zeit nicht.
  if (d.getTime() < Math.floor(start / 60000) * 60000) d.setDate(d.getDate() + 1);
  return Math.max(d.getTime(), start + 60000);
}

const zwei = n => String(n).padStart(2, '0');
export function alsText(messungen) {
  return ['Datum;Start;Minuten;Von;Nach', ...messungen.filter(gueltig).map(m => {
    const d = new Date(m.start);
    return [`${d.getFullYear()}-${zwei(d.getMonth() + 1)}-${zwei(d.getDate())}`, `${zwei(d.getHours())}:${zwei(d.getMinutes())}`, minuten(m), m.von, m.nach].map(x => String(x).replace(/;/g, ',')).join(';');
  })].join('\n');
}
