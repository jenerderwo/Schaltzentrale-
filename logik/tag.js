// Baut aus Kalenderterminen den Ablauf eines Tages. Ohne Darstellung, ohne Netz. Tests: tests/tag.test.js
// Termin vom Skript: { id, titel, beginn, ende: 'JJJJ-MM-TT[Thh:mm]', ganztags, ort, text, farbe }
// Schreibweisen im Kalender (gemeinsam mit Morning Brief und alter Heute-Seite, nicht einseitig ändern):
//   „Fällt aus: …“ im Titel · „[flexibel]“, „[Routine …]“, „Schule – aus WebUntis“, „[Weg] …“, „[Danach] …“ in der Beschreibung
//   „Fahrt von X nach Y“ = fertige Verbindung aus der Fahrplan-App (Spezifikation A36)
export const WECKER_VOR_ABFAHRT = 12; // Minuten
export const TAGESENDE = 22 * 60;

export const min = t => { const [h, m] = t.split(':').map(Number); return h * 60 + m; };
export const hm = m => Math.floor(m / 60) + ':' + String(m % 60).padStart(2, '0');
export const dauer = m => m < 60 ? m + ' Min.' : Math.floor(m / 60) + ' Std.' + (m % 60 ? ' ' + m % 60 + ' Min.' : '');

const zeilen = text => String(text || '').split(/\r?\n|<br\s*\/?>/i).map(z => z.replace(/<[^>]+>/g, '').replace(/&nbsp;/g, ' ').replace(/&gt;/g, '>').replace(/&amp;/g, '&').trim()).filter(Boolean);
const istFahrt = t => /^fahrt von .+ nach .+/i.test(t.titel.trim());

function art(t) {
  if (/\[flexibel\]/i.test(t.text)) return 'flexibel';
  if (istFahrt(t)) return 'fahrt';
  if (/Schule – aus WebUntis/i.test(t.text) || t.farbe === '7') return 'schule';
  if (/\[Routine/i.test(t.text)) return 'routine';
  return 'termin';
}

/** „ab 7:13 · 47 Min · Notiz“ → { ab, wegzeit, notiz }, sonst null (übersprungen, kein Weg) */
export function leseWeg(s) {
  if (/^(übersprungen|kein weg|gleicher ort)/i.test(s)) return null;
  const r = { ab: null, wegzeit: 0, notiz: [] };
  for (const x of s.split('·').map(y => y.trim()).filter(Boolean)) {
    const ab = /^ab (\d{1,2}:\d{2})$/.exec(x), mi = /^(\d+)\s*Min\.?$/i.exec(x);
    if (ab) r.ab = min(ab[1]); else if (mi) r.wegzeit = +mi[1]; else r.notiz.push(x);
  }
  r.notiz = r.notiz.join(' · ');
  return r.ab === null && !r.wegzeit ? null : r;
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

function wegZeilen(t) {
  const r = [];
  for (const z of zeilen(t.text)) {
    const m = /^\[(Weg|Danach)\]\s*(.+)$/i.exec(z), w = m && leseWeg(m[2]);
    if (!w) continue;
    const hin = m[1].toLowerCase() === 'weg';
    const von = w.ab ?? (hin ? Math.max(0, t.von - w.wegzeit) : t.bis);
    const bis = w.wegzeit ? von + w.wegzeit : hin ? Math.max(von, t.von) : von;
    r.push({ art: w.ab === null ? 'weg' : 'abfahrt', von, bis, titel: hin ? 'Weg: ' + t.titel : 'Weg nach „' + t.titel + '“', sub: [w.notiz, w.wegzeit ? w.wegzeit + ' Min.' : ''].filter(Boolean).join(' · ') });
  }
  return r;
}

/** Alles für einen Tag: { zeilen: [{art, von, bis, titel, sub, wecker?, details?}], ganztags: [titel], flexibel: [titel] } */
export function tagesplan(termine, tag) {
  const plan = { zeilen: [], ganztags: [], flexibel: [] };
  for (const roh of termine) {
    if (/^fällt aus:/i.test(roh.titel)) continue;
    if (roh.ganztags) { if (roh.beginn.slice(0, 10) <= tag && tag < roh.ende.slice(0, 10)) plan.ganztags.push(roh.titel); continue; }
    if (roh.beginn.slice(0, 10) > tag || roh.ende <= tag + 'T00:00') continue;
    const t = { ...roh, von: roh.beginn.slice(0, 10) < tag ? 0 : min(roh.beginn.slice(11)), bis: roh.ende.slice(0, 10) > tag ? 1440 : min(roh.ende.slice(11)) };
    const a = art(t);
    if (a === 'flexibel') plan.flexibel.push(t.titel);
    else if (a === 'fahrt') plan.zeilen.push(fahrtZeile(t));
    else plan.zeilen.push({ art: a, von: t.von, bis: t.bis, titel: t.titel, sub: t.ort.split(',')[0] }, ...wegZeilen(t));
  }
  plan.zeilen.sort((a, b) => a.von - b.von || a.bis - b.bis);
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
