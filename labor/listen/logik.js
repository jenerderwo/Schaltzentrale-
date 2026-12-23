// Wunschliste und Verkaufen-Vorrat: reine Rechnung, aufgeteilt nach Thema.
export * from './geld.js';
export * from './tage.js';
export * from './wuensche.js';
export * from './verkaufen.js';
export * from './teilen.js';

/** Änderungen, die noch nicht in Todoist stehen, schon anzeigen. Eintrag: { id, liste: 'wunsch'|'verkauf', inhalt, text, seit } */
export function mitWartenden(eintraege, warten, heute) {
  let r = [...eintraege];
  for (const b of warten) {
    if (b.art === 'neu' && !r.some(e => e.id === 'neu:' + b.uuid)) r.push({ id: 'neu:' + b.uuid, liste: b.liste, inhalt: b.inhalt, text: b.text || '', seit: heute, wartet: true });
    if (b.art === 'aendern') r = r.map(e => e.id === b.id ? { ...e, inhalt: b.inhalt, text: b.text } : e);
    if (b.art === 'erledigt') r = r.filter(e => e.id !== b.id);
  }
  return r;
}
