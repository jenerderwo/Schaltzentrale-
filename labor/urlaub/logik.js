// Gemeinsame Packliste: Das Google-Dokument ist die einzige Quelle, hier wird es nur gedeutet.
// Absatz vom Skript: { text, durch: durchgestrichen, titel: Überschrift-Format, kasten: Googles Kästchen }
// Aufbau des Dokuments: „Name:“ beginnt eine Liste, jede weitere Zeile ist ein Ding. Durchgestrichen = eingepackt.

const kurz = s => String(s ?? '').replace(/\s+/g, ' ').trim();
const HAKEN = /^(?:[✓✔☑✅]|\[x\]|x(?=\s))\s*/i, KEINER = /^(?:☐|\[ ?\]|[-•*](?=\s))\s*/;
const istTitel = a => a.titel || /^[^:]{1,40}:$/.test(kurz(a.text));

/** → { kopf: [Text vor der ersten Liste], listen: [{ name, nr, dinge: [{ text, roh, nr, da }] }], kaestchen } */
export function deute(absaetze = []) {
  const r = { kopf: [], listen: [], kaestchen: false };
  absaetze.forEach((a, nr) => {
    const roh = kurz(a.text);
    if (!roh) return;
    if (istTitel(a)) return void r.listen.push({ name: roh.replace(/:$/, ''), roh, nr, dinge: [] });
    if (a.kasten) r.kaestchen = true;
    const liste = r.listen.at(-1);
    if (!liste) return void r.kopf.push(roh);
    const text = roh.replace(HAKEN, '').replace(KEINER, '');
    if (text) liste.dinge.push({ text, roh, nr, da: !!a.durch || HAKEN.test(roh) });
  });
  // Dokument ganz ohne Überschriften: alles ist eine Liste.
  if (!r.listen.length && r.kopf.length) {
    r.listen.push({ name: 'Liste', roh: '', nr: -1, dinge: absaetze.map((a, nr) => ({ text: kurz(a.text).replace(HAKEN, '').replace(KEINER, ''), roh: kurz(a.text), nr, da: !!a.durch || HAKEN.test(kurz(a.text)) })).filter(d => d.text) });
    r.kopf = [];
  }
  return r;
}

const gleich = (a, b) => kurz(a).toLowerCase() === kurz(b).toLowerCase();
/** Änderungen, die noch nicht im Dokument stehen, schon anzeigen. art: 'haken' {liste, roh, an} | 'neu' {liste, text}, mit neueListe: Name einer weiteren Liste */
export function mitWartenden(gedeutet, warten) {
  const listen = gedeutet.listen.map(l => ({ ...l, dinge: l.dinge.map(d => ({ ...d })) }));
  for (const b of warten) {
    if (b.neueListe) { if (!listen.some(l => gleich(l.name, b.neueListe))) listen.push({ name: b.neueListe, roh: b.text, nr: b.nr + 1, dinge: [] }); continue; }
    const hier = listen.filter(x => x.name === b.liste), l = hier[0];
    if (!l) continue;
    if (b.art === 'neu' && !l.dinge.some(d => gleich(d.text, b.text))) l.dinge.push({ text: b.text, roh: b.text, nr: Infinity, da: false, wartet: true });
    if (b.art === 'haken') { const d = hier.flatMap(x => x.dinge).filter(x => x.roh === b.roh).sort((x, y) => Math.abs(x.nr - b.nr) - Math.abs(y.nr - b.nr))[0]; if (d) { d.da = b.an; d.wartet = true; } }
  }
  return { ...gedeutet, listen };
}
export const offen = liste => liste.dinge.filter(d => !d.da);
export const schonDrauf = (listen, text) => listen.find(l => l.dinge.some(d => gleich(d.text, text)))?.name || '';

/** „Packliste Seeland 2026“ → „Seeland“ */
export const ziel = titel => kurz(String(titel).replace(/packlisten?|urlaub|\b20\d\d\b/gi, ' ').replace(/[–—:_-]+/g, ' ')) || kurz(titel);

// ---------- Zeitraum ----------
const MONATE = ['januar', 'februar', 'märz', 'april', 'mai', 'juni', 'juli', 'august', 'september', 'oktober', 'november', 'dezember'];
const p2 = n => String(n).padStart(2, '0');
const tagNr = d => Date.UTC(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8, 10)) / 864e5;
export const tageBis = (heute, d) => tagNr(d) - tagNr(heute);
function datum(j, m, t) { const d = new Date(Date.UTC(j, m - 1, t)); return d.getUTCMonth() === m - 1 && d.getUTCDate() === t ? `${j}-${p2(m)}-${p2(t)}` : ''; }
/** „30.12. bis 5.1.“, „30. bis 5. Januar“, „3.–10. August 2027“ → { von, bis } oder null. Ohne Jahr: der nächste passende Zeitraum, ein laufender zählt mit, ein vergangener noch nachlauf Tage lang. */
export function leseZeitraum(text, heute, nachlauf = 0) {
  const mon = Object.fromEntries(MONATE.map((m, i) => [m, i + 1]));
  const t = String(text || '').toLowerCase().replace(new RegExp(`\\s*(${MONATE.join('|')})\\b\\.?`, 'g'), (_, m) => mon[m] + '.');
  const m = /(\d{1,2})\.\s*(?:(\d{1,2})\.)?\s*(\d{4})?\s*(?:-|–|—|bis(?: zum)?)\s*(\d{1,2})\.\s*(?:(\d{1,2})\.?)?\s*(\d{4})?/.exec(t);
  if (!m) return null;
  let [t1, m1, j1, t2, m2, j2] = m.slice(1).map(x => x ? +x : 0);
  if (!m1 && !m2) return null;
  if (!m2) m2 = t2 >= t1 ? m1 : m1 % 12 + 1;
  if (!m1) m1 = t1 <= t2 ? m2 : (m2 + 10) % 12 + 1;
  const bau = j => ({ von: datum(j, m1, t1), bis: datum(j + (m2 < m1 ? 1 : 0), m2, t2) });
  let r = bau(j1 || (j2 ? j2 - (m2 < m1 ? 1 : 0) : +heute.slice(0, 4) - 1));
  if (!j1 && !j2) for (let i = 0; i < 2 && r.bis && tageBis(r.bis, heute) > nachlauf; i++) r = bau(+r.von.slice(0, 4) + 1);
  return r.von && r.bis && r.von <= r.bis ? r : null;
}
/** Ein Satz zum Stand der Reise; phase: 'offen' (kein Datum) | 'vorher' | 'morgen' | 'los' | 'dort' | 'vorbei' */
export function reisestand(zeit, heute) {
  if (!zeit) return { phase: 'offen', text: '' };
  const n = tageBis(heute, zeit.von), rest = tageBis(heute, zeit.bis);
  if (n > 1) return { phase: 'vorher', tage: n, text: `Noch ${n} Tage` };
  if (n === 1) return { phase: 'morgen', tage: 1, text: 'Morgen geht es los' };
  if (n === 0) return { phase: 'los', tage: 0, text: 'Heute geht es los' };
  if (rest >= 0) return { phase: 'dort', tage: n, text: rest === 0 ? 'Heute geht es zurück' : `Noch ${rest} ${rest === 1 ? 'Tag' : 'Tage'} dort` };
  return { phase: 'vorbei', tage: n, text: 'Die Reise ist vorbei' };
}

// ---------- Was oft vergessen wird ----------
/** Vorschläge, wenn nichts Ähnliches auf irgendeiner Liste steht. */
export const OFT_VERGESSEN = [
  ['Ausweis', /ausweis|\bpass\b|reisepass|perso\b/], ['Krankenkassenkarte', /kranken|versicherungskarte/], ['Geld und Karte', /geld|\bkarte\b|portemonnaie/],
  ['Schlüssel und Adresse der Unterkunft', /schlüssel|adresse|buchung/], ['Ladekabel', /lade|kabel|netzteil/], ['Medikamente', /medi|tablette|apotheke|pflaster/],
  ['Zahnbürste und Zahnpasta', /zahn|kultur|waschbeutel/], ['Schlafsachen', /schlaf(?!sack)|pyjama/], ['Unterwäsche und Socken', /unterwäsche|unterhose|socken|kleidung|klamotten/],
  ['Regenjacke', /regen/], ['Hausschuhe', /hausschuh|puschen|latschen/], ['Müllbeutel', /müll/], ['Taschenlampe', /lampe/]
];
export function fehltVielleicht(listen, nicht = []) {
  const alles = listen.flatMap(l => l.dinge).map(d => d.text.toLowerCase()).join('\n');
  return OFT_VERGESSEN.filter(([name, re]) => !re.test(alles) && !nicht.includes(name)).map(([name]) => name);
}
/** Braucht man bis zuletzt oder steht im Kühlschrank: geht am Abend davor noch nicht in die Tasche. */
const ERST_MORGENS = /zahn(bürste|pasta)|waschbeutel|kulturbeutel|lade(kabel|gerät)|netzteil|schlafanzug|pyjama|kissen|medikament|tablette|brille(?!netui)|käse|joghurt|butter(?!brot)|milch|aufschnitt|tiefkühl|kühlakku/i;
export const erstMorgens = ding => ERST_MORGENS.test(ding.text);
export const VOR_DER_TUER = ['Fenster zu', 'Heizung runter', 'Herd und Geräte aus', 'Müll raus', 'Pflanzen gegossen', 'Schlüssel dabei'];

/** Listen, die nach einem Ort heißen: Steht der Ort heute oder morgen im Kalender? → [{ liste, tag, titel }] */
export function amWeg(listen, termine = [], heute) {
  return listen.filter(l => l.name.length >= 4 && offen(l).length).flatMap(l => {
    const t = termine.filter(x => x.beginn.slice(0, 10) >= heute && !/^fällt aus:/i.test(x.titel)).sort((a, b) => a.beginn.localeCompare(b.beginn))
      .find(x => `${x.ort || ''} ${x.titel}`.toLowerCase().includes(l.name.toLowerCase()));
    return t ? [{ liste: l.name, tag: t.beginn.slice(0, 10), titel: t.titel }] : [];
  });
}

/** Nächste Reise: Dabei gewesen ist vorausgewählt, Liegengebliebenes und Einkäufe nicht. Wurde nie abgehakt, ist alles vorausgewählt. */
export function fuerNaechste(listen) {
  const abgehakt = listen.some(l => l.dinge.some(d => d.da));
  return listen.map(l => ({ name: l.name, dinge: l.dinge.map(d => ({ text: d.text, mit: (d.da || !abgehakt) && !/einkauf/i.test(l.name) })) }));
}
export const absaetzeAus = auswahl => auswahl.flatMap(l => [l.name + ':', ...l.dinge.filter(d => d.mit).map(d => d.text), '']);
/** Zum Verschicken als Nachricht */
export const alsText = (titel, listen) => [titel, ...listen.map(l => `\n${l.name}:\n${l.dinge.map(d => (d.da ? '✓ ' : '– ') + d.text).join('\n')}`)].join('\n');
