// Wege zwischen den Orten eines Tages (Spezifikation A23–A36). Ohne Darstellung, ohne Netz. Tests: tests/wege.test.js
// Termin hier: aufbereitet von tag.js mit { key, art, titel, von, bis (Minuten), ort, text }
// Weg:         { von, nach, ziel: Termin|null, herkunft: Termin|null, speicher: Termin, art: 'Weg'|'Danach' }
// Angabe:      { abfahrt: 'HH:MM'|'', wegzeit: Minuten, notiz } oder { skip: true } oder { kein: true }
// Tagesangabe: { start, ende, zuhause: [key] }      Standardweg: { von, nach, beginn, nachEnde, abfahrt, wegzeit, notiz }
const p2 = n => String(n).padStart(2, '0');
export const min = t => { const [h, m] = t.split(':').map(Number); return h * 60 + m; };
export const hhmm = m => p2(Math.floor(m / 60)) + ':' + p2(m % 60);
export const kurz = t => t.replace(/^0/, '');
export const ZUHAUSE = 'Zuhause';
export const MIN_ZUHAUSE = 30; // Minuten, ab denen sich „Zwischendurch nach Hause“ lohnt

// ---------- Zeilen „[Weg] …“ und „[Danach] …“ in der Terminbeschreibung ----------
export const zeilen = text => String(text || '').split(/\r?\n|<br\s*\/?>/i).map(z => z.replace(/<[^>]+>/g, '').replace(/&nbsp;/g, ' ').replace(/&gt;/g, '>').replace(/&amp;/g, '&').trim()).filter(Boolean);
export function leseWeg(s) {
  if (/^übersprungen/i.test(s)) return { skip: true };
  if (/^(kein weg|gleicher ort)/i.test(s)) return { kein: true };
  const r = { abfahrt: '', wegzeit: 0, notiz: [] };
  for (const x of s.split('·').map(y => y.trim()).filter(Boolean)) {
    const ab = /^ab (\d{1,2}:\d{2})$/.exec(x), mi = /^(\d+)\s*Min\.?$/i.exec(x);
    if (ab) r.abfahrt = hhmm(min(ab[1])); else if (mi) r.wegzeit = +mi[1]; else r.notiz.push(x);
  }
  return { ...r, notiz: r.notiz.join(' · ') };
}
export const schreibeWeg = r => r.skip ? 'übersprungen' : r.kein ? 'kein Weg'
  : [r.abfahrt && 'ab ' + kurz(r.abfahrt), r.wegzeit && r.wegzeit + ' Min', r.notiz].filter(Boolean).join(' · ') || 'übersprungen';
/** Ersetzt oder ergänzt die Zeile „[art] …“, alles andere bleibt. Dieselbe Regel steht in skript/Code.gs. */
export function setzeZeile(text, art, angabe) {
  const html = /<br\s*\/?>/i.test(text), teile = text ? text.split(html ? /<br\s*\/?>/i : '\n') : [];
  const zeile = '[' + art + '] ' + angabe, i = teile.findIndex(z => z.trim().startsWith('[' + art + ']'));
  if (i >= 0) teile[i] = zeile; else teile.push(zeile);
  return teile.join(html ? '<br>' : '\n');
}
export function eingetragen(w) {
  const z = zeilen(w.speicher.text).find(x => x.startsWith('[' + w.art + ']'));
  return z ? leseWeg(z.slice(w.art.length + 2).trim()) : null;
}

// ---------- Orte und Wege ----------
/** regeln: [{ wenn: 'Text im Titel', ort, nurOhneOrt? }] aus den Einstellungen */
export function ortVon(t, regeln = []) {
  if (t.art === 'schule') return 'Schule';
  if (t.art === 'routine') return ZUHAUSE;
  const ort = t.ort.split(',')[0].trim();
  const r = regeln.find(x => t.titel.toLowerCase().includes(x.wenn) && !(x.nurOhneOrt && ort));
  return r ? r.ort : ort || t.titel.trim();
}
export function wegeDesTages(termine, tag = {}, regeln = []) {
  const start = tag.start || ZUHAUSE, ende = tag.ende || ZUHAUSE, kette = [], wege = [];
  for (const t of termine.filter(x => x.art !== 'fahrt')) {
    if ((tag.zuhause || []).includes(t.key)) kette.push({ ort: ZUHAUSE });
    kette.push({ ort: ortVon(t, regeln), t });
  }
  let von = start, vonT = null;
  for (const k of kette) {
    if (k.ort === von) {
      // Ein kurzer Termin mitten in einem längeren am selben Ort beendet diesen nicht. Eine Zeile, die dort schon steht, bleibt gültig.
      if (k.t && (!vonT || k.t.bis >= vonT.bis || eingetragen({ speicher: k.t, art: 'Danach' }))) vonT = k.t;
      continue;
    }
    if (k.t) { wege.push({ von, nach: k.ort, ziel: k.t, herkunft: vonT, speicher: k.t, art: 'Weg' }); vonT = k.t; }
    else if (vonT) { wege.push({ von, nach: k.ort, ziel: null, herkunft: vonT, speicher: vonT, art: 'Danach' }); vonT = null; }
    von = k.ort;
  }
  if (von !== ende && vonT) wege.push({ von, nach: ende, ziel: null, herkunft: vonT, speicher: vonT, art: 'Danach' });
  return wege;
}
export const wegId = w => w.speicher.key + '|' + w.art;
/** Fahrt aus dem Kalender, die diesen Weg abdeckt: nach dem vorigen Termin, höchstens 2 Stunden vor dem Ziel. */
export const fahrtFuer = (w, termine) => w.ziel && termine.find(t => t.art === 'fahrt' && t.von >= (w.herkunft ? w.herkunft.bis : 0) - 5 && t.bis <= w.ziel.von && w.ziel.von - t.bis <= 120) || null;
export const istOffen = (w, termine) => !eingetragen(w) && !fahrtFuer(w, termine);

// ---------- Standardwege ----------
export const stdKey = s => s.von + '→' + s.nach + (s.beginn ? '@' + s.beginn : '') + (s.nachEnde ? '#' + s.nachEnde : '');
const nachEnde = w => w.herkunft && w.von !== ZUHAUSE ? hhmm(w.herkunft.bis) : '';
/** Vom genauesten zum allgemeinsten: Beginn und Ende, nur Beginn, ohne Uhrzeit. */
export function standardFuer(w, standards) {
  const beginn = w.ziel ? hhmm(w.ziel.von) : '', basis = { von: w.von, nach: w.nach };
  for (const k of [{ ...basis, beginn, nachEnde: nachEnde(w) }, { ...basis, beginn }, basis]) {
    const s = standards.find(x => stdKey(x) === stdKey(k));
    if (s) return s;
  }
  return null;
}
/** Mit Abfahrt gilt ein Standard nur für diese Uhrzeiten, sonst immer. */
export const alsStandard = (w, r) => ({ von: w.von, nach: w.nach, beginn: r.abfahrt && w.ziel ? hhmm(w.ziel.von) : '', nachEnde: r.abfahrt && w.ziel ? nachEnde(w) : '', abfahrt: r.abfahrt || '', wegzeit: r.wegzeit || 0, notiz: r.notiz || '' });
export function heimLohnt(w, standards) {
  if (w.art !== 'Weg' || !w.herkunft || w.von === ZUHAUSE || w.nach === ZUHAUSE) return null;
  const heim = standardFuer({ von: w.von, nach: ZUHAUSE, herkunft: w.herkunft }, standards), hin = standardFuer({ von: ZUHAUSE, nach: w.nach, ziel: w.ziel }, standards);
  if (!heim?.wegzeit || !hin?.wegzeit) return null;
  const luecke = w.ziel.von - w.herkunft.bis, zuhause = luecke - heim.wegzeit - hin.wegzeit;
  return zuhause >= MIN_ZUHAUSE ? { luecke, zuhause } : null;
}
