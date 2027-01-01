import { alsText, jeNacht, karte, nachtHinweis, naechte, pruefe, suche } from './logik.js';
import { euro } from './geld.js';

const WIEDER = { ja: 'Wieder hin', vielleicht: 'Vielleicht wieder', nein: 'Nie wieder' };
export default {
  id: 'unterkuenfte',
  name: 'Unterkünfte',
  kurz: 'Hält fest, wo ihr gut geschlafen habt, was es gekostet hat und ob ihr wieder hinwollt.',
  stil: 'stil.css',
  hosts: [],
  seite(flaeche, w) {
    const s = w.speicher, $ = q => flaeche.querySelector(q);
    const alle = () => s.namen().filter(n => n.startsWith('u-')).map(n => s.lies(n)).filter(Boolean);
    let offen = '', frage = '', form = null; // form: Eintrag, der gerade bearbeitet wird
    const datum = d => d.split('-').reverse().join('.');
    const unter = u => [u.ort, u.von && u.von.slice(0, 4), u.preis !== null && jeNacht(u) === null && `${euro(u.preis)} zusammen`].filter(Boolean).join(' · ');
    const nacht = u => jeNacht(u) === null ? '' : `<span class="nacht"><b>${w.esc(euro(jeNacht(u)))}</b> pro Nacht</span>`;
    function liste() {
      const l = suche(alle(), frage);
      $('#treffer').innerHTML = l.map(u => `<li data-id="${w.esc(u.id)}"><button type="button" class="eintrag" aria-expanded="${offen === u.id}"><span><b>${w.esc(u.name)}</b>${u.kurz ? `<span class="kurz">${w.esc(u.kurz)}</span>` : ''}<span class="sub">${w.esc(unter(u))}</span>${nacht(u)}</span><span class="marke ${u.wieder}">${WIEDER[u.wieder]}</span></button>
        ${offen === u.id ? `<div>${u.gut ? `<p><b>Gut:</b> ${w.esc(u.gut)}</p>` : ''}${u.schlecht ? `<p><b>Nicht so gut:</b> ${w.esc(u.schlecht)}</p>` : ''}${u.von ? `<p class="sub">${datum(u.von)}${u.bis ? ` bis ${datum(u.bis)}, ${naechte(u)} ${naechte(u) === 1 ? 'Nacht' : 'Nächte'}` : ''}${u.preis !== null ? `, zusammen ${euro(u.preis)}` : ''}</p>` : ''}
          <div class="knoepfe">${u.link ? `<a class="btn" href="${w.esc(u.link)}" target="_blank" rel="noopener noreferrer">Seite öffnen</a>` : ''}<a class="btn leise" href="${w.esc(karte(u))}" target="_blank" rel="noopener noreferrer">Karte</a><button type="button" class="btn leise" data-a="teilen">Schicken</button><button type="button" class="btn leise" data-a="aendern">Ändern</button><button type="button" class="btn leise" data-a="loeschen">Löschen</button></div></div>` : ''}</li>`).join('') || `<li class="note">${frage ? 'Dazu gibt es nichts.' : 'Noch keine Unterkunft festgehalten.'}</li>`;
    }
    function zeichne() {
      if (!form) {
        flaeche.innerHTML = `${alle().length > 4 ? `<input id="suche" type="search" placeholder="Ort, Name oder z. B. Sauna" aria-label="Unterkünfte durchsuchen" value="${w.esc(frage)}">` : ''}<ul class="list" id="treffer"></ul><div class="knoepfe"><button type="button" class="btn" data-a="neu">Unterkunft festhalten</button></div>`;
        return liste();
      }
      const u = form, feld = (n, t, m = '') => `<label for="${n}">${t}</label><input id="${n}" name="${n}" value="${w.esc(u[n] ?? '')}" ${m}>`;
      flaeche.innerHTML = `<form autocomplete="off">${feld('name', 'Name', 'maxlength="100" required')}<label for="kurz">Kurze Beschreibung</label><textarea id="kurz" name="kurz" rows="2" maxlength="300" placeholder="z. B. kleines Haus am Waldrand, Platz für vier">${w.esc(u.kurz)}</textarea>${feld('ort', 'Ort', 'maxlength="100"')}
        <label>Wieder hin?</label><div class="drei">${Object.entries(WIEDER).map(([k, t]) => `<label class="wahl"><input type="radio" name="wieder" value="${k}"${(u.wieder || 'ja') === k ? ' checked' : ''}><span>${t}</span></label>`).join('')}</div>
        <label for="gut">Was war gut?</label><textarea id="gut" name="gut" rows="2" maxlength="1000">${w.esc(u.gut)}</textarea><label for="schlecht">Was nicht?</label><textarea id="schlecht" name="schlecht" rows="2" maxlength="1000">${w.esc(u.schlecht)}</textarea>
        <div class="paar"><div>${feld('von', 'Anreise', 'type="date"')}</div><div>${feld('bis', 'Abreise', 'type="date"')}</div></div>${feld('preis', 'Preis zusammen in €', 'inputmode="decimal"')}<p class="note" id="jeNacht" role="status"></p>${feld('link', 'Link', 'inputmode="url" maxlength="500"')}
        <p class="meldung" id="fehler" role="alert"></p><div class="knoepfe"><button class="btn">Sichern</button><button type="button" class="btn leise" data-a="abbrechen">Abbrechen</button></div></form>`;
      if (typeof u.preis === 'number') $('#preis').value = String(u.preis).replace('.', ',');
      rechne();
    }
    const rechne = () => { $('#jeNacht').textContent = nachtHinweis({ preis: $('#preis').value, von: $('#von').value, bis: $('#bis').value }); };
    const TUN = {
      neu: () => { form = {}; zeichne(); $('#name').focus(); }, abbrechen: () => { form = null; zeichne(); },
      aendern: id => { form = s.lies('u-' + id); zeichne(); },
      loeschen: id => { const alt = s.lies('u-' + id); s.loesche('u-' + id); offen = ''; zeichne(); w.melde(`„${alt.name}“ gelöscht`, () => { s.schreib('u-' + id, alt); if (!w.ende.aborted && !form) zeichne(); }); },
      async teilen(id) { const text = alsText(s.lies('u-' + id)); try { if (navigator.share) await navigator.share({ text }); else { await navigator.clipboard.writeText(text); w.melde('Kopiert'); } } catch (e) { if (e.name !== 'AbortError') w.melde('Das hat nicht geklappt.'); } }
    };
    flaeche.addEventListener('click', e => {
      const b = e.target.closest('button'); if (!b) return;
      const id = b.closest('[data-id]')?.dataset.id;
      if (b.dataset.a) return TUN[b.dataset.a](id);
      if (id) { offen = offen === id ? '' : id; liste(); }
    });
    flaeche.addEventListener('input', e => { if (e.target.id === 'suche') { frage = e.target.value; liste(); } else if (form) rechne(); });
    flaeche.addEventListener('submit', e => {
      e.preventDefault();
      const r = pruefe(Object.fromEntries(new FormData(e.target)));
      if (r.fehler) { $('#fehler').textContent = r.fehler; return; }
      const id = form.id || Date.now().toString(36) + 'u';
      s.schreib('u-' + id, { ...r.u, id }); form = null; offen = id; zeichne(); w.melde('Gesichert');
    });
    w.beiAenderung(() => { if (!form) liste(); });
    // Aus „Teilen“ geöffnet: gleich vorausfüllen
    const { titel = '', link = '' } = w.start || {};
    if (titel || link) form = { name: String(titel).slice(0, 100), link: String(link).slice(0, 500) };
    zeichne();
  }
};
