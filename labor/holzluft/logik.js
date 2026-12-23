// Holzfeuchte und Holzbewegung nach dem Wood Handbook (US Forest Service, Kapitel 4 und 13).

/** Holzfeuchte in %, die sich bei Temperatur (°C) und Luftfeuchte (%) auf Dauer einstellt */
export function holzfeuchte(grad, luft) {
  if (!Number.isFinite(grad) || !Number.isFinite(luft) || grad < -10 || grad > 60 || luft < 1 || luft > 98) return null;
  const w = 349 + 1.29 * grad + 0.0135 * grad ** 2, k = 0.805 + 0.000736 * grad - 0.00000273 * grad ** 2;
  const k1 = 6.27 - 0.00938 * grad - 0.000303 * grad ** 2, k2 = 1.91 + 0.0407 * grad - 0.000293 * grad ** 2, a = k * luft / 100;
  return 1800 / w * (a / (1 - a) + (k1 * a + 2 * k1 * k2 * a * a) / (1 + k1 * a + k1 * k2 * a * a));
}

/** Schwinden je Prozent Holzfeuchte: stehende Jahresringe (radial) und liegende (tangential). Tabelle 13-5. */
export const HOELZER = {
  sitka: ['Sitkafichte', 0.00148, 0.00263], engelmann: ['Engelmannfichte', 0.0013, 0.00248], zeder: ['Rotzeder', 0.00111, 0.00234],
  ahorn: ['Ahorn, hart', 0.00165, 0.00353], mahagoni: ['Mahagoni', 0.00172, 0.00238], khaya: ['Khaya', 0.00141, 0.00201]
};
/** Breitenänderung in mm quer zur Faser. Gilt zwischen 6 und 14 % Holzfeuchte gut, darüber hinaus grob. */
export const bewegung = (holz, breite, von, nach, liegend = false) => breite * HOELZER[holz][liegend ? 2 : 1] * (nach - von);

/** Wasser in der Luft in g/m³ (Magnus-Formel) */
const saettigung = grad => 6.112 * Math.exp(17.62 * grad / (243.12 + grad));
export const wasser = (grad, luft) => 216.7 * saettigung(grad) * luft / 100 / (273.15 + grad);
/** Luftfeuchte drinnen, wenn Außenluft hereinkommt und nur erwärmt wird. Menschen und nasse Dinge machen es feuchter, das ist also die untere Grenze. */
export const drinnen = (aussenGrad, aussenLuft, innenGrad) => Math.min(100, saettigung(aussenGrad) * aussenLuft / saettigung(innenGrad) * (273.15 + innenGrad) / (273.15 + aussenGrad));
export const taupunkt = (grad, luft) => { const g = Math.log(luft / 100) + 17.62 * grad / (243.12 + grad); return 243.12 * g / (17.62 - g); };

/** Einschätzung für Arbeiten an Decke und Boden. Üblich sind 45 bis 50 %. */
export function urteil(luft) {
  if (luft < 35) return { art: 'wichtig', kurz: 'Zu trocken', text: 'Leim jetzt keine Decke, keinen Boden und keine Balken. Was du trocken verleimst, wölbt sich später bei normaler Luft. Fertige Instrumente gehören in den Koffer mit Befeuchter.' };
  if (luft < 42) return { art: '', kurz: 'Eher trocken', text: 'Für Hals und Kleinteile in Ordnung. Decke und Boden besser erst, wenn es feuchter ist.' };
  if (luft <= 52) return { art: 'ruhig', kurz: 'Gut zum Leimen', text: 'Decke, Boden und Balken kannst du jetzt verleimen.' };
  if (luft <= 62) return { art: '', kurz: 'Eher feucht', text: 'Decke und Boden besser später. Feucht verleimtes Holz kann im Winter reißen.' };
  return { art: 'wichtig', kurz: 'Zu feucht', text: 'Leim jetzt keine Decke und keinen Boden. Das Holz ist breiter als später und kann beim Trocknen reißen. Auch Lack trocknet schlecht.' };
}

/** Antwort von open-meteo in Tage umformen: niedrigste Luftfeuchte drinnen zur Tagesmitte (9 bis 18 Uhr) */
export function tageAus(antwort, innenGrad, heute) {
  const h = antwort?.hourly, tage = new Map();
  if (!Array.isArray(h?.time) || !Array.isArray(h.temperature_2m) || !Array.isArray(h.relative_humidity_2m)) return [];
  h.time.forEach((t, i) => {
    const grad = h.temperature_2m[i], luft = h.relative_humidity_2m[i], std = +t.slice(11, 13), tag = t.slice(0, 10);
    if (tag < heute || std < 9 || std > 18 || !Number.isFinite(grad) || !Number.isFinite(luft)) return;
    tage.set(tag, [...tage.get(tag) || [], { grad, luft, innen: drinnen(grad, luft, innenGrad) }]);
  });
  const mittel = (l, f) => l.reduce((n, x) => n + x[f], 0) / l.length;
  return [...tage].map(([tag, l]) => ({ tag, grad: mittel(l, 'grad'), luft: mittel(l, 'luft'), innen: mittel(l, 'innen') }));
}
/** Unterschied zwischen geschätzter und gemessener Feuchte aus Davids letzten Messungen, damit die Vorschau zur Werkstatt passt */
export function versatz(messungen) {
  const l = messungen.filter(m => Number.isFinite(m.geschaetzt) && Number.isFinite(m.gemessen)).slice(-5);
  return l.length ? l.reduce((n, m) => n + m.gemessen - m.geschaetzt, 0) / l.length : 0;
}
export const begrenzt = x => Math.min(95, Math.max(5, x));
export const zahl = t => { const s = String(t ?? '').trim().replace(',', '.'); return /^-?\d*\.?\d+$/.test(s) ? +s : NaN; };
export const de = (x, n = 1) => (Object.is(Math.round(x * 10 ** n), -0) ? 0 : x).toLocaleString('de-DE', { maximumFractionDigits: n });
export const tagName = (tag, heute) => { const [j, m, t] = tag.split('-').map(Number), n = Math.round((Date.parse(tag) - Date.parse(heute)) / 864e5); return ['Heute', 'Morgen'][n] || ['So', 'Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa'][new Date(j, m - 1, t).getDay()]; };
