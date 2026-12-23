// Leimuhr: Zeiten für Zwingen und Trocknen. Zeitpunkte in Millisekunden, Dauern in Minuten.
// Startwerte sind Richtwerte und in der App änderbar. Das Etikett gilt.
export const VORLAGEN = [
  { id: 'titebond', name: 'Titebond Original', stufen: [['Zwingen ab', 60], ['Belastbar', 1440]] },
  { id: 'warmleim', name: 'Haut- und Knochenleim', stufen: [['Zwingen ab', 720], ['Belastbar', 1440]] },
  { id: 'fischleim', name: 'Fischleim', stufen: [['Zwingen ab', 720], ['Belastbar', 1440]] },
  { id: 'epoxid', name: 'Epoxid, langsam', stufen: [['Zwingen ab', 1440], ['Belastbar', 4320]] },
  { id: 'lack', name: 'Lack, bis zur nächsten Schicht', stufen: [['Nächste Schicht', 120]] },
  { id: 'schellack', name: 'Schellack, nächster Durchgang', stufen: [['Nächster Durchgang', 60]] }
];

/** „45“, „45 min“, „1,5 h“, „2 Std“, „1:30“, „1 h 20“, „2 Tage“ → Minuten, sonst null */
export function minuten(text) {
  const t = String(text ?? '').trim().toLowerCase().replace(/,/g, '.');
  let m, n = null;
  if ((m = /^(\d+) tage? (\d{1,2}) std\.?$/.exec(t))) n = +m[1] * 1440 + +m[2] * 60;
  else if ((m = /^(\d{1,3}):([0-5]\d)(?: ?(?:h|std\.?))?$/.exec(t))) n = +m[1] * 60 + +m[2];
  else if ((m = /^(\d+) ?(?:h|std\.?|stunden?) ?(\d{1,2}) ?(?:m|min\.?|minuten)?$/.exec(t))) n = +m[1] * 60 + +m[2];
  else if ((m = /^(\d*\.?\d+) ?(m|min\.?|minuten?|h|std\.?|stunden?|t|tage?n?)?$/.exec(t))) n = +m[1] * (/^(h|st)/.test(m[2] || '') ? 60 : /^t/.test(m[2] || '') ? 1440 : 1);
  return n >= 1 && n <= 43200 ? Math.round(n) : null;
}
export function dauerText(min) {
  const n = Math.max(0, Math.round(min)), t = Math.floor(n / 1440), h = Math.floor(n % 1440 / 60), m = n % 60;
  if (t) return `${t} ${t === 1 ? 'Tag' : 'Tage'}${h ? ` ${h} Std.` : ''}`;
  return h ? `${h} Std.${m ? ` ${m} Min.` : ''}` : `${m} Min.`;
}
/** Uhr starten: eine Stufe nach der anderen, jede zählt ab dem Leimen */
export const starte = (id, was, stufen, jetzt) => ({ id, was: was.trim(), start: jetzt, stufen: stufen.map(([name, min]) => ({ name, ende: jetzt + min * 60000 })), gesehen: 0 });
/** Stand einer Uhr: die erste noch nicht abgehakte Stufe und ob sie erreicht ist */
export function lage(u, jetzt) {
  const s = u.stufen[u.gesehen];
  if (!s) return { fertig: true, anteil: 1 };
  const von = u.gesehen ? u.stufen[u.gesehen - 1].ende : u.start;
  return { fertig: false, stufe: s, erreicht: jetzt >= s.ende, rest: (s.ende - jetzt) / 60000, anteil: Math.min(1, Math.max(0, (jetzt - von) / Math.max(1, s.ende - von))), letzte: u.gesehen === u.stufen.length - 1 };
}
export const restText = l => l.erreicht ? (l.rest > -1 ? 'jetzt' : `seit ${dauerText(-l.rest)}`) : l.rest < 1 ? 'gleich' : `noch ${dauerText(Math.ceil(l.rest))}`;
/** Uhren, die etwas verlangen, zuerst; danach nach Ende */
export const sortiert = (uhren, jetzt) => uhren.filter(u => !lage(u, jetzt).fertig).sort((a, b) => lage(a, jetzt).stufe.ende - lage(b, jetzt).stufe.ende);
const p2 = n => String(n).padStart(2, '0');
/** „16:40“, „morgen 9:05“ oder „Sa 9:05“ in der Zeitzone des Geräts */
export function uhrText(ms, jetzt) {
  const d = new Date(ms), h = new Date(jetzt), tage = Math.round((new Date(d.getFullYear(), d.getMonth(), d.getDate()) - new Date(h.getFullYear(), h.getMonth(), h.getDate())) / 864e5);
  const zeit = d.getHours() + ':' + p2(d.getMinutes());
  return tage === 0 ? zeit : tage === 1 ? 'morgen ' + zeit : ['So', 'Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa'][d.getDay()] + (Math.abs(tage) > 6 ? ` ${d.getDate()}.${d.getMonth() + 1}.` : '') + ' ' + zeit;
}
/** Zeitpunkt für Todoist, auf die nächste volle Minute gerundet */
export function faellig(ms) {
  const d = new Date(Math.ceil(ms / 60000) * 60000);
  return `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}T${p2(d.getHours())}:${p2(d.getMinutes())}`;
}
export const brauchbar = u => !!(u && typeof u.id === 'string' && typeof u.was === 'string' && Array.isArray(u.stufen) && u.stufen.every(s => Number.isFinite(s?.ende) && typeof s.name === 'string') && Number.isFinite(u.start) && Number.isInteger(u.gesehen));
