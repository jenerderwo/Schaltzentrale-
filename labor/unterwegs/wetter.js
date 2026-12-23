// Wetter für einen Zeitraum aus der stündlichen Vorhersage von Open-Meteo. Reine Rechnung.
const FELDER = ['temperature_2m', 'apparent_temperature', 'precipitation_probability', 'precipitation', 'snowfall', 'weather_code', 'wind_gusts_10m'];

/** Nur der auf 0,1 Grad gerundete Ort geht hinaus, die Höhe macht die Temperatur trotzdem brauchbar. */
export const vorhersageUrl = o => `https://api.open-meteo.com/v1/forecast?latitude=${o.breite.toFixed(1)}&longitude=${o.laenge.toFixed(1)}${Number.isFinite(o.hoehe) ? '&elevation=' + Math.round(o.hoehe) : ''}&hourly=${FELDER.join(',')}&timezone=Europe%2FBerlin&forecast_days=2`;
export const ortsUrl = name => `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(name)}&count=5&language=de&format=json`;
export const orteAus = r => (r?.results || []).filter(x => Number.isFinite(x.latitude) && Number.isFinite(x.longitude))
  .map(x => ({ name: x.name, zusatz: [x.admin1, x.country_code].filter(Boolean).join(', '), breite: Math.round(x.latitude * 10) / 10, laenge: Math.round(x.longitude * 10) / 10, hoehe: x.elevation }));

/** Antwort → [{ zeit: 'JJJJ-MM-TTThh:mm', temp, gefuehlt, regenP, regen, schnee, code, boeen }] */
export function stunden(r) {
  const h = r?.hourly;
  if (!Array.isArray(h?.time)) return [];
  const wert = (feld, i) => { const x = h[feld]?.[i]; return typeof x === 'number' ? x : null; };
  return h.time.map((zeit, i) => ({ zeit, temp: wert('temperature_2m', i), gefuehlt: wert('apparent_temperature', i), regenP: wert('precipitation_probability', i), regen: wert('precipitation', i), schnee: wert('snowfall', i), code: wert('weather_code', i), boeen: wert('wind_gusts_10m', i) }))
    .filter(s => s.temp !== null);
}

const minuteVon = (zeit, tag) => (Date.parse(zeit.slice(0, 10) + 'T00:00Z') - Date.parse(tag + 'T00:00Z')) / 60000 + +zeit.slice(11, 13) * 60 + +zeit.slice(14, 16);
const max = l => Math.max(0, ...l.filter(x => x !== null));
const GEFRIEREND = [56, 57, 66, 67], GEWITTER = [95, 96, 97, 99], SCHNEE = [71, 73, 75, 77, 85, 86];
export const grad = t => String(Math.round(t) || 0).replace('-', '−') + '°';

/** Wetter zwischen zwei Minuten eines Tages, null ohne Daten */
export function wetterFuer(liste, tag, von, bis) {
  const l = liste.map(s => ({ ...s, m: minuteVon(s.zeit, tag) }));
  // Regen und Schnee gelten jeweils für die Stunde VOR der angegebenen Zeit, Temperatur und Wind für den Zeitpunkt.
  const summe = l.filter(s => s.m > von && s.m - 60 < Math.max(bis, von + 1)), punkt = l.filter(s => s.m > von - 60 && s.m < Math.max(bis, von + 1) + 60);
  if (!summe.length || !punkt.length) return null;
  const start = punkt.reduce((a, b) => Math.abs(b.m - von) < Math.abs(a.m - von) ? b : a);
  const temp = start.temp, regenP = max(summe.map(s => s.regenP)), regen = max(summe.map(s => s.regen)), schnee = max(summe.map(s => s.schnee)), boeen = Math.round(max(punkt.map(s => s.boeen)));
  const codes = punkt.map(s => s.code), kaelteste = Math.min(...punkt.map(s => s.temp));
  const vorher = l.filter(s => s.m <= von && s.m > von - 720).reduce((n, s) => n + (s.regen || 0), 0);
  const nass = regenP >= 50 || regen >= .3, vielleicht = !nass && (regenP >= 30 || regen >= .1);
  let art = 'trocken', wort = 'trocken';
  if (codes.some(c => GEFRIEREND.includes(c)) || (kaelteste <= .5 && vorher + regen >= .2 && !(schnee > 0))) { art = 'glatt'; wort = 'es kann glatt sein'; }
  else if (codes.some(c => GEWITTER.includes(c)) && (nass || vielleicht)) { art = 'gewitter'; wort = 'Gewitter möglich'; }
  else if ((nass || vielleicht) && (schnee > 0 || (codes.some(c => SCHNEE.includes(c)) && temp <= 2))) { art = 'schnee'; wort = nass ? 'Schnee' : 'vielleicht Schnee'; }
  else if (nass) { art = 'regen'; wort = regenP ? `Regen wahrscheinlich (${regenP} %)` : 'Regen'; }
  else if (vielleicht) { art = 'vielleicht'; wort = regenP ? `vielleicht Regen (${regenP} %)` : 'vielleicht Regen'; }
  const sturm = boeen >= 55;
  return { art, temp, gefuehlt: start.gefuehlt ?? temp, regenP, boeen, sturm, text: `${grad(temp)}, ${wort}${sturm ? `, Böen bis ${boeen} km/h` : ''}` };
}

/** Ein Satz für alle noch kommenden Wege: [{ zeit: 'h:mm', wetter }]. Leer, wenn es nichts zu sagen gibt. */
export function rat(wege) {
  const l = wege.filter(w => w.wetter);
  if (!l.length) return '';
  const um = arten => l.filter(w => arten.includes(w.wetter.art)).map(w => w.zeit);
  const liste = x => x.length === l.length && l.length > 1 ? 'auf allen Wegen' : `auf dem Weg um ${x.length > 1 ? x.slice(0, -1).join(', ') + ' und ' + x.at(-1) : x[0]}`;
  const saetze = [], glatt = um(['glatt']), nass = um(['regen', 'gewitter', 'schnee']), offen = um(['vielleicht']);
  if (glatt.length) saetze.push(`Plane mehr Zeit ein, es kann ${liste(glatt)} glatt sein.`);
  if (nass.length) saetze.push(`Nimm etwas gegen Nässe mit, ${liste(nass)} wird es ungemütlich.`);
  else if (offen.length) saetze.push(`Eine Regenjacke schadet nicht, ${liste(offen)} ist Regen möglich.`);
  const sturm = l.filter(w => w.wetter.sturm).map(w => w.zeit);
  if (sturm.length) saetze.push(`Es wird stürmisch, ${liste(sturm)}.`);
  const kalt = Math.min(...l.map(w => w.wetter.gefuehlt)), warm = Math.max(...l.map(w => w.wetter.temp)), kuehl = Math.min(...l.map(w => w.wetter.temp));
  if (kalt <= -5) saetze.push(`Zieh dich warm an, es fühlt sich an wie ${grad(kalt)}.`);
  if (!saetze.length && kuehl >= 3 && l.every(w => w.wetter.boeen < 45)) return `Gutes Fahrradwetter: alle Wege trocken, ${grad(kuehl)}${Math.round(warm) === Math.round(kuehl) ? '' : ' bis ' + grad(warm)}.`;
  return saetze.join(' ');
}
