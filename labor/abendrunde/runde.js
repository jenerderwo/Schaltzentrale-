// Hier melden andere Experimente, ob sie abends etwas zu tun haben. Nur im Arbeitsspeicher, nichts wird abgelegt.
const angebote = new Map(), zuhoerer = new Set();
const sagen = () => { for (const tun of zuhoerer) tun(); };
/** was() → kurzer Text, was zu tun ist, oder '' wenn nichts. Gilt, bis die Karte des Experiments endet. */
export function biete(w, was) {
  angebote.set(w.id, was);
  w.ende.addEventListener('abort', () => { if (angebote.get(w.id) === was) { angebote.delete(w.id); sagen(); } });
  w.beiAenderung(sagen);
  sagen();
}
export const angebot = id => angebote.get(id)?.() || '';
export function beiAngebot(w, tun) {
  zuhoerer.add(tun);
  w.ende.addEventListener('abort', () => zuhoerer.delete(tun));
}
