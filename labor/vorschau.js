// Zeigt ein einzelnes Experiment mit Beispieldaten, ohne App und ohne echte Dienste. Aufruf: labor/<id>/vorschau.html
import { anwenden } from '../logik/befehle.js';
import { beispiel } from './beispiel.js';
import { flaeche, werkzeugFuer } from './werkzeug.js';

const id = document.body.dataset.modul, ordner = `labor/${id}`;
const { default: modul } = await import(`./${id}/modul.js`);
document.body.style.cssText = 'overflow:auto;height:auto;padding:16px';
document.body.innerHTML = `<div class="in"><h1>${modul.name}</h1><p class="note">Vorschau mit erfundenen Daten. ${modul.kurz}</p><div id="seite"></div>${modul.karte ? '<h2>Karte auf „Heute“</h2><div class="laborKarte" id="karte"></div>' : ''}</div><div class="toast" id="toast" hidden></div>`;
let stand = { ...beispiel(), ...modul.beispiel };
window.gesendet = []; // für automatische Tests: was das Experiment ausgelöst hat
const alle = [];
function melde(text, zurueck) {
  const t = document.getElementById('toast');
  t.innerHTML = '<span></span>' + (zurueck ? '<button type="button">Rückgängig</button>' : '');
  t.firstChild.textContent = text; t.hidden = false;
  if (zurueck) t.querySelector('button').onclick = () => { zurueck(); t.hidden = true; };
  clearTimeout(melde.t); melde.t = setTimeout(() => { t.hidden = true; }, 4800);
}
const app = {
  daten: () => stand, melde, istAn: () => true, oeffnen: (_, id) => { melde(`Hier würde sich „${id}“ öffnen.`); return true; }, schliessen: () => melde('Hier würde sich das Experiment schließen.'),
  aendern(befehle, text) {
    const vorher = stand;
    const liste = [befehle].flat().map(b => ({ uuid: crypto.randomUUID(), ...b }));
    window.gesendet.push(...liste);
    stand = { ...stand, ...anwenden(stand, liste) };
    alle.forEach(a => a.geaendert());
    melde(text, () => { stand = vorher; alle.forEach(a => a.geaendert()); });
  },
  async skript(name, anfrage) {
    window.gesendet.push({ skript: name, anfrage });
    if (modul.skriptBeispiel) return structuredClone(await modul.skriptBeispiel(anfrage));
    throw new Error('Das Google-Skript kennt dieses Experiment noch nicht.');
  }
};
for (const teil of ['seite', 'karte']) {
  if (!modul[teil]) continue;
  const z = werkzeugFuer(id, app, Object.fromEntries(new URLSearchParams(location.search)));
  z.erlaube(modul.hosts);
  alle.push(z);
  await modul[teil](await flaeche(document.getElementById(teil), ordner, modul.stil), z.werkzeug);
}
document.body.dataset.bereit = 'ja';
