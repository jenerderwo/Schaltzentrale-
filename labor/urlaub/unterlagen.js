// Tickets, Buchungen und Notizen einer Reise. Sie stehen im Dokument der Reise als Liste „Unterlagen:“.
// Je Zeile „Name: https://…“ (Datei aus dem Drive oder Link) oder einfach Text (Notiz).
const kurz = s => String(s ?? '').replace(/\s+/g, ' ').trim();

export const UNTERLAGEN = 'Unterlagen';
export const istUnterlagen = name => /^(unterlagen|tickets?|reiseunterlagen)$/i.test(String(name).trim());
const sicher = s => { try { const u = new URL(s); return u.protocol === 'https:' || u.protocol === 'http:' ? u : null; } catch { return null; } };
export const ausDrive = u => /^(drive|docs)\.google\.com$/.test(u.hostname);

/** → { art: 'drive' | 'link' | 'notiz', name, url } */
export function leseUnterlage(text) {
  const m = /https?:\/\/\S+/i.exec(text), u = m && sicher(m[0]);
  if (!u) return { art: 'notiz', name: kurz(text), url: '' };
  const name = kurz(text.replace(m[0], ' ')).replace(/[\s:–-]+$/, '');
  return { art: ausDrive(u) ? 'drive' : 'link', name: name || (ausDrive(u) ? 'Datei' : u.hostname.replace(/^www\./, '')), url: u.href };
}
/** Eingabe aus dem Formular → Zeile fürs Dokument, oder '' wenn nichts da ist */
export function alsUnterlage({ text, name = '' }) {
  const e = leseUnterlage(text), n = kurz(name).replace(/[\s:]+$/, '').slice(0, 80);
  if (e.art === 'notiz') return [n, e.name].filter(Boolean).join(': ').replace(/:+$/, '');
  const eigen = kurz(text.replace(/https?:\/\/\S+/i, ' ')).replace(/[\s:–-]+$/, '').slice(0, 80);
  return `${n || eigen || e.name}: ${e.url}`;
}
/** Dateiname ohne Endung, Adresse ohne den Zusatz, den Google anhängt */
export const ausDatei = d => ({ name: kurz(d.titel.replace(/\.[a-z0-9]{2,5}$/i, '').replace(/:/g, ' ')) || 'Datei', text: d.url.replace(/[?&]usp=[^&]*$/, '') });
export const offeneUnterlagen = liste => (liste?.dinge || []).filter(d => !d.da).map(d => ({ ...d, ...leseUnterlage(d.text) }));
/** Wörter, mit denen im Drive gesucht wird: die Ortsnamen der Reise */
export const suchworte = s => [...new Set(kurz(s).split(/[^\p{L}\d]+/u).filter(x => x.length >= 3 && !/^\d+$/.test(x)))].slice(0, 3);
export const artName = d => /pdf/.test(d.art) ? 'PDF' : /^image\//.test(d.art) ? 'Bild' : /google-apps/.test(d.art) ? 'Google-Dokument' : 'Datei';
