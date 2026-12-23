// Feste Prüfregeln für heute und morgen. Reine Rechnung, Datum und Uhrzeit kommen von außen.
import { dauer, hm, leseFahrt, tagesplan, tagestermine } from '../../logik/tag.js';
import { eingetragen, min, ortVon, standardFuer, wegeDesTages } from '../../logik/wege.js';

export const UMSTIEG_MIN = 3;        // so viele Minuten braucht ein Umstieg mindestens
export const AUFBRUCH_MIN = 3;       // so viele Minuten nach einem Termin schafft man die Abfahrt
export const NACHT_MIN = 8 * 60;
export const FRUEHER_AB = 45;
export const ESSEN_AB = 8 * 60;      // so lange ohne Lücke gilt der Tag als dicht
export const LUECKE = 20;
export const VERALTET_AB = 3 * 60;
export const ABENDS = 15 * 60;       // ab dann lohnt der Blick auf morgen

// app: Das zeigt „Heute“ schon selbst, die Karte wiederholt es nicht.
export const REGELN = [
  { id: 'spaet', name: 'Mit dem Weg kommst du zu spät', schwere: 3, app: true },
  { id: 'aufbruch', name: 'Abfahrt, bevor der vorige Termin zu Ende ist, oder gleich danach', schwere: 3 },
  { id: 'fahrt', name: 'Eine geteilte Fahrt passt nicht zum Termin', schwere: 3 },
  { id: 'fahrtweg', name: 'Der Termin fällt aus, die Fahrt steht noch', schwere: 2 },
  { id: 'umstieg', name: 'Sehr knapper Umstieg in einer geteilten Fahrt', schwere: 2 },
  { id: 'termine', name: 'Zwei Termine gleichzeitig', schwere: 3 },
  { id: 'doppelt', name: 'Derselbe Termin steht zweimal da', schwere: 1 },
  { id: 'wecker', name: 'Morgen früh ein Termin, aber keine Weckzeit', schwere: 2 },
  { id: 'frueher', name: 'Die Weckzeit ist morgen deutlich früher', schwere: 2 },
  { id: 'nacht', name: 'Kurze Nacht', schwere: 2 },
  { id: 'aufgabe', name: 'Eine Erinnerung fällt mitten in einen Termin', schwere: 1 },
  { id: 'dicht', name: 'Langer Tag ohne Lücke zum Essen', schwere: 1 },
  { id: 'ort', name: 'Beim Termin fehlt der Ort', schwere: 1 },
  { id: 'veraltet', name: 'Die Daten sind alt', schwere: 2 }
];
const FEST = ['termin', 'schule', 'routine'];
const FAELLT_AUS = /^fällt aus:\s*/i;

/** Regeln für einen Tag. ab: Minute, vor der alles vorbei ist (morgen: 0). → [{ regel, text, um, bis }] */
export function pruefeTag(daten, tag, ab = 0) {
  const { termine = [], tage = {}, standards = [], orte = [], aufgaben = [] } = daten, r = [];
  const melde = (regel, bis, key, text) => { if (bis > ab) r.push({ regel, bis, key: `${regel}|${tag}|${key}`, text }); };
  const liste = tagestermine(termine, tag), feste = liste.filter(t => FEST.includes(t.art)), fahrten = liste.filter(t => t.art === 'fahrt');
  const info = tage[tag] || {}, wege = wegeDesTages(liste, info, orte);
  const plan = tagesplan(termine, tag, { tag: info, standards, orte });

  for (const z of plan.zeilen.filter(z => z.zuSpaet)) melde('spaet', z.zuSpaet.von, z.weg, `${z.titel}: Du bist erst um ${hm(z.bis)} da, „${z.zuSpaet.titel}“ beginnt um ${hm(z.zuSpaet.von)}.`);

  for (const w of wege) {
    const a = eingetragen(w);
    if (!a?.abfahrt || !w.herkunft) continue;
    const luft = min(a.abfahrt) - w.herkunft.bis, weg = `${w.von} → ${w.nach}`;
    if (luft < 0) melde('aufbruch', w.herkunft.bis, w.speicher.key + w.art, `${weg}: Abfahrt um ${hm(min(a.abfahrt))}, aber „${w.herkunft.titel}“ geht bis ${hm(w.herkunft.bis)}.`);
    else if (luft < AUFBRUCH_MIN) melde('aufbruch', min(a.abfahrt), w.speicher.key + w.art, `${weg}: Zwischen „${w.herkunft.titel}“ und der Abfahrt um ${hm(min(a.abfahrt))} ${luft === 0 ? 'liegt keine Minute' : luft === 1 ? 'liegt nur 1 Minute' : `liegen nur ${luft} Minuten`}.`);
  }

  for (const f of fahrten) {
    const waehrend = feste.find(t => t.von < f.von && f.von < t.bis);
    if (waehrend) melde('fahrt', f.von, f.key, `„${f.titel}“ beginnt um ${hm(f.von)}, aber „${waehrend.titel}“ geht bis ${hm(waehrend.bis)}.`);
    const verpasst = feste.find(t => t.von >= f.von && t.von < f.bis);
    if (verpasst) melde('fahrt', verpasst.von, f.key + '|an', `„${f.titel}“ kommt um ${hm(f.bis)} an, „${verpasst.titel}“ beginnt schon um ${hm(verpasst.von)}.`);
    const andere = fahrten.find(x => x !== f && x.von >= f.von && x.von < f.bis && (x.von > f.von || x.key > f.key));
    if (andere) melde('fahrt', andere.von, f.key + '|2', `Zwei Fahrten überschneiden sich: „${f.titel}“ (${hm(f.von)}) und „${andere.titel}“ (${hm(andere.von)}).`);
    // Nur melden, wenn die Fahrt zu keinem anderen Termin gehören kann.
    const bald = t => t.von >= f.bis && t.von - f.bis <= 120;
    const ausfall = tagestermine(termine.filter(t => FAELLT_AUS.test(t.titel)).map(t => ({ ...t, titel: t.titel.replace(FAELLT_AUS, '') })), tag).find(bald);
    if (ausfall && !feste.some(bald)) melde('fahrtweg', f.von, f.key, `„${ausfall.titel}“ fällt aus, aber „${f.titel}“ um ${hm(f.von)} steht noch im Kalender.`);
    const teile = leseFahrt(f.text);
    teile.slice(1).forEach((x, i) => {
      const vor = teile[i], luft = x.ab - vor.an;
      if (vor.linie !== 'Fußweg' && x.linie !== 'Fußweg' && luft < UMSTIEG_MIN) melde('umstieg', x.ab, f.key + x.ab, `Umstieg ${x.von}: ${luft < 1 ? 'Du hast keine Minute' : luft === 1 ? 'Du hast nur 1 Minute' : `Du hast nur ${luft} Minuten`} für ${x.linie} um ${hm(x.ab)}.`);
    });
  }

  feste.forEach((a, i) => feste.slice(i + 1).forEach(b => {
    if (b.von >= a.bis || a.von >= b.bis || (a.art === 'schule' && b.art === 'schule')) return;
    if (a.titel.trim().toLowerCase() === b.titel.trim().toLowerCase()) melde('doppelt', a.bis, a.key + b.key, `„${a.titel}“ steht um ${hm(a.von)}${b.von === a.von ? '' : ' und ' + hm(b.von)} zweimal im Kalender.`);
    else melde('termine', Math.min(a.bis, b.bis), a.key + b.key, `„${a.titel}“ (${hm(a.von)}–${hm(a.bis)}) und „${b.titel}“ (${hm(b.von)}–${hm(b.bis)}) überschneiden sich.`);
  }));

  for (const a of aufgaben.filter(a => a.faellig?.slice(0, 10) === tag && a.faellig.length > 10)) {
    const um = min(a.faellig.slice(11, 16)), t = feste.find(t => t.art !== 'routine' && t.von < um && um < t.bis);
    if (t) melde('aufgabe', um, a.id + a.faellig, `„${a.inhalt}“ erinnert dich um ${hm(um)}, mitten in „${t.titel}“ (bis ${hm(t.bis)}).`);
  }

  for (const w of wege) if (w.ziel?.art === 'termin' && !w.ziel.ort && w.nach === w.ziel.titel.trim() && !eingetragen(w) && !standardFuer(w, standards)) melde('ort', w.ziel.von, w.ziel.key, `Bei „${w.ziel.titel}“ (${hm(w.ziel.von)}) steht kein Ort. Ohne ihn gibt es keinen Weg dorthin.`);

  // Längste Strecke ohne Lücke, Wege eingerechnet
  let anfang = null, ende = null;
  const strecken = [];
  for (const z of plan.zeilen.filter(z => z.bis > z.von)) {
    if (ende === null || z.von - ende >= LUECKE) { if (ende !== null) strecken.push([anfang, ende]); anfang = z.von; ende = z.bis; } else ende = Math.max(ende, z.bis);
  }
  if (ende !== null) strecken.push([anfang, ende]);
  for (const [von, bis] of strecken) if (bis - von >= ESSEN_AB) melde('dicht', bis, String(von), `Von ${hm(von)} bis ${hm(bis)} gibt es keine Lücke ab ${LUECKE} Minuten. Nimm dir etwas zu essen mit.`);
  return r;
}

/** Regeln, die beide Tage brauchen: Wecker und Nacht */
export function pruefeNacht(daten, heute, morgen, jetzt) {
  const { termine = [], tage = {}, standards = [], orte = [] } = daten, r = [];
  const planVon = tag => tagesplan(termine, tag, { tag: tage[tag], standards, orte });
  const h = planVon(heute), m = planVon(morgen), weck = p => p.zeilen.find(z => z.wecker !== undefined)?.wecker;
  const wH = weck(h), wM = weck(m), melde = (regel, text) => r.push({ regel, bis: 1440, key: `${regel}|${morgen}`, text });
  if (jetzt < ABENDS) return r;
  const erster = tagestermine(termine, morgen).find(t => t.art === 'termin' || t.art === 'schule');
  if (wM === undefined && erster && erster.von < 720 && ortVon(erster, orte) !== (tage[morgen]?.start || 'Zuhause')) {
    const los = m.zeilen.find(z => z.art === 'weg' && z.von < erster.von);
    melde('wecker', `Morgen ${los ? `gehst du etwa um ${hm(los.von)} los` : `beginnt „${erster.titel}“ um ${hm(erster.von)}`}. Eine Weckzeit gibt es erst, wenn du bei „Wege klären“ eine Abfahrt einträgst.`);
  }
  if (wM !== undefined && wH !== undefined && wH - wM >= FRUEHER_AB) melde('frueher', `Die Weckzeit ist morgen ${hm(wM)}, ${dauer(wH - wM)} früher als heute.`);
  const schluss = Math.max(0, ...h.zeilen.map(z => z.bis));
  if (wM !== undefined && schluss && 1440 - schluss + wM < NACHT_MIN) melde('nacht', `Du bist heute bis ${schluss >= 1440 ? 'nach Mitternacht' : hm(schluss)} unterwegs, morgen ist die Weckzeit ${hm(wM)}. Dir bleiben nur ${dauer(1440 - schluss + wM)} dazwischen.`);
  return r;
}

/** Für die Karte: nur Wichtiges, nichts, was „Heute“ schon selbst zeigt, und morgen erst ab dem Nachmittag. */
export const fuerKarte = (funde, jetzt) => funde.filter(x => x.schwere > 1 && !x.app && (x.tag === 'heute' || jetzt >= ABENDS));

const morgenVon = tag => { const d = new Date(tag + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + 1); return d.toISOString().slice(0, 10); };
/**
 * Alles zusammen, Wichtiges zuerst. jetzt: Minuten seit Mitternacht, alter: Minuten seit dem letzten Abgleich (oder null),
 * aus: [Regel-Kennung], weg: [key] einzeln ausgeblendet
 */
export function pruefe(daten, { jetzt, alter = null, aus = [], weg = [] }) {
  const heute = daten.heute, morgen = morgenVon(heute);
  const alles = [
    ...(alter !== null && alter >= VERALTET_AB ? [{ regel: 'veraltet', key: 'veraltet|' + heute + '|' + Math.floor(alter / 60), text: `Die Daten sind ${alter >= 48 * 60 ? Math.floor(alter / 1440) + ' Tage' : dauer(Math.floor(alter / 60) * 60)} alt. Neuere Änderungen fehlen vielleicht.`, tag: 'heute' }] : []),
    ...pruefeTag(daten, heute, jetzt).map(x => ({ ...x, tag: 'heute' })),
    ...pruefeNacht(daten, heute, morgen, jetzt).map(x => ({ ...x, tag: 'morgen' })),
    ...pruefeTag(daten, morgen).map(x => ({ ...x, tag: 'morgen' }))
  ];
  return alles.map(x => { const r = REGELN.find(y => y.id === x.regel); return { ...x, schwere: r.schwere, app: !!r.app && x.tag === 'heute' }; })
    .filter(x => !aus.includes(x.regel) && !weg.includes(x.key))
    .sort((a, b) => (a.tag === b.tag ? 0 : a.tag === 'heute' ? -1 : 1) || b.schwere - a.schwere);
}
