// Was eine Änderung am bekannten Stand bewirkt. So zeigt die App sie sofort, noch bevor Google oder Todoist antworten.
// Stand:  { aufgaben, routinen, termine, tage: {datum: Tagesangabe}, standards: [Standardweg], hinweiseWeg: {key: Zeit} }
// Befehl: { uuid, art, ab, … } mit art:
//   neu {inhalt, notiz, dueString, faellig, serie} · erledigt {id} · verschieben {id, faellig}
//   faelltaus {termin} · weg {termin, zeile: 'Weg'|'Danach', angabe} mit termin = {id, beginn, kalender}
//   tag {datum, angabe} (nur die geänderten Felder) · routine {datum, key, erledigt, aufgabe} · oeffnen {id}
//   · standard {weg} · hinweisweg {key, um}
import { setzeZeile, stdKey } from './wege.js';

const beiTermin = (liste, t, f) => (liste || []).map(x => x.id === t.id && x.beginn === t.beginn ? f(x) : x);
export function anwenden(stand, befehle) {
  const s = { ...stand };
  for (const b of befehle) {
    if (b.art === 'neu' && !b.liste) s.aufgaben = [...s.aufgaben || [], { id: 'neu:' + b.uuid, inhalt: b.inhalt, notiz: b.notiz || '', faellig: b.faellig || '', serie: !!b.serie, wartet: true }];
    if (b.art === 'erledigt') { s.aufgaben = (s.aufgaben || []).filter(t => t.id !== b.id); s.routinen = (s.routinen || []).filter(t => t.id !== b.id); }
    if (b.art === 'verschieben') s.aufgaben = (s.aufgaben || []).map(t => t.id === b.id ? { ...t, faellig: b.faellig } : t);
    if (b.art === 'faelltaus') s.termine = beiTermin(s.termine, b.termin, t => ({ ...t, titel: 'Fällt aus: ' + t.titel }));
    if (b.art === 'weg') s.termine = beiTermin(s.termine, b.termin, t => ({ ...t, text: setzeZeile(t.text, b.zeile, b.angabe) }));
    if (b.art === 'tag') s.tage = { ...s.tage, [b.datum]: { ...s.tage?.[b.datum], ...b.angabe } };
    if (b.art === 'routine') {
      const alt = s.tage?.[b.datum] || {}, erledigt = (alt.erledigt || []).filter(k => k !== b.key);
      s.tage = { ...s.tage, [b.datum]: { ...alt, erledigt: b.erledigt ? [...erledigt, b.key] : erledigt, aufgaben: { ...alt.aufgaben, [b.key]: b.erledigt ? b.aufgabe : '' } } };
    }
    if (b.art === 'standard') s.standards = [...(s.standards || []).filter(x => stdKey(x) !== stdKey(b.weg)), b.weg];
    if (b.art === 'hinweisweg') s.hinweiseWeg = { ...s.hinweiseWeg, [b.key]: b.um };
  }
  return s;
}
