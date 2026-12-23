// Rechnen mit Kalendertagen als Text 'JJJJ-MM-TT', unabhängig von Zeitzone und Zeitumstellung.
const ms = d => Date.UTC(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8, 10));
export const plusTage = (d, n) => new Date(ms(d) + n * 864e5).toISOString().slice(0, 10);
export const tageZwischen = (a, b) => Math.round((ms(b) - ms(a)) / 864e5);
export const wochentag = d => new Date(ms(d)).getUTCDay(); // 0 = Sonntag
export const deutsch = d => `${d.slice(8, 10)}.${d.slice(5, 7)}.${d.slice(0, 4)}`;
/** '02.11.2026' oder '2.11.' (Jahr aus ersatz) → 'JJJJ-MM-TT', sonst '' */
export function ausDeutsch(s, ersatz = '') {
  const m = /^\s*(\d{1,2})\.(\d{1,2})\.(\d{4})?\s*$/.exec(s || '');
  const jahr = m && (m[3] || ersatz.slice(0, 4));
  return jahr ? `${jahr}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}` : '';
}
export function vorWieLange(d, heute) {
  const n = tageZwischen(d, heute);
  if (n <= 0) return 'heute';
  if (n === 1) return 'gestern';
  if (n < 14) return `vor ${n} Tagen`;
  if (n < 60) return `vor ${Math.round(n / 7)} Wochen`;
  return n < 730 ? `vor ${Math.round(n / 30.4)} Monaten` : `vor ${Math.round(n / 365)} Jahren`;
}
