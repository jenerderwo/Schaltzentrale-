import { gemocht, paare, richtung, treffer, ueberblick, wiederentdecken, wochen } from './logik.js';

const ZEITRAEUME = [[14, '2 Wochen'], [30, '30 Tage'], [90, '3 Monate']];
const link = uri => { const m = /^spotify:track:(\w+)$/.exec(uri); return m && `https://open.spotify.com/track/${m[1]}`; };
const datum = d => new Date(d + 'T12:00').toLocaleDateString('de-DE', { day: 'numeric', month: 'short' });
const prozent = x => Math.round(x * 100) + ' %';

export default {
  id: 'geschmack',
  name: 'Musik-Rückblick',
  kurz: 'Zeigt, was dir an Musik gerade gefällt und wohin sich dein Geschmack bewegt.',
  stil: 'stil.css',
  seite(flaeche, w) {
    let tage = w.speicher.lies('_tage', 30);
    const zeichne = () => {
      const { heute, radio } = w.daten(), daten = { songs: radio?.songs, notizen: radio?.notizen, gewichte: radio?.gewichte };
      if (!(daten.songs?.length > 1)) { flaeche.innerHTML = '<div class="karte"><b>Noch keine Daten.</b><p>Der Rückblick liest den Hörkatalog mit, den das Radio lädt. Schalte zuerst unter „Übersicht“ das Radio ein und öffne es einmal.</p></div>'; return; }
      const f = { songs: daten.songs, heute, tage }, u = ueberblick(f), r = richtung(daten, heute, tage), t = treffer(f), p = paare(f), alt = wiederentdecken(f), likes = gemocht(f);
      const nachVeraenderung = [...r].sort((a, b) => b.veraenderung - a.veraenderung), auf = nachVeraenderung.filter(x => x.veraenderung > 0.05).slice(0, 4), ab = nachVeraenderung.filter(x => x.veraenderung < -0.05).slice(-4).reverse();
      const namen = l => l.map(x => `<li>${w.esc(x.name)}</li>`).join('');
      flaeche.innerHTML = `
        <div class="wahl" role="group" aria-label="Zeitraum">${ZEITRAEUME.map(([n, text]) => `<button type="button" data-tage="${n}" aria-pressed="${n === tage}">${text}</button>`).join('')}</div>
        <div class="karte"><div class="gross">${u.likes} von ${u.songs}</div>Songs haben dir gefallen${u.weg ? `, ${u.weg} nicht` : ''}. ${u.neueKuenstler} Künstler waren neu für dich.</div>
        <h2>Likes je Woche</h2>${balken(wochen({ ...f, anzahl: 8 }))}
        ${auf.length || ab.length ? `<h2>Wohin es sich bewegt</h2><div class="zwei">${auf.length ? `<div class="karte ruhig"><h3>Zieht dich mehr an</h3><ul>${namen(auf)}</ul></div>` : ''}${ab.length ? `<div class="karte"><h3>Zieht dich weniger an</h3><ul>${namen(ab)}</ul></div>` : ''}</div>` : ''}
        ${t.length ? `<h2>Was am ehesten trifft</h2><table><tr><th>Eigenschaft</th><th>Likes</th><th>Quote</th></tr>${t.slice(0, 8).map(x => `<tr><td>${w.esc(x.name)}</td><td>${x.likes} von ${x.songs}</td><td>${prozent(x.quote)}</td></tr>`).join('')}</table><p class="note">Nur Eigenschaften mit mindestens 5 Songs. Bei so wenigen Songs ist das ein Hinweis, kein Beweis.</p>` : ''}
        ${p.length ? `<h2>Zusammen besser</h2><ul class="list">${p.map(x => `<li><b>${w.esc(x.a)}</b> und <b>${w.esc(x.b)}</b><div class="sub">${prozent(x.quote)} Likes bei ${x.songs} Songs, ${Math.round(x.plus * 100)} Punkte mehr als einzeln</div></li>`).join('')}</ul>` : ''}
        ${alt ? `<h2>Wiederentdecken</h2>${song(alt, 'Gefiel dir am')}` : ''}
        ${likes.length ? `<details><summary>Alle ${likes.length} gemochten Songs</summary><ul class="list">${likes.map(x => `<li>${song(x, '')}</li>`).join('')}</ul></details>` : ''}`;
    };
    const song = (x, vor) => { const l = link(x.uri), text = `<b>${w.esc(x.titel)}</b><span class="sub">${w.esc(x.kuenstler)} · ${vor} ${datum(x.datum)}</span>`; return l ? `<a class="song" href="${l}" target="_blank" rel="noopener">${text}</a>` : `<div class="song">${text}</div>`; };
    flaeche.addEventListener('click', e => {
      const n = +e.target.closest('[data-tage]')?.dataset.tage;
      if (!n) return;
      tage = n; w.speicher.schreib('_tage', n); zeichne();
      flaeche.querySelector(`[data-tage="${n}"]`).focus();
    });
    w.beiAenderung(zeichne);
    zeichne();
  }
};
/** Säulen: ganze Höhe = gehörte Songs, kräftiger Teil = Likes */
function balken(reihe) {
  const B = 320, H = 110, hoch = Math.max(1, ...reihe.map(x => x.songs)), breit = B / reihe.length;
  return `<svg viewBox="0 0 ${B} ${H + 34}" role="img" aria-label="${reihe.map(x => `Woche bis ${datum(x.bis)}: ${x.likes} Likes, ${x.songs} Songs`).join('; ')}">${reihe.map((x, i) => {
    const hs = x.songs / hoch * H, hl = x.likes / hoch * H, l = i * breit + 4, b = breit - 8;
    return `<rect class="alle" x="${l}" y="${H + 14 - hs}" width="${b}" height="${hs}" rx="4"/><rect class="likes" x="${l}" y="${H + 14 - hl}" width="${b}" height="${hl}" rx="4"/><text x="${l + b / 2}" y="${H + 9 - hs}">${x.likes || ''}</text>${i % 2 ? `<text class="leise" x="${l + b / 2}" y="${H + 30}">${datum(x.bis)}</text>` : ''}`;
  }).join('')}</svg><p class="note">Kräftig: Likes. Hell: alle gehörten Songs.</p>`;
}
