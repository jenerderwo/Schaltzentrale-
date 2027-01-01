// Vorbereitungen einer Reise. Sie stehen im Dokument der Reise als Liste „Planung:“, je Zeile „Ticket buchen (bis 12.3.2027, Mia)“.
import { reisestand, tageBis } from './logik.js';

export const PLANUNG = 'Planung';
export const istPlanung = name => /^(planung|vorbereitung(en)?)$/i.test(String(name).trim());

/** „Ticket buchen (bis 12.3., Mia)“ → { was, bis, wer }. Eine andere Klammer gehört zum Text. Ohne Jahr: der nächste solche Tag, bis zu 60 Tage zurück. */
export function leseZeile(text, namen, heute) {
  const m = /^(.+?)\s*\(([^()]+)\)$/.exec(text), leer = { was: text, bis: '', wer: '' };
  if (!m) return leer;
  const r = { was: m[1], bis: '', wer: '' };
  for (const teil of m[2].split(',').map(t => t.trim())) {
    const d = /^bis\s+(\d{1,2})\.\s?(\d{1,2})\.?\s?(\d{4})?$/i.exec(teil), wer = namen.find(n => n.toLowerCase() === teil.toLowerCase());
    if (wer) { r.wer = wer; continue; }
    if (!d) return leer;
    const am = j => `${j}-${d[2].padStart(2, '0')}-${d[1].padStart(2, '0')}`, jahr = +heute.slice(0, 4);
    r.bis = d[3] ? am(d[3]) : [jahr - 1, jahr, jahr + 1].map(am).find(x => tageBis(heute, x) >= -60);
    const echt = new Date(r.bis + 'T00:00Z');
    if (isNaN(echt) || echt.toISOString().slice(0, 10) !== r.bis) return leer;
  }
  return r;
}
export function alsZeile({ was, bis, wer }) {
  const k = [bis && `bis ${+bis.slice(8, 10)}.${+bis.slice(5, 7)}.${bis.slice(0, 4)}`, wer].filter(Boolean).join(', ');
  return was + (k ? ` (${k})` : '');
}
/** Punkte für die Anzeige: Offenes nach Datum, ohne Datum danach. Eine durchgestrichene Zeile, die es geändert noch einmal gibt, fällt weg. */
export function punkte(liste, namen, heute) {
  const alle = (liste?.dinge || []).map((d, i) => ({ ...d, ...leseZeile(d.text, namen, heute), i })), gleich = (a, b) => a.was.toLowerCase() === b.was.toLowerCase();
  const r = alle.filter(a => !a.da || !alle.some(b => b !== a && gleich(a, b) && (!b.da || b.i > a.i)));
  return { offen: r.filter(x => !x.da).sort((a, b) => (a.bis || '9').localeCompare(b.bis || '9') || a.i - b.i), fertig: r.filter(x => x.da) };
}
/** Übliche Punkte aus dem Vorlagenblock „Planung“: eigene Liste für Tagesausflüge */
export function planVorlage(bloecke, tagesausflug) {
  const l = bloecke.filter(b => b.art === 'planung').flatMap(b => b.listen), tag = l.find(x => /tagesausfl/i.test(x.name));
  return (tagesausflug && tag ? tag : l.find(x => x !== tag))?.dinge || [];
}
/** Womit die Seite beginnt: mehr als eine Woche vorher und noch nichts eingepackt heißt planen. */
export function ersteAnsicht(zeit, heute, offenePunkte, eingepackt) {
  const r = reisestand(zeit, heute);
  return offenePunkte && !eingepackt && (r.phase === 'offen' || (r.phase === 'vorher' && r.tage > 7)) ? 'planen' : 'packen';
}
