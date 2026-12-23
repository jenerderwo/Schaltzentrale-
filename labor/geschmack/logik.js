// Musik-Rückblick aus dem Hörkatalog. Gerechnet wird mit denselben Gewichten wie im Radio (logik/gewichte.js).
import { berechne, eigenschaften, norm, tagNr, zeilen } from '../../logik/gewichte.js';

const alsTag = nr => new Date(nr * 864e5).toISOString().slice(0, 10);
const istLike = s => /\blike/i.test(s.Reaktion), istWeg = s => /entfernt/i.test(s.Reaktion), ausgewichen = s => /übersprungen/i.test(s.Reaktion);
const imZeitraum = (songs, heute, tage) => zeilen(songs).filter(s => { const a = tagNr(heute) - (tagNr(s.Datum) ?? -Infinity); return a >= 0 && a < tage; });

/** Kurzer Überblick über die letzten `tage` Tage */
export function ueberblick({ songs, heute, tage }) {
  const S = imZeitraum(songs, heute, tage), alle = zeilen(songs), erst = new Map();
  for (const s of alle) { const an = norm(s['Künstler']), t = tagNr(s.Datum); if (t !== null && !(erst.get(an) <= t)) erst.set(an, t); }
  const neue = new Set(S.map(s => norm(s['Künstler'])).filter(an => tagNr(heute) - erst.get(an) < tage));
  return { songs: S.length, likes: S.filter(istLike).length, weg: S.filter(istWeg).length, uebersprungen: S.filter(ausgewichen).length, neueKuenstler: neue.size };
}
/** Was gerade zieht und was gerade nervt: Gewicht heute und Veränderung gegenüber vor `tage` Tagen */
export function richtung(daten, heute, tage) {
  const frueher = alsTag(tagNr(heute) - tage), jetzt = berechne({ ...daten, heute }).gewicht;
  // Damals gab es die späteren Songs und Notizen noch nicht.
  const bis = t => t?.length ? [t[0], ...t.slice(1).filter(z => (tagNr(z[t[0].indexOf('Datum')]) ?? 0) <= tagNr(frueher))] : t;
  const damals = berechne({ songs: bis(daten.songs), notizen: bis(daten.notizen), gewichte: daten.gewichte, heute: frueher }).gewicht;
  return [...jetzt].map(([name, wert]) => ({ name, wert, veraenderung: wert - (damals.get(name) || 0) })).sort((a, b) => b.wert - a.wert);
}
/** Trefferquote je Eigenschaft: wie oft führte sie zu einem Like? Erst ab `mindestens` Songs aussagekräftig. */
export function treffer({ songs, heute, tage, mindestens = 5 }) {
  const m = new Map();
  for (const s of imZeitraum(songs, heute, tage)) for (const { name } of eigenschaften(s.Eigenschaften)) {
    const x = m.get(name) || { name, songs: 0, likes: 0 };
    x.songs++; if (istLike(s)) x.likes++;
    m.set(name, x);
  }
  return [...m.values()].filter(x => x.songs >= mindestens).map(x => ({ ...x, quote: x.likes / x.songs })).sort((a, b) => b.quote - a.quote || b.songs - a.songs);
}
/** Paare von Eigenschaften, die zusammen besser ankommen als jede für sich */
export function paare({ songs, heute, tage, mindestens = 4 }) {
  const einzeln = new Map(treffer({ songs, heute, tage, mindestens: 1 }).map(x => [x.name, x.quote])), m = new Map();
  for (const s of imZeitraum(songs, heute, tage)) {
    const e = [...new Set(eigenschaften(s.Eigenschaften).map(x => x.name))].sort();
    for (let i = 0; i < e.length; i++) for (let j = i + 1; j < e.length; j++) {
      const k = e[i] + '\n' + e[j], x = m.get(k) || { a: e[i], b: e[j], songs: 0, likes: 0 };
      x.songs++; if (istLike(s)) x.likes++;
      m.set(k, x);
    }
  }
  return [...m.values()].map(x => ({ ...x, quote: x.likes / x.songs, plus: x.likes / x.songs - Math.max(einzeln.get(x.a), einzeln.get(x.b)) }))
    .filter(x => x.songs >= mindestens && x.plus >= 0.1).sort((a, b) => b.plus - a.plus).slice(0, 3);
}
/** Likes und gehörte Songs je Woche, älteste zuerst; die letzte endet heute */
export function wochen({ songs, heute, anzahl = 8 }) {
  const reihe = Array.from({ length: anzahl }, (_, i) => ({ bis: alsTag(tagNr(heute) - 7 * (anzahl - 1 - i)), songs: 0, likes: 0 }));
  for (const s of imZeitraum(songs, heute, anzahl * 7)) {
    const w = reihe[anzahl - 1 - Math.floor((tagNr(heute) - tagNr(s.Datum)) / 7)];
    w.songs++; if (istLike(s)) w.likes++;
  }
  return reihe;
}
/** Gemochte Songs im Zeitraum, neueste zuerst; `lange`: nur solche, die mindestens so viele Tage zurückliegen */
export const gemocht = ({ songs, heute, tage, lange = 0 }) => imZeitraum(songs, heute, tage).filter(s => istLike(s) && tagNr(heute) - tagNr(s.Datum) >= lange)
  .map(s => ({ kuenstler: s['Künstler'], titel: s.Titel, datum: alsTag(tagNr(s.Datum)), uri: s['Spotify-Kennung'] })).reverse();
/** Ein gemochter Song von früher, jeden Tag ein anderer */
export function wiederentdecken({ songs, heute }) {
  const alt = gemocht({ songs, heute, tage: 3650, lange: 21 });
  return alt.length ? alt[tagNr(heute) % alt.length] : null;
}
