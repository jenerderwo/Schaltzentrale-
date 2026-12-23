// Verkaufen-Vorrat. Speicher bleibt Todoist, Projekt „Listen“, Abschnitt „Verkaufen“ (Spezifikation I2).
// Schreibweise der Beschreibung (von David so angelegt, hier nur ergänzt um „Mindestens“):
//   - Fotos: <Drive-Ordner> (oder „auf dem Handy“)
//   - Letzter Preis: 40 € VB
//   - Mindestens: 30 €
//   - Online: 02.11.–30.11.2026 (Kleinanzeigen), dann abgelaufen      oder     - Online: seit 02.11.2026 (Kleinanzeigen)
//   - Anzeigentext:
//     Text bis zum Ende
// Unbekannte und unlesbare Zeilen bleiben beim Schreiben erhalten, unveränderte Angaben behalten ihren Wortlaut.
import { leseEuro, euro } from './geld.js';
import { ausDeutsch, deutsch, plusTage, tageZwischen } from './tage.js';

export const LAUFZEIT = 60;       // Tage, die eine private Anzeige bei Kleinanzeigen läuft (Stand Dezember 2024)
export const VERLAENGERN_AB = 8;  // so viele Tage vor Ablauf ist Verlängern möglich (kostenlos außer Autos und Immobilien)
export const PREISPAUSE = 14;     // so lange bleibt ein Preis unangetastet
export const VB_FAKTOR = 0.85;    // Annahme: „VB“ bringt im Schnitt 85 % des genannten Preises

const LESE = {
  'Letzter Preis': s => { const preis = leseEuro(s); return preis === null ? null : { preis, vb: /\bVB\b/.test(s) }; },
  Mindestens: s => { const mindestens = leseEuro(s); return mindestens === null ? null : { mindestens }; },
  Online: s => { const o = online(s); return o && { online: o }; }
};
const FELD = /^\s*-\s*(Fotos|Letzter Preis|Mindestens|Online|Anzeigentext):\s*(.*)$/;
function online(s) {
  const wo = /\(([^)]+)\)/.exec(s)?.[1] || '';
  let m = /(\d{1,2}\.\d{1,2}\.(?:\d{4})?)\s*[–-]\s*(\d{1,2}\.\d{1,2}\.\d{4})/.exec(s);
  if (m) {
    const bis = ausDeutsch(m[2]);
    let von = ausDeutsch(m[1], bis);
    if (von > bis) von = (+von.slice(0, 4) - 1) + von.slice(4); // „20.12.–10.01.2027“
    return { von, bis, wo };
  }
  m = /(\d{1,2}\.\d{1,2}\.\d{4})/.exec(s);
  return m ? { von: ausDeutsch(m[1]), bis: '', wo } : null;
}
export function leseArtikel(e) {
  const a = { id: e.id, name: e.inhalt.trim(), fotos: '', preis: null, vb: false, mindestens: null, online: null, anzeige: '', rest: [], wortlaut: {}, seit: e.seit || '', wartet: !!e.wartet };
  const zeilen = String(e.text || '').split('\n');
  for (let i = 0; i < zeilen.length; i++) {
    const m = FELD.exec(zeilen[i]);
    if (!m) { if (zeilen[i].trim()) a.rest.push(zeilen[i]); continue; }
    const [, feld, w] = m;
    if (feld === 'Fotos') a.fotos = w.trim();
    if (LESE[feld]) { const wert = LESE[feld](w); if (wert) { Object.assign(a, wert); a.wortlaut[feld] = w.trim(); } else a.rest.push(zeilen[i]); }
    if (feld === 'Anzeigentext') { a.anzeige = [w, ...zeilen.slice(i + 1).map(z => z.replace(/^ {2}/, ''))].join('\n').trim(); break; }
  }
  return a;
}
export function schreibeArtikel(a) {
  const o = a.online;
  const zeile = (feld, neu) => {
    const alt = a.wortlaut?.[feld], wert = alt && LESE[feld](alt);
    return `- ${feld}: ` + (wert && Object.keys(wert).every(k => JSON.stringify(wert[k]) === JSON.stringify(a[k])) ? alt : neu);
  };
  return {
    inhalt: a.name,
    text: [
      ...a.rest,
      a.fotos && '- Fotos: ' + a.fotos,
      a.preis !== null && zeile('Letzter Preis', euro(a.preis) + (a.vb ? ' VB' : '')),
      a.mindestens !== null && zeile('Mindestens', euro(a.mindestens)),
      o && zeile('Online', (o.bis ? `${deutsch(o.von)}–${deutsch(o.bis)}` : 'seit ' + deutsch(o.von)) + (o.wo ? ` (${o.wo})` : '') + (o.bis ? ', dann abgelaufen' : '')),
      a.anzeige && '- Anzeigentext:\n' + a.anzeige.split('\n').map(z => '  ' + z).join('\n')
    ].filter(Boolean).join('\n')
  };
}

/** 'online' | 'abgelaufen' (war online) | 'bereit' (kann sofort rein) | 'entwurf' (es fehlt etwas) */
export function zustand(a, heute) {
  if (a.online) return a.online.bis ? (a.online.bis < heute ? 'abgelaufen' : 'online') : tageZwischen(a.online.von, heute) >= LAUFZEIT ? 'abgelaufen' : 'online';
  return fehlt(a).length ? 'entwurf' : 'bereit';
}
export const fehlt = a => [!a.fotos && 'Fotos', a.preis === null && 'Preis', !a.anzeige && 'Anzeigentext'].filter(Boolean);

/** Runde, übliche Preise: unter 20 auf 1, unter 100 auf 5, sonst auf 10 Euro abgerundet. */
export const glatt = n => { const s = n < 20 ? 1 : n < 100 ? 5 : 10; return Math.max(1, Math.floor(n / s) * s); };
/** Vorschlag, wenn eine Anzeige zwei Wochen ohne Verkauf steht: 10 % weniger, nie unter „Mindestens“. gesenkt: Tag der letzten Senkung */
export function preisSenken(a, heute, gesenkt = '') {
  if (a.preis === null || !a.online || tageZwischen(gesenkt > a.online.von ? gesenkt : a.online.von, heute) < PREISPAUSE) return null;
  const neu = Math.max(glatt(a.preis * 0.9), a.mindestens ?? 0);
  return neu < a.preis ? neu : null;
}

/** „Heute was verkaufen?“ – genau ein Vorschlag mit Begründung, am wenigsten Aufwand zuerst, dann der höhere Preis. */
export function heuteVerkaufen(artikel, heute, nicht = []) {
  const RANG = { abgelaufen: 0, bereit: 0, entwurf: 1 };
  const l = artikel.filter(a => !a.wartet && !nicht.includes(a.id)).map(a => ({ a, z: zustand(a, heute), f: fehlt(a) })).filter(x => x.z !== 'online')
    .sort((x, y) => RANG[x.z] - RANG[y.z] || x.f.length - y.f.length || (y.a.preis ?? 0) - (x.a.preis ?? 0));
  if (!l.length) return null;
  const { a, z, f } = l[0];
  return { artikel: a, zustand: z, fehlt: f, grund: z === 'abgelaufen' ? (f.length ? 'War schon online, es fehlt nur: ' + f.join(', ') : 'War schon online, alles ist da') : f.length ? 'Es fehlt noch: ' + f.join(', ') : 'Alles ist fertig, nur noch einstellen' };
}
export const erloes = a => a.preis === null ? 0 : Math.floor(a.preis * (a.vb ? VB_FAKTOR : 1));

/** Welche Verkäufe würden einen Wunsch bezahlen? So wenige Artikel wie möglich, dann so knapp wie möglich. */
export function bezahltDurch(preis, artikel) {
  const l = artikel.filter(a => erloes(a) > 0).sort((a, b) => erloes(b) - erloes(a)).slice(0, 14);
  if (!preis) return null;
  let bestes = null;
  for (let maske = 1; maske < 1 << l.length; maske++) {
    const teil = l.filter((_, i) => maske >> i & 1);
    if (bestes && teil.length > bestes.artikel.length) continue;
    const summe = teil.reduce((n, a) => n + erloes(a), 0);
    if (summe >= preis && (!bestes || teil.length < bestes.artikel.length || summe < bestes.summe)) bestes = { artikel: teil, summe };
  }
  return bestes;
}

/** Anzeigentext aus ein paar Angaben. Leere Angaben fallen weg, erfunden wird nichts. */
export function anzeigentext({ name, zustand: z, details, grund, versand, abholung }) {
  const satz = s => { const t = String(s || '').trim(); return t && (/[.!?]$/.test(t) ? t : t + '.'); };
  return [
    `Verkaufe ${name.trim()}${z ? `, Zustand: ${z.trim()}` : ''}.`,
    satz(details), grund && 'Verkaufsgrund: ' + satz(grund),
    versand && abholung ? `Abholung in ${abholung.trim()} oder Versand möglich.` : versand ? 'Versand möglich.' : abholung ? `Nur Abholung in ${abholung.trim()}.` : '',
    'Privatverkauf, keine Garantie, keine Rücknahme.'
  ].filter(Boolean).join('\n');
}
/** Online stellen, ablaufen lassen und Preis ändern */
export const eingestellt = (a, heute, wo = 'Kleinanzeigen') => ({ ...a, online: { von: heute, bis: '', wo } });
export const beendet = (a, heute) => ({ ...a, online: { ...a.online, bis: heute < a.online.von ? a.online.von : heute } });
export const ablauf = a => a.online ? a.online.bis || plusTage(a.online.von, LAUFZEIT) : '';
/** Tage bis zum Ablauf, wenn jetzt verlängert werden kann, sonst null */
export function verlaengerbar(a, heute) {
  if (!a.online || a.online.bis || zustand(a, heute) !== 'online') return null;
  const rest = tageZwischen(heute, ablauf(a));
  return rest <= VERLAENGERN_AB ? rest : null;
}
