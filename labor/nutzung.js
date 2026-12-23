// Wie oft wird ein Experiment benutzt, und was hält David davon? Reine Texte aus Zahlen.
const tage = (von, bis) => Math.round((Date.parse(bis) - Date.parse(von)) / 864e5);
const wann = n => n <= 0 ? 'heute' : n === 1 ? 'gestern' : `vor ${n} Tagen`;
export function nutzungText(n, heute) {
  if (!n?.mal) return 'Noch nie geöffnet.';
  return `${n.mal === 1 ? 'Einmal' : n.mal + '-mal'} geöffnet, zuletzt ${wann(tage(n.zuletzt, heute))}.`;
}
/** Text zum Einfügen im Chat: erst, wozu es eine Notiz gibt, dann der Rest */
export function bewertungText(liste, heute) {
  const zeile = x => `- ${x.name} (${x.an ? 'an' : 'aus'}): ${x.notiz ? `„${x.notiz}“ ` : ''}${nutzungText(x.nutzung, heute)}`;
  const mit = liste.filter(x => x.notiz), ohne = liste.filter(x => !x.notiz && (x.an || x.nutzung?.mal)), nie = liste.filter(x => !x.notiz && !x.an && !x.nutzung?.mal);
  return [`Labor der Schaltzentrale, Stand ${heute.split('-').reverse().join('.')}`,
    mit.length && 'Mit Notiz:\n' + mit.map(zeile).join('\n'), ohne.length && 'Ohne Notiz:\n' + ohne.map(zeile).join('\n'),
    nie.length && 'Nie ausprobiert: ' + nie.map(x => x.name).join(', ')].filter(Boolean).join('\n\n');
}
