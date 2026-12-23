// Saitenspannung. Gewichte je Länge aus D'Addarios Liste „String Tension Specifications“ (Pfund je Zoll).
// Formel ebenda: Zug = Gewicht × (2 × Mensur × Frequenz)² / 386,4 (Pfund, Zoll, Hertz)
const reihe = (vorn, text, blank) => text.trim().split(/\s+/).map(x => { const [n, g] = x.split(':'); return { id: vorn + n, name: n.replace(/^0+/, '').replace(/(\d)5$/, (m, z) => n.length === 4 ? z + ',5' : m), staerke: n.length === 4 ? +n / 10 : +n, gewicht: +g / 1e8, blank }; });
const BLANK = reihe('PL', '007:1085 008:1418 0085:1601 009:1794 0095:1999 010:2215 0105:2442 011:2680 0115:2930 012:3190 013:3744 0135:4037 014:4342 015:4984 016:5671 017:6402 018:7177 019:7997 020:8861 022:10722 024:12760 026:14975', true);
const NICKEL = reihe('NW', '017:5524 018:6215 019:6947 020:7495 021:8293 022:9184 024:10857 026:12671 028:14666 030:17236 032:19347 034:21590 036:23964 038:26471 039:27932 042:32279 044:35182 046:38216 048:41382 049:43014 052:48109 054:53838 056:57598 059:64191 060:66542 062:70697 064:74984 066:79889 068:84614 070:89304 072:94124 074:98869 080:115011', false);
const BRONZE = reihe('PB', '020:8106 021:8944 022:9876 023:10801 024:11682 025:12686 026:13640 027:14834 029:17381 030:18660 032:21018 034:23887 035:25365 036:26830 039:31125 042:36722 045:41751 047:45289 049:49151 052:55223 053:56962 056:63477 059:70535 060:73039 062:77682 064:82780 066:87718 070:96833', false);
const BASS = reihe('XLB', '028:15433 032:19000 035:22362 040:29322 042:32252 045:37240 050:46463 055:54816 060:66540 065:79569 070:93218 075:104973 080:116023 085:133702 090:150277 095:169349 100:179687 105:198395 110:227440 120:250280 125:274810 130:301941 135:315944 145:363204', false);
const KLASSIK = Object.entries({ J43: ['leicht', 2024, 2729, 4525, 10203, 15347, 28881], J45: ['normal', 2092, 2827, 4679, 10754, 18416, 30632], J46: ['fest', 2161, 2924, 4795, 11237, 19521, 31726] })
  .flatMap(([k, [name, ...g]]) => g.map((x, i) => ({ id: `${k}0${i + 1}`, name, staerke: null, gewicht: x / 1e8, blank: i < 3, saite: i + 1 })));

const T = (id, name, ...toene) => ({ id, name, toene }); // Töne als Nummern (a' = 69), höchste Saite zuerst
const SECHS = [T('e', 'E-Standard', 64, 59, 55, 50, 45, 40), T('dropd', 'Drop D', 64, 59, 55, 50, 45, 38), T('es', 'Halbton tiefer', 63, 58, 54, 49, 44, 39), T('d', 'Ganzton tiefer', 62, 57, 53, 48, 43, 38), T('dropc', 'Drop C', 62, 57, 53, 48, 43, 36)];
export const ARTEN = {
  egitarre: { name: 'E-Gitarre', saiten: [...BLANK, ...NICKEL], blankBis: 3, mensur: 648, stimmungen: [...SECHS, T('7', 'Siebensaitig, tiefes H', 64, 59, 55, 50, 45, 40, 35), T('8', 'Achtsaitig, tiefes Fis', 64, 59, 55, 50, 45, 40, 35, 30)], satz: ['PL010', 'PL013', 'PL017', 'NW026', 'NW036', 'NW046', 'NW059', 'NW080'] },
  western: { name: 'Westerngitarre', saiten: [...BLANK, ...BRONZE], blankBis: 2, mensur: 645, stimmungen: [...SECHS, T('dadgad', 'DADGAD', 62, 57, 55, 50, 45, 38)], satz: ['PL012', 'PL016', 'PB024', 'PB032', 'PB042', 'PB053'] },
  klassik: { name: 'Konzert, Flamenco', saiten: KLASSIK, blankBis: 3, mensur: 650, stimmungen: SECHS.slice(0, 4), satz: ['J4501', 'J4502', 'J4503', 'J4504', 'J4505', 'J4506'] },
  bass: { name: 'E-Bass', saiten: BASS, blankBis: 0, mensur: 864, stimmungen: [T('e', 'E-Standard', 43, 38, 33, 28), T('dropd', 'Drop D', 43, 38, 33, 26), T('d', 'Ganzton tiefer', 41, 36, 31, 26), T('5', 'Fünfsaitig, tiefes H', 43, 38, 33, 28, 23)], satz: ['XLB045', 'XLB065', 'XLB080', 'XLB105', 'XLB130'] }
};
const NAMEN = ['C', 'Cis', 'D', 'Es', 'E', 'F', 'Fis', 'G', 'As', 'A', 'B', 'H'];
export const tonName = t => NAMEN[((t % 12) + 12) % 12];
export const frequenz = t => 440 * 2 ** ((t - 69) / 12);
export const saite = (art, id) => ARTEN[art].saiten.find(s => s.id === id);

/** Zug in Kilogramm */
export const zug = (gewicht, mm, ton) => gewicht * (2 * mm / 25.4 * frequenz(ton)) ** 2 / 386.4 * 0.45359237;

/** Mensur je Saite, höchste zuerst. Verteilt wie im Griffbrett-Rechner gleichmäßig von Diskant nach Bass. */
export const mensuren = (n, diskant, bass = diskant) => Array.from({ length: n }, (_, i) => n < 2 ? diskant : diskant + (bass - diskant) * i / (n - 1));

/** Was eine blanke Stahlsaite aushalten muss, in N/mm². Hängt nur von Ton und Mensur ab, nicht von der Stärke. */
const belastung = (s, kg) => kg * 9.80665 / (Math.PI / 4 * (s.staerke * 0.0254) ** 2);
const REISST = 2000; // Faustwert, ab hier wird es für blanke Saiten knapp

export function berechne({ art, toene, saiten, diskant, bass }) {
  const m = mensuren(toene.length, diskant, bass);
  const zeilen = toene.map((ton, i) => {
    const s = saite(art, saiten[i]), kg = zug(s.gewicht, m[i], ton);
    return { ton, saite: s, mensur: m[i], kg, knapp: s.blank && s.staerke != null && belastung(s, kg) > REISST };
  });
  return { zeilen, gesamt: zeilen.reduce((n, z) => n + z.kg, 0) };
}

/** Auswahl für eine Saite: bei Konzertgitarren nur die Saite an dieser Stelle, sonst alle */
export const auswahl = (art, i) => ARTEN[art].saiten.filter(s => !s.saite || s.saite === i + 1);

/** Stärke, die dem gewünschten Zug am nächsten kommt */
export function passende(art, i, mm, ton, ziel) {
  const alle = auswahl(art, i), blankMax = art === 'western' ? 18 : 22;
  const nah = l => l.reduce((b, s) => Math.abs(zug(s.gewicht, mm, ton) - ziel) < Math.abs(zug(b.gewicht, mm, ton) - ziel) ? s : b);
  if (alle[0].saite) return nah(alle).id;
  const blank = alle.filter(s => s.blank && s.staerke <= blankMax), umwickelt = alle.filter(s => !s.blank);
  if (i >= ARTEN[art].blankBis || !blank.length) return nah(umwickelt).id;
  const b = nah(blank);
  // Reicht die dickste blanke Saite nicht, ist eine umwickelte besser
  return b === blank.at(-1) && zug(b.gewicht, mm, ton) < ziel * 0.93 ? nah([b, ...umwickelt]).id : b.id;
}
/** Satz, der sich anfühlt wie der Vergleich. Zusätzliche tiefe Saiten bekommen den Zug der tiefsten Vergleichssaite. */
export function wieVergleich({ art, toene, diskant, bass }, vergleich) {
  const m = mensuren(toene.length, diskant, bass);
  return toene.map((t, i) => passende(art, i, m[i], t, vergleich[Math.min(i, vergleich.length - 1)]));
}
export const gleichmaessig = (o, kg) => wieVergleich(o, [kg]);

/** Unterschied zum Vergleich in Worten. Unter 5 % ist kaum zu spüren. */
export function gefuehl(kg, vorher) {
  if (!vorher) return '';
  const p = Math.round((kg / vorher - 1) * 100);
  return Math.abs(p) < 5 ? 'gleich' : `${Math.abs(p)} % ${p > 0 ? 'fester' : 'lockerer'}`;
}
export function grundstellung(art) {
  const a = ARTEN[art], toene = a.stimmungen[0].toene;
  return { art, toene: [...toene], saiten: a.satz.slice(0, toene.length), diskant: a.mensur, bass: a.mensur };
}
/** Neue Stimmung: Saitenzahl anpassen, vorhandene Stärken behalten */
export const mitStimmung = (o, toene) => ({ ...o, toene: [...toene], saiten: toene.map((_, i) => o.saiten[i] || ARTEN[o.art].satz[i]) });
/** Gespeichertes prüfen, bevor es benutzt wird */
export const gueltig = o => !!(o && ARTEN[o.art] && Array.isArray(o.toene) && o.toene.length && o.toene.length <= 12 && o.toene.every(Number.isFinite) && o.toene.every((_, i) => saite(o.art, o.saiten?.[i])) && [o.diskant, o.bass].every(x => x >= 200 && x <= 1200));
export const zahl = x => x.toLocaleString('de-DE', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
export const alsText = o => `${ARTEN[o.art].name}, Mensur ${o.diskant === o.bass ? o.diskant : o.diskant + ' bis ' + o.bass} mm\n` + berechne(o).zeilen.map((z, i) => `${i + 1}. ${tonName(z.ton)}: ${z.saite.name}${z.saite.blank ? '' : ' umwickelt'}, ${zahl(z.kg)} kg`).join('\n');
