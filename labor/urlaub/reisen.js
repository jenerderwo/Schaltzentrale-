// Mehrere Reisen: welche steht an, und woraus entsteht die Packliste für eine neue? Ohne Darstellung, ohne Netz.
import { leseZeitraum, reisestand, tageBis, ziel } from './logik.js';

const NACHLAUF = 60; // Tage, die „30.12. bis 5.1.“ ohne Jahr nach dem Ende noch die vergangene Reise meint
const kurz = s => String(s ?? '').replace(/\s+/g, ' ').trim();

/** Wie leseZeitraum, versteht aber auch einen einzelnen Tag: „Tagesausflug am 3.8.2027“, „3.8.“ */
export function leseReisezeit(text, heute, nachlauf = 0) {
  const tag = /^(?:tagesausflug\s*)?(?:am\s+)?(\d{1,2}\.\s?\d{1,2}\.?(?:\s?\d{4})?)$/i.exec(kurz(text))?.[1];
  return leseZeitraum(tag ? `${tag} bis ${tag}` : text, heute, nachlauf);
}
/** Zeitraum aus den Zeilen vor der ersten Liste. Ohne Jahr zählt, wann das Dokument zuletzt geändert wurde: Sonst käme eine alte Reise jedes Jahr wieder. */
export function zeitAusKopf(kopf, geaendert, heute) {
  const bezug = geaendert > 1e12 ? new Date(geaendert).toLocaleDateString('sv-SE') : heute;
  return kopf.map(k => leseReisezeit(k, bezug, NACHLAUF)).find(Boolean) || null;
}
/** → { anstehend: nächste zuerst, ohne: zuletzt geänderte zuerst, vorbei: jüngste zuerst }, je [{ id, name, zeit }] */
export function ordneReisen(dokumente, zeitVon, heute) {
  const r = { anstehend: [], ohne: [], vorbei: [] };
  for (const d of dokumente) {
    const zeit = zeitVon(d.id), phase = reisestand(zeit, heute).phase;
    r[phase === 'offen' ? 'ohne' : phase === 'vorbei' ? 'vorbei' : 'anstehend'].push({ id: d.id, name: ziel(d.titel), zeit });
  }
  r.anstehend.sort((a, b) => a.zeit.von.localeCompare(b.zeit.von));
  r.vorbei.sort((a, b) => b.zeit.bis.localeCompare(a.zeit.bis));
  return r;
}
/** Die laufende Reise, sonst die nächste, sonst eine ohne Datum, sonst die letzte. */
export const standardReise = r => [...r.anstehend, ...r.ohne, ...r.vorbei][0]?.id || '';

/**
 * Vorlagen aus dem Dokument mit den Erkenntnissen: unter der Überschrift „Listen …“ je Überschrift ein Block mit „Name:“-Listen.
 * → [{ name, art: 'immer' | 'planung' | 'laenge' | 'extra', von, bis, plus: baut auf der kürzeren Länge auf, allein: gilt ohne „Immer“, listen: [{ name, dinge: [Text] }] }]
 */
export function deuteVorlagen(absaetze = []) {
  const bloecke = [];
  let an = false, liste = null;
  for (const a of absaetze) {
    const s = kurz(a.text), name = /zusätzlich:$/i.test(s) ? '' : /^([^:]{1,40}):$/.exec(s)?.[1];
    if (!s) continue;
    if (!name && a.titel) {
      if (/^(pack)?listen\b/i.test(s)) { an = true; continue; }
      if (/^immer$/i.test(s)) an = true;
      if (!an) continue;
      const m = /(\d+)\s*(?:bis|-|–)\s*(\d+)\s*(?:nächte|tage)/i.exec(s), ab = /ab\s+(\d+)\s*(?:nächten|tagen)/i.exec(s), tag = /tagesausfl|ohne übernachtung/i.test(s);
      bloecke.push({ name: s, art: /^immer$/i.test(s) ? 'immer' : /^planung/i.test(s) ? 'planung' : m || ab || tag ? 'laenge' : 'extra', allein: tag, von: +(m?.[1] || ab?.[1] || 0), bis: tag ? 0 : m ? +m[2] : Infinity, plus: false, listen: [] });
      liste = null;
      continue;
    }
    const b = bloecke.at(-1);
    if (!an || !b) continue;
    if (name) b.listen.push(liste = { name, dinge: [] });
    else if (!liste) { if (/zusätzlich/i.test(s)) b.plus = true; } // Erklärung unter der Überschrift
    else if (!a.durch) liste.dinge.push(s.replace(/^(?:[-•*☐]|\[ ?\])\s*/, ''));
  }
  return bloecke.filter(b => b.listen.length);
}
/** Für wen immer eine Liste da ist: die Namen unter „Immer“. So stehen keine Namen im Code. */
export const standardListen = bloecke => [...new Set(bloecke.filter(b => b.art === 'immer').flatMap(b => b.listen.map(l => l.name)))].filter(n => !/^gemeinsam$/i.test(n));
/** Fehlende davon leer voranstellen (fehlt: true, steht noch nicht im Dokument). Ein Dokument ganz ohne „Name:“ bleibt, wie es ist. */
export function ergaenzeListen(listen, namen) {
  if (listen[0]?.nr === -1) return listen; // Nummer -1: gedachte Liste
  return [...namen.filter(n => !listen.some(l => l.name.toLowerCase() === n.toLowerCase())).map(n => ({ name: n, roh: n + ':', nr: 0, dinge: [], fehlt: true })), ...listen];
}
export const listenName = s => kurz(String(s || '').replace(/:/g, ' ')).slice(0, 39).trim();
export const naechte = (von, bis) => von && bis ? tageBis(von, bis) : null;
/** Name der passenden Länge; unter der kürzesten die kürzeste, ohne Datum keine */
export function passendeLaenge(bloecke, n) {
  const l = bloecke.filter(b => b.art === 'laenge').sort((a, b) => a.von - b.von);
  return n === null || !l.length ? '' : (l.filter(b => b.von <= n && (!b.allein || n === 0)).at(-1) || l.find(b => !b.allein) || l[0]).name;
}
/** „Immer“, die gewählte Länge und die Extras zu einer Liste je Name zusammengelegt, nichts doppelt. */
export function ausVorlagen(bloecke, laenge, extras = []) {
  const allein = bloecke.some(b => b.allein && b.name === laenge); // zum Tagesausflug braucht es keine Zahnbürste
  const laengen = bloecke.filter(b => b.art === 'laenge' && b.allein === allein).sort((a, b) => a.von - b.von), teile = [];
  for (let i = laengen.findIndex(b => b.name === laenge); i >= 0; i--) { teile.unshift(laengen[i]); if (!laengen[i].plus) break; }
  const r = [];
  for (const b of [...bloecke.filter(b => b.art === 'immer' && !allein), ...teile, ...bloecke.filter(b => b.art === 'extra' && extras.includes(b.name))]) for (const l of b.listen) {
    let da = r.find(x => x.name.toLowerCase() === l.name.toLowerCase());
    if (!da) r.push(da = { name: l.name, dinge: [] });
    for (const text of l.dinge) if (!da.dinge.some(d => d.text.toLowerCase() === text.toLowerCase())) da.dinge.push({ text, mit: true });
  }
  return r;
}

// ---------- Erkenntnisse früherer Reisen ----------
const MONATSWOERTER = /^(januar|februar|märz|april|mai|juni|juli|august|september|oktober|november|dezember|urlaub|reise|ausflug|tagesausflug|wochenende)$/;
/** Ortsnamen ohne Endung, damit „Belgien“ auch in „belgische“ steckt */
const orte = s => kurz(s).toLowerCase().split(/[^a-zäöüß]+/).filter(x => x.length >= 4 && !MONATSWOERTER.test(x)).map(x => x.slice(0, Math.max(4, x.length - 2)));
/** Wörter aus der Beschreibung, die nichts über die Reise sagen (schon gekürzt) */
const FUELL = /^(eine|unse|wir|habe|soll|woll|werd|auch|dann|oder|nich|viel|viell|klei|klein|groß|schö|schön|paar|tage|nach|beim|dort|noch|sind|mehr|etwa|ohne|ganz|alle|über|zusam.*|gemeins.*|möch.*|könn.*)$/;
/** Zeilen vor der ersten Liste, die kein Datum sind: die Beschreibung der Reise */
export const beschreibung = (kopf, heute) => kopf.filter(k => !leseReisezeit(k, heute)).join(' ').slice(0, 300);
const SAISON = [[/winter|schnee|\bski|glatteis|frost/i, [11, 12, 1, 2, 3]], [/sommer|hitze|sonnenbrand|sonnencreme|mücken/i, [5, 6, 7, 8, 9]], [/weihnacht|silvester/i, [12, 1]]];
function monate({ von, bis }) {
  const r = [];
  for (let j = +von.slice(0, 4), m = +von.slice(5, 7); r.length < 12 && (j < +bis.slice(0, 4) || (j === +bis.slice(0, 4) && m <= +bis.slice(5, 7))); m === 12 ? (m = 1, j++) : m++) r.push(m);
  return r;
}
/**
 * Was gilt für diese Reise? liste: [{ text, reise }], ziel: { ort, zeit: { von, bis } oder null, was: Beschreibung der Reise } → { passt, weitere }
 * Im Zweifel passt es: Aussortiert wird nur, was erkennbar an einen anderen Ort, eine andere Jahreszeit oder Dauer gebunden ist.
 */
export function relevant(liste, { ort, zeit, was = '' }) {
  const hier = orte(ort), worte = orte(was).filter(x => !FUELL.test(x)), passt = [], weitere = [];
  for (const e of liste) {
    const t = e.text.toLowerCase(), dort = hier.some(o => t.includes(o) || e.reise.toLowerCase().includes(o)), thema = worte.some(o => t.includes(o)), immer = /\b(immer|jedes mal)\b/.test(t), tag = zeit && zeit.von === zeit.bis;
    const fremd = !dort && orte(e.reise).some(o => t.includes(o));
    const jahreszeit = !!zeit && SAISON.some(([re, m]) => re.test(t) && !monate(zeit).some(x => m.includes(x)));
    const dauer = !!zeit && (tag ? /unterkunft|ferienwohnung|hotel|bettwäsche|übernacht|nächte/.test(t) : /tagesausfl/.test(t));
    (immer || thema || !(fremd || jahreszeit || dauer) ? passt : weitere).push({ ...e, rang: dort || thema ? 0 : immer ? 1 : 2 });
  }
  return { passt: passt.sort((a, b) => a.rang - b.rang), weitere };
}
