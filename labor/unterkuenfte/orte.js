// Vom getippten Ort zum Punkt auf der Karte. Ohne Darstellung, ohne Netz.
export const KARTE = 'https://tile.openstreetmap.org', SUCHE = 'https://geocoding-api.open-meteo.com';
export const ortsUrl = name => `${SUCHE}/v1/search?name=${encodeURIComponent(name)}&count=10&language=de&format=json`;
const glatt = s => String(s || '').toLowerCase().trim();

/**
 * „Seeweg 5, 12345 Musterdorf, Italien“ → { namen: ['Musterdorf', 'Italien'], plz: '12345', teile: […] }
 * Straßen mit Hausnummer fallen weg: Sie helfen der Ortssuche nicht und gehen niemanden etwas an.
 */
export function suchbegriffe(ort) {
  const teile = String(ort || '').split(/[,;/()\n]/).map(t => t.trim()).filter(Boolean);
  let plz = '';
  const vorn = [], namen = [];
  for (const t of teile) {
    const m = /^(?:[A-Z]{1,2}-)?(\d{4,5})\s+(\D+)$/i.exec(t);
    if (m) { plz = m[1]; vorn.push(m[2].trim()); } else if (!/\d/.test(t)) namen.push(t);
  }
  const alle = [...vorn, ...namen], kurz = alle.flatMap(n => n.split(/\s+(?:bei|nahe|in)\s+/i)).filter(n => !alle.includes(n));
  return { namen: [...new Set([...alle, ...kurz])].filter(n => n.length > 1).slice(0, 3), plz, teile: alle.map(glatt) };
}

/** Antwort der Ortssuche → Vorschläge, der wahrscheinlichste zuerst. Gleichnamige Orte trennen Postleitzahl, Land und Region. */
export function vorschlaege(antwort, { plz, teile }) {
  const punkte = r => (plz && r.postcodes?.includes(plz) ? 4 : 0) + ([r.country, r.admin1, r.admin2, r.admin3].some(x => x && glatt(x) !== glatt(r.name) && teile.includes(glatt(x))) ? 3 : 0) + (teile.includes(glatt(r.name)) ? 1 : 0);
  return (antwort?.results || []).filter(r => Number.isFinite(r.latitude) && Number.isFinite(r.longitude))
    .map((r, i) => ({ r, i, p: punkte(r) })).sort((a, b) => b.p - a.p || a.i - b.i)
    .map(({ r }) => ({ lat: +r.latitude.toFixed(5), lon: +r.longitude.toFixed(5), text: [...new Set([r.name, r.admin1, r.country].filter(Boolean))].join(', ') }));
}

/** Unterkünfte am selben Punkt teilen sich eine Markierung, sonst läge eine unter der anderen. */
export function gruppen(liste) {
  const g = new Map();
  for (const u of liste) if (u.pos) { const k = u.pos.lat.toFixed(3) + ' ' + u.pos.lon.toFixed(3); g.set(k, [...g.get(k) || [], u]); }
  return [...g].map(([key, wer]) => ({ key, lat: wer[0].pos.lat, lon: wer[0].pos.lon, wer }));
}

/** Luftlinie in Kilometern. */
export function entfernung(a, b) {
  const g = Math.PI / 180, x = Math.sin((b.lat - a.lat) * g / 2) ** 2 + Math.cos(a.lat * g) * Math.cos(b.lat * g) * Math.sin((b.lon - a.lon) * g / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(Math.min(1, x)));
}
/** Die nächsten Unterkünfte zu einem Ziel → [{ u, km }] */
export const inDerNaehe = (liste, ziel, n = 5) => liste.filter(u => u.pos).map(u => ({ u, km: Math.round(entfernung(ziel, u.pos)) })).sort((a, b) => a.km - b.km).slice(0, n);
