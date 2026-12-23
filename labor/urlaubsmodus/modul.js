import { imWeg, kurz, lage, liegenGeblieben, pruefe, verlegt, ziele } from './logik.js';
import { plusTage } from './tage.js';

export default {
  id: 'urlaubsmodus',
  name: 'Urlaubsmodus',
  kurz: 'Räumt vor der Reise deine Aufgaben aus dem Weg und lässt Abläufe bis zur Rückkehr ruhen.',
  stil: 'stil.css',
  hosts: [],
  seite(flaeche, w) {
    const s = w.speicher, $ = q => flaeche.querySelector(q), heute = () => w.daten().heute;
    let skript = s.lies('_skript'), meldung = '', aendern = false, beschaeftigt = false, gesperrt = 0; // skript: { bis, eingerichtet } oder null = noch keine Antwort
    async function frage(a) {
      beschaeftigt = true;
      try {
        const r = await w.skript(a);
        if (typeof r?.bis !== 'string') throw new Error('alt');
        skript = { bis: r.bis, eingerichtet: r.eingerichtet }; s.schreib('_skript', skript); meldung = '';
        return true;
      } catch { meldung = a.art === 'setzen' ? 'Das hat nicht geklappt. An den Abläufen hat sich nichts geändert.' : 'Ob gerade etwas ruht, lässt sich erst sagen, wenn das Google-Skript auf dem neuen Stand und erreichbar ist.'; return false; }
      finally { beschaeftigt = false; if (!w.ende.aborted) zeichne(); }
    }
    const aufgaben = (liste, knoepfe) => `<ul class="list">${liste.map(a => `<li data-id="${w.esc(a.id)}"><b>${w.esc(a.inhalt)}</b><span class="sub">${kurz(a.faellig)}${a.faellig.slice(11) ? ' um ' + a.faellig.slice(11) : ''}${a.serie ? ', wiederkehrend' : ''}</span><div class="knoepfe">${knoepfe}</div></li>`).join('')}</ul>`;
    function zeichne() {
      const plan = s.lies('plan'), h = heute(), l = lage(plan, skript?.bis || '', h), alle = w.daten().aufgaben;
      if (aendern && $('form')) return;
      const formular = `<form autocomplete="off"><div class="paar"><div><label for="von">Erster Tag</label><input id="von" type="date" value="${plan && plan.bis >= h ? plan.von : ''}" required></div><div><label for="bis">Letzter Tag</label><input id="bis" type="date" value="${plan && plan.bis >= h ? plan.bis : ''}" required></div></div><p class="meldung" id="fehler" role="alert"></p><div class="knoepfe"><button class="btn">Merken</button>${aendern ? '<button type="button" class="btn leise" data-a="abbrechen">Abbrechen</button>' : ''}</div></form>`;
      const schalter = l === 'an' ? '<button type="button" class="btn leise breit" data-a="aus">Pause beenden</button>' : l === 'faellig' ? '<button type="button" class="btn breit" data-a="an">Abläufe ruhen lassen</button>' : '';
      const weg = plan && ['geplant', 'faellig', 'an'].includes(l) ? imWeg(alle, plan) : [], rest = plan && l === 'zurueck' ? liegenGeblieben(alle, plan, h) : [];
      const kopf = {
        aus: () => `<p>Wann bist du weg? Dann zeige ich dir, was in diese Zeit fällt.</p>${formular}`,
        geplant: () => `<div class="karte wichtig"><div class="gross">${kurz(plan.von)} bis ${kurz(plan.bis)}</div><p>Am ersten Tag kannst du hier die Abläufe ruhen lassen.</p></div>`,
        faellig: () => `<div class="karte wichtig"><div class="gross">Bis ${kurz(plan.bis)} weg</div><p>Die Abläufe laufen noch normal weiter.</p></div>${schalter}`,
        an: () => `<div class="karte ruhig"><div class="gross">Ruhe bis ${kurz(skript.bis)}</div><p>Danach läuft alles von selbst wieder an.</p></div>${schalter}`,
        zurueck: () => `<div class="karte ruhig"><div class="gross">Willkommen zurück</div><p>${rest.length ? `${rest.length} ${rest.length === 1 ? 'Aufgabe ist' : 'Aufgaben sind'} liegen geblieben.` : 'Es ist nichts liegen geblieben.'}</p></div>`
      }[l]();
      flaeche.innerHTML = `<p class="note" role="status"${meldung ? '' : ' hidden'}>${w.esc(meldung)}</p>${aendern ? formular : kopf}
        ${aendern || !weg.length ? '' : `<h2>Fällt in deinen Urlaub</h2>${aufgaben(weg, ziele(plan, h).map(z => `<button type="button" class="btn leise" data-tag="${z.tag}">${z.text} (${kurz(z.tag)})</button>`).join(''))}`}
        ${!aendern && plan && ['geplant', 'faellig'].includes(l) && !weg.length ? '<p class="note">In deinen Urlaub fällt keine Aufgabe.</p>' : ''}
        ${rest.length ? aufgaben(rest, `<button type="button" class="btn leise" data-a="erledigt">Erledigt</button><button type="button" class="btn leise" data-tag="${h}">Heute</button><button type="button" class="btn leise" data-tag="${plusTage(h, 7)}">In einer Woche</button>`) : ''}
        ${plan && !aendern && l !== 'aus' ? `<div class="knoepfe"><button type="button" class="btn leise" data-a="aendern">${l === 'zurueck' ? 'Neuer Urlaub' : 'Zeitraum ändern'}</button>${l === 'geplant' || l === 'faellig' ? '<button type="button" class="btn leise" data-a="vergessen">Verwerfen</button>' : ''}</div>` : ''}
        <details><summary>Was ruht dann?</summary><p>Die neuen Abläufe im Google-Skript: Routine-Termine und ihre Aufgaben, Wäsche und die Händler-Checks.${skript && !skript.eingerichtet ? ' <b>Sie sind noch nicht eingerichtet, die Pause bewirkt also noch nichts.</b>' : ''}</p><p>Es ruht nicht, was über Claude läuft, zum Beispiel der Morning Brief. Das pausierst du in Claude selbst.</p></details>`;
    }
    const setze = async (bis, text) => { const alt = skript?.bis || ''; if (beschaeftigt) return; if (await frage({ art: 'setzen', bis })) w.melde(text, () => frage({ art: 'setzen', bis: alt })); };
    const TUN = {
      an: () => setze(s.lies('plan').bis, 'Die Abläufe ruhen'), aus: () => { const p = s.lies('plan'); if (p && p.bis >= heute()) s.schreib('plan', p.von < heute() ? { ...p, bis: plusTage(heute(), -1) } : p); setze('', 'Alles läuft wieder'); },
      aendern: () => { aendern = true; flaeche.innerHTML = ''; zeichne(); }, abbrechen: () => { aendern = false; zeichne(); },
      vergessen: () => { const p = s.lies('plan'); s.loesche('plan'); zeichne(); w.melde('Verworfen', () => { s.schreib('plan', p); if (!w.ende.aborted) zeichne(); }); }
    };
    flaeche.addEventListener('click', e => {
      const b = e.target.closest('button'), id = b?.closest('[data-id]')?.dataset.id; if (!b) return;
      const a = id && w.daten().aufgaben.find(x => x.id === id);
      if (a) { if (Date.now() < gesperrt) return; gesperrt = Date.now() + 400; } // Ein Doppeltipp darf nicht die nachrückende Aufgabe treffen.
      if (a && b.dataset.tag) return w.aufgabe.verschieben(a, verlegt(a, b.dataset.tag));
      if (a && b.dataset.a === 'erledigt') return w.aufgabe.erledigt(a);
      if (b.dataset.a) TUN[b.dataset.a]();
    });
    flaeche.addEventListener('submit', e => {
      e.preventDefault();
      const von = $('#von').value, bis = $('#bis').value, f = pruefe(von, bis, heute());
      if (f) { $('#fehler').textContent = f; return; }
      s.schreib('plan', { von, bis }); aendern = false; zeichne();
      // Läuft die Pause schon, zieht der neue letzte Tag mit.
      if (skript?.bis >= heute() && skript.bis !== bis) setze(bis, `Ruhe bis ${kurz(bis)}`);
    });
    w.beiAenderung(zeichne);
    zeichne(); frage({ art: 'lesen' });
  },
  karte(flaeche, w) {
    const zeichne = () => {
      const p = w.speicher.lies('plan'), l = lage(p, w.speicher.lies('_skript')?.bis || '', w.daten().heute), n = p && l === 'geplant' ? imWeg(w.daten().aufgaben, p).length : 0;
      flaeche.innerHTML = l === 'faellig' ? '<b>Urlaub</b><div class="sub">Abläufe ruhen lassen?</div>' : l === 'an' ? '<span class="sub">Urlaubsmodus ist an.</span>' : l === 'zurueck' ? '<b>Willkommen zurück</b><div class="sub">Liegengebliebenes ansehen</div>' : n ? `<b>Vor dem Urlaub</b><div class="sub">${n} ${n === 1 ? 'Aufgabe fällt' : 'Aufgaben fallen'} in deine freie Zeit</div>` : '<span class="sub">Urlaubsmodus: gerade nichts zu tun.</span>';
    };
    w.beiAenderung(zeichne);
    zeichne();
  },
  skriptBeispiel: (() => { let bis = ''; return a => { if (a.art === 'setzen') bis = a.bis; return { bis, eingerichtet: false }; }; })()
};
