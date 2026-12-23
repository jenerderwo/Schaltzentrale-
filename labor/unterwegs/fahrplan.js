// Gleicht eine geteilte Fahrt mit den Live-Abfahrten ab. Reine Rechnung.
// Live-Abfahrt vom Skript: { linie, richtung, soll, ist: 'JJJJ-MM-TTThh:mm'|'', faelltAus, steig, steigGeplant }
import { hm, leseFahrt } from '../../logik/tag.js';
import { zeilen } from '../../logik/wege.js';

export const KNAPP = 2; // Minuten, unter denen ein Umstieg wackelt

/** Teilstrecken mit vollem Haltestellennamen; tag.js kürzt den Ort heraus, für die Suche ist er nötig. */
export function strecke(text) {
  const voll = zeilen(text).map(z => /^\d{1,2}:\d{2} von (.+?) -> \d{1,2}:\d{2} (.+?)(?: \([^)]*\))?$/.exec(z)).filter(Boolean);
  const ohneSteig = x => x.replace(/,\s*Bstg\.\s*\S+/g, '').trim();
  return leseFahrt(text).map((t, i) => {
    const [, a, b] = voll[i], stelle = a.indexOf(' ' + t.linie);
    return { ...t, fuss: t.linie === 'Fußweg', vonVoll: ohneSteig(stelle > 0 ? a.slice(0, stelle) : a), nachVoll: ohneSteig(b) };
  });
}

export const linieNorm = l => String(l).toUpperCase().replace(/\([^)]*\)/g, '').replace(/^(BUS|STADTBAHN|STRASSENBAHN|TRAM|S-BAHN|ZUG|SEILBAHN)\b/, '').replace(/\s+/g, '');
export const minuteAm = (zeit, tag) => zeit ? (Date.parse(zeit.slice(0, 10) + 'T00:00Z') - Date.parse(tag + 'T00:00Z')) / 60000 + +zeit.slice(11, 13) * 60 + +zeit.slice(14, 16) : null;

const wort = x => String(x || '').toLowerCase().replace(/[^a-zäöüß]+/g, ' ').trim();
/** Die Abfahrt, die zu einer Teilstrecke gehört: gleiche Linie, geplante Zeit höchstens 1 Minute daneben. */
export function findeAbfahrt(teil, abfahrten, tag) {
  const l = (abfahrten || []).filter(a => linieNorm(a.linie) === linieNorm(teil.linie) && Math.abs(minuteAm(a.soll, tag) - teil.ab) <= 1);
  if (l.length < 2) return l[0] || null;
  // Beide Richtungen zur selben Minute: ohne eindeutige Richtung lieber nichts behaupten.
  const r = wort(teil.richtung), passt = l.filter(a => r && (wort(a.richtung).includes(r) || r.includes(wort(a.richtung))));
  return passt.length === 1 ? passt[0] : null;
}

/**
 * teile: strecke(); live: je Teilstrecke die Abfahrten der Haltestelle oder null.
 * → { stand, text, ankunft (Minute oder null), teile: [{ …, live, verspaetung }] }
 * stand: ausfall · anschluss (verpasst) · knapp · spaeter · puenktlich · plan (gefunden, ohne Echtzeit) · unbekannt
 */
export function lage(teile, live, tag) {
  const l = teile.map((t, i) => {
    const a = t.fuss ? null : findeAbfahrt(t, live[i], tag);
    return { ...t, live: a, verspaetung: a?.ist ? minuteAm(a.ist, tag) - t.ab : null };
  });
  const fahrten = l.filter(t => !t.fuss), gefunden = fahrten.filter(t => t.live);
  const fertig = (stand, text, ankunft = null) => ({ stand, text, ankunft, teile: l });
  if (!gefunden.length) return fertig('unbekannt', 'Keine Live-Daten zu dieser Fahrt.');
  const aus = fahrten.find(t => t.live?.faelltAus);
  if (aus) return fertig('ausfall', `${aus.linie} um ${hm(aus.ab)} ab ${aus.von} fällt aus.`);

  // Durchrechnen: Die Verspätung an der Abfahrt gilt auch für die Ankunft (genauer weiß es die Abfrage nicht).
  let da = null, luecke = null;
  for (const t of l) {
    if (t.fuss) { da = da === null ? null : da + (t.an - t.ab); continue; }
    const ab = t.ab + (t.verspaetung || 0);
    if (da !== null && (luecke === null || ab - da < luecke.luft)) luecke = { luft: ab - da, t };
    da = t.an + Math.max(0, t.verspaetung || 0);
  }
  const ankunft = da;
  const verschoben = fahrten.some(t => t.verspaetung);
  if (luecke && verschoben && luecke.luft < 0) return fertig('anschluss', `Den Umstieg in ${luecke.t.von} auf ${luecke.t.linie} (${hm(luecke.t.ab)}) schaffst du wahrscheinlich nicht.`);
  if (luecke && verschoben && luecke.luft < KNAPP) return fertig('knapp', `Umstieg in ${luecke.t.von} auf ${luecke.t.linie} wird knapp: ${luecke.luft === 1 ? '1 Minute' : 'keine Minute'} Zeit.`, ankunft);
  const spaet = fahrten.find(t => t.verspaetung >= 2);
  if (spaet) return fertig('spaeter', `${spaet.linie} ab ${spaet.von} kommt etwa ${spaet.verspaetung} Minuten später.`, ankunft);
  const frueh = fahrten.find(t => t.verspaetung <= -1);
  if (frueh) return fertig('spaeter', `${frueh.linie} ab ${frueh.von} fährt schon um ${hm(frueh.ab + frueh.verspaetung)}.`, ankunft);
  if (gefunden.length < fahrten.length) return fertig('plan', 'Bisher keine Verspätung gemeldet, für einen Teil der Fahrt fehlen Live-Daten.', ankunft);
  if (gefunden.some(t => t.verspaetung === null)) return fertig('plan', 'Fährt nach Plan, noch ohne Live-Daten.', ankunft);
  return fertig('puenktlich', 'Pünktlich.', ankunft);
}

/** Verbindungen vom Skript: [{ teile: [{ linie, fuss, von, nach, abSoll, abIst, anSoll, anIst, faelltAus }] }] → Zeilen für die Anzeige */
export function auswahl(verbindungen, tag, { ab, ziel }) {
  return (verbindungen || []).map(v => {
    const f = v.teile.filter(t => !t.fuss);
    if (!f.length || v.teile.some(t => t.faelltAus)) return null;
    const los = minuteAm(f[0].abIst || f[0].abSoll, tag), letzte = v.teile.at(-1), an = minuteAm(letzte.anIst || letzte.anSoll, tag);
    return { ab: los, von: f[0].von, an, linien: f.map(t => t.linie).join(' → '), umstiege: f.length - 1, verspaetung: f[0].abIst ? los - minuteAm(f[0].abSoll, tag) : null, zuSpaet: !!ziel && an > ziel };
  }).filter(v => v && v.ab >= ab).sort((a, b) => a.an - b.an || b.ab - a.ab).slice(0, 4);
}
