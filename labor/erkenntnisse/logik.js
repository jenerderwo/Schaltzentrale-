// Erkenntnisse aus vergangenen Reisen. Quelle ist ein Abschnitt in einem gemeinsamen Google-Dokument, hier wird er nur gedeutet.
// Aufbau: Überschrift mit „Erkenntnisse“, darunter je Reise eine Überschrift (oder „Name:“) und die Punkte. Der Abschnitt endet bei der Überschrift „Listen …“.
const kurz = s => String(s ?? '').replace(/\s+/g, ' ').trim();
const istTitel = a => a.titel || /^[^:]{1,40}:$/.test(kurz(a.text));
const ENDE = /^(pack)?listen\b|^immer:?$/i;
const gleich = (a, b) => a.toLowerCase() === b.toLowerCase();

export const istErkenntnisDokument = titel => /erkenntnis/i.test(titel);
/** Absätze vom Skript → { abschnitt: { roh, nr } oder null, reisen: [{ name, roh, nr, punkte: [{ text, roh, nr, liste }] }] }. Durchgestrichenes gilt nicht mehr. */
export function deute(absaetze = []) {
  const r = { abschnitt: null, reisen: [] };
  let reise = null;
  for (const [nr, a] of absaetze.entries()) {
    const roh = kurz(a.text);
    if (!roh) continue;
    if (!istTitel(a)) { if (reise && !a.durch) reise.punkte.push({ text: roh.replace(/^[-•*]\s+/, ''), roh, nr, liste: reise.kopf }); continue; }
    // Der Dokumenttitel enthält das Wort auch: Es zählt die letzte solche Überschrift, unter der noch keine Reise steht.
    if (/erkenntnis/i.test(roh) && !r.reisen.length) { r.abschnitt = { roh, nr }; reise = null; continue; }
    if (!r.abschnitt) continue;
    if (ENDE.test(roh)) break;
    const name = roh.replace(/:$/, '');
    reise = r.reisen.find(x => gleich(x.name, name));
    if (!reise) r.reisen.push(reise = { name, roh, nr, punkte: [] });
    reise.kopf = name; // so heißt die Überschrift, unter der die nächsten Punkte stehen
  }
  return r;
}
/** Name einer neuen Reise so, dass das Dokument ihn als Überschrift erkennt */
export const reiseName = s => kurz(String(s || '').replace(/:/g, ' ')).slice(0, 39).trim();

/**
 * Noch nicht Übertragenes schon anzeigen. warten: [{ uuid, kopf, reise, text, alt }]
 * alt: { roh, nr, liste } des bisherigen Punkts beim Ändern und Löschen; ohne text wird nur gelöscht.
 */
export function mitWartenden(g, warten) {
  const reisen = g.reisen.map(r => ({ ...r, punkte: [...r.punkte] }));
  for (const b of warten) {
    if (b.alt) for (const r of reisen) r.punkte = r.punkte.filter(p => p.nr !== b.alt.nr || p.roh !== b.alt.roh);
    if (!b.text) continue;
    let r = reisen.find(x => gleich(x.name, b.reise));
    if (!r) reisen.unshift(r = { name: b.reise, punkte: [] });
    if (!r.punkte.some(p => gleich(p.text, b.text))) r.punkte.push({ text: b.text, wartet: true });
  }
  return reisen;
}
/** Alle Wörter müssen im Punkt oder im Namen der Reise vorkommen. → [{ reise, punkt }] */
export function suche(reisen, frage) {
  const w = frage.toLowerCase().split(/\s+/).filter(Boolean);
  return w.length ? reisen.flatMap(r => r.punkte.map(punkt => ({ reise: r.name, punkt }))).filter(x => { const t = (x.reise + ' ' + x.punkt.text).toLowerCase(); return w.every(y => t.includes(y)); }) : [];
}
/**
 * Befehle für das Skript. Gibt es die Reise noch nicht, kommt zuerst einmal ihre Überschrift.
 * Ändern heißt: alten Punkt durchstreichen, neuen dazuschreiben. So geht im gemeinsamen Dokument nichts verloren.
 */
export function befehle(g, warten) {
  const r = [], neu = new Map(), streiche = (uuid, alt) => r.push({ uuid, art: 'haken', an: true, roh: alt.roh, nr: alt.nr, liste: alt.liste, einzig: g.reisen.flatMap(x => x.punkte).filter(p => p.roh === alt.roh).length === 1 });
  for (const b of warten) {
    if (!b.text) { streiche(b.uuid, b.alt); continue; }
    if (b.alt) streiche(b.uuid + '-alt', b.alt);
    const da = g.reisen.find(x => gleich(x.name, b.reise)), schluessel = b.reise.toLowerCase();
    if (!da && !neu.has(schluessel)) { neu.set(schluessel, b.reise + ':'); r.push({ uuid: b.kopf, art: 'neu', titel: g.abschnitt.roh, nr: g.abschnitt.nr, text: b.reise + ':' }); }
    r.push({ uuid: b.uuid, art: 'neu', titel: da ? da.roh : neu.get(schluessel), nr: da ? da.nr : g.abschnitt.nr + 2, text: b.text });
  }
  return r;
}
