// Baut aus Kalenderterminen den Ablauf eines Tages. Ohne Darstellung, ohne Netz. Tests: tests/tag.test.js
// Termin vom Skript: { id, titel, beginn, ende: 'JJJJ-MM-TT[Thh:mm]', ganztags, ort, text, farbe }
// Schreibweisen im Kalender (gemeinsam mit Morning Brief und alter Heute-Seite, nicht einseitig ändern):
//   „Fällt aus: …“ im Titel · „[flexibel]“, „[Routine …]“, „Schule – aus WebUntis“, „[Weg] …“, „[Danach] …“ in der Beschreibung
//   „Fahrt von X nach Y“ = fertige Verbindung aus der Fahrplan-App (Spezifikation A36)
import { eingetragen, fahrtFuer, min, standardFuer, wegeDesTages, wegId, zeilen, ZUHAUSE } from './wege.js';

export const WECKER_VOR_ABFAHRT = 12; // Minuten
export const TAGESENDE = 22 * 60;

export const hm = m => Math.floor(m / 60) + ':' + String(m % 60).padStart(2, '0');
export const dauer = m => m < 60 ? m + ' Min.' : Math.floor(m / 60) + ' Std.' + (m % 60 ? ' ' + m % 60 + ' Min.' : '');

const istFahrt = t => /^fahrt von .+ nach .+/i.test(t.titel.trim());

function art(t) {
  if (/\[flexibel\]/i.test(t.text)) return 'flexibel';
  if (istFahrt(t)) return 'fahrt';
  if (/Schule – aus WebUntis/i.test(t.text) || t.farbe === '7') return 'schule';
  if (/\[Routine/i.test(t.text)) return 'routine';
  return 'termin';
}

const ortKurz = x => x.replace(/,\s*Freiburg im Breisgau/g, '').replace(/^Freiburg,\s*/, '').replace(/,\s*Bstg\.\s*\d+/g, '').trim();
/** Teilstrecken „HH:MM von … -> HH:MM …“ aus dem geteilten Text der Fahrplan-App */
export function leseFahrt(text) {
  const teile = [];
  for (const z of zeilen(text)) {
    const m = /^(\d{1,2}:\d{2}) von (.+?) -> (\d{1,2}:\d{2}) (.+?)(?: \([^)]*\))?$/.exec(z);
    if (!m) continue;
    const l = /^(.*?)\s((?:Bus|Stadtbahn|Straßenbahn|Tram|S-Bahn|S\d+|RB|RE|IRE|IC|ICE|Zug|Seilbahn)\b.*?)(?:\s+Richtung\s+(.+))?$/.exec(m[2]);
    teile.push({ ab: min(m[1]), von: ortKurz(l ? l[1] : m[2]), linie: l ? l[2].trim() : 'Fußweg', richtung: l?.[3]?.trim() || '', an: min(m[3]), nach: ortKurz(m[4]) });
  }
  return teile;
}

function fahrtZeile(t) {
  const f = leseFahrt(t.text), ziel = ortKurz(/ nach (.+)$/i.exec(t.titel)[1]);
  return {
    art: 'abfahrt', von: t.von, bis: t.bis,
    titel: (f.length ? f.map(x => x.linie).join(' → ') : 'Fahrt') + ' · nach ' + ziel,
    sub: f.length ? `ab ${f[0].von} · an ${hm(f.at(-1).an)} ${f.at(-1).nach}` : '',
    details: f.map(x => `${hm(x.ab)} ab ${x.von}: ${x.linie}${x.richtung ? ' Richtung ' + x.richtung : ''}, an ${hm(x.an)} ${x.nach}`)
  };
}

/** Weg → Zeile im Ablauf; ohne Angabe gilt vorläufig der Standardweg. */
function wegZeile(w, standards) {
  const fest = eingetragen(w), r = fest || standardFuer(w, standards);
  if (!r || r.skip || r.kein || !(r.abfahrt || r.wegzeit)) return null;
  const nach = w.herkunft ? w.herkunft.bis : 0;
  // Ohne feste Abfahrt: nach Hause gleich los, sonst so, dass David pünktlich da ist.
  const von = r.abfahrt ? min(r.abfahrt) : w.ziel && w.nach !== ZUHAUSE ? Math.max(nach, w.ziel.von - r.wegzeit) : nach;
  const bis = r.wegzeit ? von + r.wegzeit : w.ziel ? Math.max(von, w.ziel.von) : von;
  return { art: r.abfahrt ? 'abfahrt' : 'weg', von, bis, titel: w.von + ' → ' + w.nach, sub: [r.notiz, r.wegzeit ? r.wegzeit + ' Min.' : ''].filter(Boolean).join(' · '), vorlaeufig: !fest, weg: wegId(w), zuSpaet: w.ziel && bis > w.ziel.von ? w.ziel : null };
}

/** Termine eines Tages, sortiert und mit Minuten seit Mitternacht; ohne Ausfälle, Ganztägiges und Flexibles. */
export function tagestermine(termine, tag) {
  return termine.filter(t => !t.ganztags && !/^fällt aus:/i.test(t.titel) && t.beginn.slice(0, 10) <= tag && t.ende > tag + 'T00:00')
    .map(t => ({ ...t, key: t.id + '|' + t.beginn, art: art(t), von: t.beginn.slice(0, 10) < tag ? 0 : min(t.beginn.slice(11)), bis: t.ende.slice(0, 10) > tag ? 1440 : min(t.ende.slice(11)) }))
    .filter(t => t.art !== 'flexibel').sort((a, b) => a.von - b.von || a.bis - b.bis);
}

/**
 * Alles für einen Tag. angaben: { tag: Tagesangabe, standards, orte } (siehe wege.js)
 * → { zeilen: [{art, von, bis, titel, sub, key?, weg?, wecker?, details?}], ganztags: [titel], flexibel: [titel], hinweise: [text], wege: [Weg ohne die durch eine Fahrt gedeckten], offen: [Weg] }
 */
export function tagesplan(termine, tag, { tag: tagInfo = {}, standards = [], orte = [] } = {}) {
  const da = termine.filter(t => !/^fällt aus:/i.test(t.titel));
  const liste = tagestermine(termine, tag);
  const wege = wegeDesTages(liste, tagInfo, orte).filter(w => !fahrtFuer(w, liste));
  const wegZ = wege.map(w => wegZeile(w, standards)).filter(Boolean);
  const zeilenT = liste.map(t => t.art === 'fahrt' ? { ...fahrtZeile(t), key: t.key } : { art: t.art, von: t.von, bis: t.bis, titel: t.titel, sub: t.ort.split(',')[0], key: t.key });
  const plan = {
    zeilen: [...wegZ, ...zeilenT].sort((a, b) => a.von - b.von || a.bis - b.bis),
    ganztags: da.filter(t => t.ganztags && t.beginn <= tag && tag < t.ende).map(t => t.titel),
    flexibel: da.filter(t => !t.ganztags && t.beginn.slice(0, 10) === tag && art(t) === 'flexibel').map(t => t.titel),
    hinweise: wegZ.filter(z => z.zuSpaet).map(z => `${z.zuSpaet.titel} (${hm(z.zuSpaet.von)}): Mit dem Weg ${z.titel} bist du erst um ${hm(z.bis)} da.`),
    wege,
    offen: wege.filter(w => !eingetragen(w))
  };
  for (const t of zeilenT.filter(z => z.art === 'termin' || z.art === 'routine')) for (const w of wegZ) {
    if (w.weg.startsWith(t.key + '|')) continue;
    if (t.von < w.bis && w.von < t.bis) plan.hinweise.push(`${t.titel} (${hm(t.von)}) überschneidet sich mit „${w.titel}“ (${hm(w.von)}–${hm(w.bis)}).`);
  }
  const erste = plan.zeilen.find(z => z.art === 'abfahrt');
  if (erste && erste.von < 720) erste.wecker = Math.max(0, erste.von - WECKER_VOR_ABFAHRT);
  return plan;
}

/** Ergänzt freie Zeiten und den Zustand (vorbei, jetzt, kommt). jetzt = Minuten seit Mitternacht. */
export function zeitleiste(zeilenDesTages, jetzt) {
  const r = [];
  let ende = null;
  const frei = bis => { if (ende !== null && bis > ende) r.push({ art: 'frei', von: ende, bis, titel: dauer(bis - ende) + ' frei' }); };
  for (const z of zeilenDesTages) { frei(z.von); ende = Math.max(ende ?? 0, z.bis); r.push({ ...z }); }
  frei(TAGESENDE);
  for (const z of r) z.zustand = z.von <= jetzt && jetzt < z.bis ? 'jetzt' : z.von >= jetzt ? 'kommt' : 'vorbei';
  // Jetzt-Linie: in der laufenden Zeile, sonst über der nächsten, sonst unter der letzten
  let i = r.findLastIndex(z => z.zustand === 'jetzt'), anteil = 0;
  if (i >= 0) anteil = (jetzt - r[i].von) / (r[i].bis - r[i].von) * 100;
  else { i = r.findIndex(z => z.zustand === 'kommt'); if (i < 0) { i = r.length - 1; anteil = 100; } }
  if (i >= 0) r[i].linie = Math.round(anteil);
  return r;
}
