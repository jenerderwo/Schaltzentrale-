// Werkstattbuch: Aufträge, Sammelbestellungen und Rechnungsangaben. Reine Rechnung, Beträge immer in Cent.
import { parse } from '../../logik/parse.js';

export const LEER = {
  fassung: 1, auftraege: [], artikel: [],
  haendler: [
    { id: 'thomann', rang: 0, name: 'Thomann', mindest: 2900, versand: null, frist: 7, lieferung: 3, fueller: [] },
    { id: 'amazon', rang: 1, name: 'Amazon', mindest: 4900, versand: null, frist: null, lieferung: 3, fueller: [] }
  ]
};
export const STATUS = { offen: 'Angenommen', arbeit: 'In Arbeit', fertig: 'Fertig', abgeholt: 'Abgeholt' };
export const SCHRITTE = {
  Sattel: ['Alten Sattel lösen', 'Auflage säubern', 'Neuen Sattel einpassen', 'Kerben feilen', 'Saitenlage am ersten Bund prüfen'],
  Einstellen: ['Maße vorher aufschreiben', 'Halskrümmung einstellen', 'Saitenlage einstellen', 'Oktavreinheit einstellen', 'Maße nachher aufschreiben'],
  Bünde: ['Lose Bünde prüfen', 'Hals gerade stellen', 'Abrichten', 'Verrunden', 'Polieren', 'Neu einstellen'],
  Elektrik: ['Fehler nachstellen', 'Messen', 'Teil tauschen', 'Alle Schalterstellungen prüfen'],
  Leimen: ['Leimstelle säubern', 'Trocken einpassen', 'Leimen und klemmen', 'Leimreste entfernen', 'Aushärten lassen']
};
const ERKENNT = { Sattel: /sattel/i, Einstellen: /setup|einstell|saitenlage/i, 'Bünde': /b(u|ü)nd/i, Elektrik: /poti|elektr|buchse|pickup|tonabnehmer|kabel|schalter|brumm/i, Leimen: /riss|leim|bruch|steg/i };

// ---------- Beträge ----------
export const euro = c => (c < 0 ? '−' : '') + Math.floor(Math.abs(c) / 100).toLocaleString('de-DE') + ',' + String(Math.abs(c) % 100).padStart(2, '0') + ' €';
/** „1.234,50“, „12.50“, „12 €“ → Cent, sonst null */
export function cent(text) {
  const m = /^\s*(?:€\s*)?(\d{1,3}(?:\.\d{3})+|\d+)(?:[.,](\d{1,2}|-|–))?\s*(?:€|euro|eur)?\s*$/i.exec(String(text ?? ''));
  return m ? +m[1].replace(/\./g, '') * 100 + (/\d/.test(m[2] || '') ? +m[2].padEnd(2, '0') : 0) : null;
}

// ---------- Datum ----------
export const plusTage = (tag, n) => { const [j, m, t] = tag.split('-').map(Number); return new Date(Date.UTC(j, m - 1, t + n)).toISOString().slice(0, 10); };
export const tageBis = (von, bis) => Math.round((Date.parse(bis) - Date.parse(von)) / 864e5);
const alsDatum = tag => { const [j, m, t] = tag.split('-').map(Number); return new Date(j, m - 1, t, 9); };
export const tagText = (tag, heute) => {
  const n = tageBis(heute, tag);
  if (n >= -1 && n <= 1) return ['gestern', 'heute', 'morgen'][n + 1];
  const d = alsDatum(tag);
  return ['So', 'Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa'][d.getDay()] + ' ' + d.getDate() + '.' + (d.getMonth() + 1) + '.';
};

// ---------- Freitext ----------
const PREIS = /(?:^|\s)(?:ca\.? |je |à )?(\d{1,3}(?:\.\d{3})+(?:,\d{1,2})?|\d+(?:[.,]\d{1,2})?)\s*(?:€|euro\b|eur\b)/i;
const TELEFON = /(?:tel\.?:?\s*|telefon:?\s*|handy:?\s*)?((?:\+\d{2}|0)[\d /()-]{6,}\d)/i;
const MAIL = /[\w.+-]+@[\w-]+(?:\.[\w-]+)+/;
const sauber = s => s.replace(/\s+/g, ' ').replace(/\s+([,:;.])/g, '$1').replace(/^[\s,:;–-]+|[\s,:;–-]+$/g, '').trim();
const gross = s => s.charAt(0).toUpperCase() + s.slice(1);

/** „bis Freitag“, „am 3.1.“, „heute“ herauslösen. Uhrzeiten allein zählen nicht: „10.46“ ist meist eine Saitenstärke. */
const ZAHLWORT = { ein: 1, einem: 1, einer: 1, zwei: 2, drei: 3, vier: 4, fünf: 5, sechs: 6, acht: 8, zehn: 10 };
function datumAus(text, heute) {
  const spanne = /(?:^|\s)(?:bis\s+)?in\s+(\d{1,2}|ein|einem|einer|zwei|drei|vier|fünf|sechs|acht|zehn)\s+(tag|woche)(?:en|e|n)?(?=[\s,;.]|$)/i.exec(text);
  if (spanne) return { rest: text.replace(spanne[0], ' '), frist: plusTage(heute, (ZAHLWORT[spanne[1].toLowerCase()] || +spanne[1]) * (/tag/i.test(spanne[2]) ? 1 : 7)) };
  const m = /(?:^|\s)(bis|am|zum|heute|morgen|übermorgen)(?=\s|$)/i.exec(text);
  if (!m) return { rest: text, frist: null };
  const ab = text.slice(m.index), r = parse(ab, alsDatum(heute));
  if (!r.datum || r.serie || (r.datum === heute && !/heute/i.test(ab))) return { rest: text, frist: null };
  return { rest: text.slice(0, m.index) + ' ' + r.titel, frist: r.datum };
}
const NAME = /(?:^|\s)(?:von|für|kunde|kundin)\s+((?:(?:Frau|Herrn?|Familie)\s+)?[A-ZÄÖÜ][\wäöüß-]+(?:\s+[A-ZÄÖÜ][\wäöüß-]+)?)(?=[\s,:;.]|$)/;
const KEIN_NAME = /^(Tele|Strat|Les|Gitarre|Bass|E-Gitarre|Akustik|Konzertgitarre|Westerngitarre|Hals|Steg|Sattel|Kopfplatte|Thomann|Amazon)/;

const INSTRUMENT = /^((?:E-|Akustik|Konzert|Western|Bariton)?-?(?:Tele(?:caster)?|Strat(?:ocaster)?|Les Paul|SG|Gitarre|Bass|Precision|Jazz ?(?:bass|master)|Jaguar|Ukulele|Mandoline|Banjo|Geige|Cello|Lapsteel))(?=\s|$)/i;
const NAMENSFORM = /^(?:(?:Frau|Herrn?|Familie)\s+)?[A-ZÄÖÜ][a-zäöüß-]+(?:\s+[A-ZÄÖÜ][a-zäöüß-]+)?$/;
const istArbeit = wort => Object.values(ERKENNT).some(re => re.test(wort));

/** „Tele von Kim Muster: neuer Sattel bis Freitag 80 €“ → Felder eines Auftrags */
export function leseAuftrag(text, heute) {
  let s = ' ' + String(text || '').replace(/\s+/g, ' ').trim();
  const nimm = re => { const m = re.exec(s); if (m) s = s.replace(m[0], ' '); return m; };
  const mail = nimm(MAIL)?.[0] || '', preis = nimm(PREIS), tel = nimm(TELEFON)?.[1].trim() || '';
  const { rest, frist } = datumAus(s, heute);
  s = rest;
  let kunde = '', instrument = '';
  const n = NAME.exec(s);
  if (n && !KEIN_NAME.test(n[1])) {
    kunde = n[1];
    instrument = sauber(s.slice(0, n.index));
    s = s.slice(n.index + n[0].length);
    // „von Toni Sattel“ ohne weiteren Text: das letzte Wort ist die Arbeit, nicht der Nachname
    const [vor, letztes] = [kunde.slice(0, kunde.lastIndexOf(' ')), kunde.slice(kunde.lastIndexOf(' ') + 1)];
    if (!sauber(s) && kunde.includes(' ') && !/^(Frau|Herrn?|Familie)$/.test(vor) && !istArbeit(instrument) && istArbeit(letztes)) [kunde, s] = [vor, letztes];
  }
  let arbeit = sauber(s);
  if (!kunde && arbeit.includes(':')) {
    const vorn = sauber(arbeit.slice(0, arbeit.indexOf(':')));
    arbeit = sauber(arbeit.slice(arbeit.indexOf(':') + 1));
    if (!INSTRUMENT.test(vorn) && !KEIN_NAME.test(vorn) && !istArbeit(vorn) && NAMENSFORM.test(vorn)) kunde = vorn; else instrument = vorn;
  }
  const vorne = !instrument && INSTRUMENT.exec(arbeit);
  if (kunde && vorne && arbeit.length > vorne[0].length) [instrument, arbeit] = [vorne[0], sauber(arbeit.slice(vorne[0].length))];
  if (!arbeit) [arbeit, instrument] = [instrument, ''];
  return { kunde, instrument: gross(instrument), arbeit: gross(arbeit), frist, preis: preis ? cent(preis[1]) : null, telefon: tel, mail };
}
export const schritteFuer = arbeit => Object.keys(ERKENNT).filter(k => ERKENNT[k].test(arbeit)).flatMap(k => SCHRITTE[k]);

/** „6.90“ ist ein Preis, übliche Saitensätze wie „10.46“ sind keiner */
const OHNE_EURO = /\s(?!(?:0?8\.38|0?9\.4[26]|10\.(?:46|52)|11\.(?:48|49|50|52|54)|12\.5[2346]|13\.56)\s)(\d+\.\d{2})(?=\s)/;

/** „2x Poti 500k 4,90 bei Thomann für Kim“ → Artikel. Der Preis gilt je Stück. */
export function leseArtikel(text, { haendler = [], auftraege = [] } = {}) {
  let s = ' ' + String(text || '').replace(/\s+/g, ' ').trim() + ' ';
  const nimm = re => { const m = re.exec(s); if (m) s = s.replace(m[0], ' '); return m; };
  const link = nimm(/https?:\/\/\S+/)?.[0] || '';
  const menge = +(nimm(/\s(\d{1,2})\s?(?:x|×|mal|stück|stk\.?)\s/i)?.[1] || 1) || 1;
  const p = nimm(PREIS) || nimm(/\s(\d+,\d{2})(?=\s)/) || nimm(OHNE_EURO);
  const h = haendler.find(x => new RegExp('(^|\\s)(bei |von )?' + x.name.replace(/[^\wäöüß]/gi, '.') + '(?=\\s|$)', 'i').test(s));
  if (h) s = s.replace(new RegExp('(^|\\s)(?:bei |von )?' + h.name.replace(/[^\wäöüß]/gi, '.') + '(?=\\s|$)', 'i'), ' ');
  let bezug = { art: 'selbst' };
  const f = nimm(/\sfür (mich|[A-ZÄÖÜ][\wäöüß-]+(?:\s+[A-ZÄÖÜ][\wäöüß-]+)?)(?=[\s,;.])/);
  if (f && f[1] !== 'mich') {
    const treffer = auftraege.filter(a => a.status !== 'abgeholt' && a.kunde.toLowerCase().split(' ').some(w => f[1].toLowerCase().split(' ').includes(w)));
    bezug = treffer.length === 1 ? { art: 'auftrag', id: treffer[0].id } : { art: 'person', name: f[1] };
  }
  return { name: gross(sauber(s)), menge, preis: p ? cent(p[1]) : null, haendler: h?.id || haendler[0]?.id || '', bezug, link };
}

// ---------- Sammelbestellung ----------
export const wert = a => (a.preis || 0) * a.menge;
const summe = l => l.reduce((n, a) => n + wert(a), 0);

/** Was im Korb eines Händlers liegt und ob es Zeit ist zu bestellen. */
export function korb(stand, haendler, heute) {
  const artikel = stand.artikel.filter(a => a.haendler === haendler.id && a.status === 'korb');
  const gesamt = summe(artikel), fehlt = Math.max(0, haendler.mindest - gesamt);
  const erster = artikel.map(a => a.seit).sort()[0];
  const fristen = [];
  if (erster && haendler.frist != null) fristen.push({ tag: plusTage(erster, haendler.frist), grund: 'frist' });
  for (const a of artikel) {
    const auftrag = a.bezug.art === 'auftrag' && stand.auftraege.find(x => x.id === a.bezug.id);
    if (auftrag?.frist && auftrag.status !== 'abgeholt') fristen.push({ tag: plusTage(auftrag.frist, -(haendler.lieferung || 0) - 1), grund: 'auftrag', auftrag });
  }
  const frist = fristen.sort((a, b) => a.tag.localeCompare(b.tag))[0] || null;
  const lage = !artikel.length ? 'leer' : !fehlt ? 'reif' : frist && frist.tag <= heute ? 'entscheiden' : 'sammeln';
  return { haendler, artikel, gesamt, fehlt, frist, lage, ohnePreis: artikel.filter(a => a.preis == null).length };
}

/** Lückenfüller: günstigste Mischungen (höchstens 4 Stück), die den Fehlbetrag erreichen. */
export function fuellen(fehlt, fueller, anzahl = 3) {
  const liste = fueller.filter(f => f.preis > 0).slice(0, 15), gefunden = [];
  if (fehlt <= 0) return [];
  const suche = (ab, summe, teile) => {
    if (summe >= fehlt) return void gefunden.push({ summe, teile });
    if (teile.length < 4) for (let i = ab; i < liste.length; i++) suche(i, summe + liste[i].preis, [...teile, i]);
  };
  suche(0, 0, []);
  return gefunden.sort((a, b) => a.summe - b.summe || a.teile.length - b.teile.length).slice(0, anzahl)
    .map(g => ({ summe: g.summe, teile: [...new Set(g.teile)].map(i => ({ ...liste[i], menge: g.teile.filter(x => x === i).length })) }));
}

export const bezugText = (a, stand) => a.bezug.art === 'person' ? a.bezug.name : a.bezug.art === 'auftrag' ? stand.auftraege.find(x => x.id === a.bezug.id)?.kunde || 'Auftrag' : 'für dich';

/** Wer bekommt was: Summe je Mitbesteller, Versand nach Köpfen geteilt. Rest-Cent trägt David, sonst der Erste. */
export function abrechnung(artikel, stand, versand = 0) {
  const gruppen = new Map();
  for (const a of artikel) { const k = bezugText(a, stand); gruppen.set(k, [...gruppen.get(k) || [], a]); }
  const namen = [...gruppen.keys()], anteil = namen.length ? Math.floor(versand / namen.length) : 0;
  const mitRest = namen.includes('für dich') ? 'für dich' : namen[0];
  return namen.map(name => {
    const l = gruppen.get(name), v = anteil + (name === mitRest ? versand - anteil * namen.length : 0);
    return { name, artikel: l, fremd: l[0].bezug.art === 'person', versand: v, betrag: summe(l) + v };
  });
}
export const nachricht = g => `Hi ${g.name}, die Bestellung ist raus:\n${g.artikel.map(a => `- ${a.menge > 1 ? a.menge + 'x ' : ''}${a.name}: ${a.preis == null ? 'Preis folgt' : euro(wert(a))}`).join('\n')}${g.versand ? `\n- Anteil Versand: ${euro(g.versand)}` : ''}\nZusammen ${euro(g.betrag)}.`;

// ---------- Aufträge ----------
/** Teile, auf die ein Auftrag noch wartet */
export const wartetAuf = (auftrag, stand) => stand.artikel.filter(a => a.bezug.art === 'auftrag' && a.bezug.id === auftrag.id && a.status !== 'da');
export function lageText(auftrag, stand, heute) {
  const t = wartetAuf(auftrag, stand);
  if (auftrag.status === 'fertig') return 'Fertig, wartet auf Abholung';
  if (auftrag.status === 'abgeholt') return 'Abgeholt';
  if (t.length) return `Wartet auf ${t.length === 1 ? t[0].name : t.length + ' Teile'}` + (t.some(a => a.status === 'korb') ? ' (noch nicht bestellt)' : '');
  return STATUS[auftrag.status];
}
/** Reihenfolge: Dringendes zuerst, ohne Frist nach Alter; Fertige danach, Abgeholte zuletzt */
export function sortiert(auftraege) {
  const rang = a => ({ fertig: 1, abgeholt: 2 }[a.status] || 0);
  return [...auftraege].sort((a, b) => rang(a) - rang(b) || (a.frist || '9999').localeCompare(b.frist || '9999') || a.seit.localeCompare(b.seit));
}
/** Woran heute zu denken ist. Leer heißt: nichts drängt. */
export function anstehend(stand, heute) {
  const l = [];
  for (const h of stand.haendler) {
    const k = korb(stand, h, heute);
    if (k.lage === 'reif') l.push({ art: 'bestellen', id: h.id, text: `${h.name}: ${euro(k.gesamt)} im Korb, versandkostenfrei bestellen` });
    if (k.lage === 'entscheiden') l.push({ art: 'bestellen', id: h.id, text: `${h.name}: Frist erreicht, es fehlen ${euro(k.fehlt)}` });
  }
  for (const a of sortiert(stand.auftraege)) {
    if (a.status !== 'offen' && a.status !== 'arbeit' || !a.frist) continue;
    const n = tageBis(heute, a.frist);
    if (n <= 2) l.push({ art: 'auftrag', id: a.id, text: `${titel(a)}: ${n < 0 ? 'überfällig seit ' : 'fällig '}${tagText(a.frist, heute)}` });
  }
  return l;
}
export const titel = a => [a.instrument, a.kunde].filter(Boolean).join(' · ') || a.arbeit || 'Auftrag';

// ---------- Änderungen (geben immer einen neuen Stand zurück) ----------
const ersetze = (l, id, neu) => l.map(x => x.id === id ? { ...x, ...neu } : x);
export const auftragNeu = (s, a, id, heute) => ({ ...s, auftraege: [...s.auftraege, { status: 'offen', schritte: [], masse: {}, notiz: '', adresse: '', posten: [], seit: heute, ...a, id }] });
export const auftragAendern = (s, id, neu) => ({ ...s, auftraege: ersetze(s.auftraege, id, neu) });
/** Teile gelöschter Aufträge bleiben als eigene Artikel stehen, damit nichts Bestelltes verschwindet. */
export const auftragWeg = (s, id) => ({ ...s, auftraege: s.auftraege.filter(a => a.id !== id), artikel: s.artikel.map(a => a.bezug.art === 'auftrag' && a.bezug.id === id ? { ...a, bezug: { art: 'selbst' } } : a) });
export const artikelNeu = (s, a, id, heute) => ({ ...s, artikel: [...s.artikel, { status: 'korb', seit: heute, ...a, id }] });
export const artikelAendern = (s, id, neu) => ({ ...s, artikel: ersetze(s.artikel, id, neu) });
export const artikelWeg = (s, id) => ({ ...s, artikel: s.artikel.filter(a => a.id !== id) });
export const haendlerAendern = (s, id, neu) => ({ ...s, haendler: ersetze(s.haendler, id, neu) });
export const bestellt = (s, hid, heute) => ({ ...s, artikel: s.artikel.map(a => a.haendler === hid && a.status === 'korb' ? { ...a, status: 'bestellt', bestellt: heute } : a) });
export const angekommen = (s, hid) => ({ ...s, artikel: s.artikel.map(a => a.haendler === hid && a.status === 'bestellt' ? { ...a, status: 'da' } : a) });

// ---------- Rechnung ----------
const ZAHL_ENDE = /^(.*?)[\s.:…]*\s(\d{1,3}(?:\.\d{3})+,\d{2}|\d+[.,]\d{2}|\d+\s*(?:€|euro|eur))\s*(?:€|euro|eur)?\s*$/i;
/** Text einer handschriftlichen Rechnung (aus der Texterkennung des Handys) in Felder zerlegen. Alles bleibt änderbar. */
export function leseRechnung(text) {
  const r = { name: '', strasse: '', plz: '', ort: '', mail: '', telefon: '', posten: [], summe: null };
  const zeilen = String(text || '').split(/\n+/).map(z => z.trim()).filter(Boolean);
  for (let z of zeilen) {
    const beschriftet = /^(name|kunde|kundin|anschrift|adresse|e-?mail|tel(?:efon)?|handy)\s*[:.]\s*/i.exec(z);
    if (beschriftet) z = z.slice(beschriftet[0].length).trim();
    const mail = MAIL.exec(z), ort = /(?:^|[\s,])(\d{5})\s+([A-ZÄÖÜ][\wäöüß .-]+)$/.exec(z);
    if (mail) { r.mail ||= mail[0]; z = sauber(z.replace(mail[0], '')); if (!z) continue; }
    if (/^(gesamt|summe|total|endbetrag|zusammen|zu zahlen)/i.test(z)) { const m = /([\d.,]+)\s*(?:€|euro|eur)?\s*$/i.exec(z); r.summe = m ? cent(m[1]) : null; continue; }
    if (/^(datum|rechnung|quittung|mwst|ust|netto|iban|steuer)/i.test(z)) continue;
    if (ort) { r.plz ||= ort[1]; r.ort ||= ort[2].trim(); z = sauber(z.slice(0, ort.index)); if (!z) continue; }
    const tel = TELEFON.exec(z);
    if (tel && !/[a-zäöü]{4}/i.test(z.replace(tel[0], '')) && !/,\d{2}\b/.test(z)) { r.telefon ||= tel[1].trim(); continue; }
    const p = ZAHL_ENDE.exec(z);
    if (p && sauber(p[1])) { r.posten.push({ text: sauber(p[1]), preis: cent(p[2]) }); continue; }
    if (!r.strasse && /(str(?:\.|aße|asse)|weg|platz|gasse|allee|ring|ufer)\s*\d+\s*\w?$/i.test(z)) { r.strasse = z; continue; }
    if (!r.name && !/\d/.test(z) && /^[A-ZÄÖÜ]/.test(z) && z.split(' ').length <= 5) r.name = z;
  }
  return r;
}
/** Angaben eines Auftrags in derselben Form wie leseRechnung */
export function rechnungAus(auftrag, stand) {
  const [strasse = '', ortzeile = ''] = (auftrag.adresse || '').split('\n'), ort = /^(\d{5})\s+(.*)$/.exec(ortzeile.trim());
  const teile = stand.artikel.filter(a => a.bezug.art === 'auftrag' && a.bezug.id === auftrag.id).map(a => ({ text: (a.menge > 1 ? a.menge + 'x ' : '') + a.name, preis: a.preis == null ? null : wert(a) }));
  return { name: auftrag.kunde, strasse, plz: ort?.[1] || '', ort: ort?.[2] || ortzeile.trim(), mail: auftrag.mail || '', telefon: auftrag.telefon || '', posten: [{ text: [auftrag.arbeit, auftrag.instrument].filter(Boolean).join(', '), preis: auftrag.preis }, ...teile], summe: null };
}
export function rechnungPruefen(r) {
  const gesamt = r.posten.reduce((n, p) => n + (p.preis || 0), 0), hinweise = [];
  if (!r.name) hinweise.push('Der Name fehlt.');
  if (!r.mail) hinweise.push('Die E-Mail-Adresse fehlt.');
  if (!r.strasse || !r.ort) hinweise.push('Die Anschrift ist unvollständig.');
  if (r.posten.some(p => p.preis == null)) hinweise.push('Bei einem Posten fehlt der Preis.');
  if (!r.posten.length) hinweise.push('Es ist noch kein Posten erkannt.');
  if (r.summe != null && r.summe !== gesamt) hinweise.push(`Die Posten ergeben ${euro(gesamt)}, auf dem Zettel steht ${euro(r.summe)}.`);
  // Steuer aus dem Endbetrag herausgerechnet (19 %)
  const netto = Math.round(gesamt / 1.19);
  return { gesamt, netto, steuer: gesamt - netto, hinweise };
}
export const rechnungText = r => [r.name, r.strasse, [r.plz, r.ort].filter(Boolean).join(' '), r.mail, r.telefon, '', ...r.posten.map(p => `${p.text}: ${p.preis == null ? '?' : euro(p.preis)}`), '', `Summe: ${euro(rechnungPruefen(r).gesamt)}`].filter((z, i, l) => z || (i && l[i - 1])).join('\n');

// ---------- Sicherung ----------
/** Eingefügte Sicherung prüfen, bevor sie den Stand ersetzt. Gibt null zurück, wenn sie nicht passt. */
export function ausSicherung(text) {
  let s;
  try { s = JSON.parse(text); } catch { return null; }
  const liste = l => Array.isArray(l) && l.every(x => x && typeof x === 'object' && typeof x.id === 'string');
  if (s?.fassung !== 1 || !liste(s.auftraege) || !liste(s.artikel) || !liste(s.haendler) || !s.haendler.length) return null;
  if (!s.artikel.every(a => a.bezug && typeof a.menge === 'number' && typeof a.seit === 'string') || !s.auftraege.every(a => typeof a.seit === 'string' && STATUS[a.status] && Array.isArray(a.schritte) && typeof a.kunde === 'string')) return null;
  return { fassung: 1, auftraege: s.auftraege, artikel: s.artikel, haendler: s.haendler.map(h => ({ fueller: [], ...h })) };
}

/** Erfundene Daten zum Ausprobieren */
export function beispielStand(heute) {
  const d = n => plusTage(heute, n);
  let s = structuredClone(LEER);
  s.haendler[0].fueller = [{ name: 'Satz Saiten 10–46', preis: 690 }, { name: 'Plektren', preis: 350 }, { name: 'Griffbrettöl', preis: 890 }];
  s = auftragNeu(s, { kunde: 'Kim Muster', instrument: 'Tele', arbeit: 'Poti kratzt, Einstellen', frist: d(5), preis: 6500, telefon: '0151 0000000', mail: 'kim@example.com', adresse: 'Musterweg 1\n12345 Musterstadt', schritte: SCHRITTE.Elektrik.map((text, i) => ({ text, fertig: i < 2 })), status: 'arbeit' }, 'b1', d(-6));
  s = auftragNeu(s, { kunde: 'Robin Beispiel', instrument: 'Konzertgitarre', arbeit: 'Riss in der Decke leimen', frist: d(1), preis: 12000, telefon: '', mail: '' }, 'b2', d(-3));
  s = auftragNeu(s, { kunde: 'Toni Test', instrument: 'Bass', arbeit: 'Neuer Sattel', frist: null, preis: 8000, telefon: '', mail: '', status: 'fertig' }, 'b3', d(-12));
  s = artikelNeu(s, { name: 'Poti 500k', menge: 2, preis: 490, haendler: 'thomann', bezug: { art: 'auftrag', id: 'b1' }, link: '' }, 'c1', d(-7));
  s = artikelNeu(s, { name: 'Gurt', menge: 1, preis: 1290, haendler: 'thomann', bezug: { art: 'person', name: 'Alex' }, link: '' }, 'c2', d(-2));
  s = artikelNeu(s, { name: 'Schleifpapier', menge: 1, preis: 899, haendler: 'amazon', bezug: { art: 'selbst' }, link: '' }, 'c3', d(-20));
  return s;
}
