// Geführte Erledigungen: ein Schritt nach dem anderen, unterbrechbar, am Handy angefangen und am PC fertig.
import { dueString, parse } from '../../logik/parse.js';
import { wannText } from '../../logik/aufgaben.js';
import * as L from './logik.js';

const VERLAUF = 20, DOPPELTIPP = 400; // ms, in denen ein zweiter Tipp nicht schon dem nächsten Schritt gilt
/** Alle Abläufe: mitgelieferte (vielleicht von David geändert oder entfernt) und eigene. Jeder ist ein eigener Eintrag im Speicher. */
function ablaeufe(w) {
  const s = w.speicher, eigene = s.namen().filter(n => n.startsWith('ablauf-')).map(n => [n.slice(7), s.lies(n)]);
  const texte = new Map([...L.VORLAGEN, ...eigene.filter(([, x]) => x).map(([id, x]) => [id, x.text])]);
  for (const [id, x] of eigene) if (x?.weg) texte.delete(id);
  const heute = w.daten().heute;
  return L.sortiertNachFaelligkeit([...texte].map(([id, text]) => {
    const a = L.leseAblauf(text), z = s.lies('zuletzt-' + id, {});
    return { id, text, ...a, zuletzt: z.tag || '', f: L.faellig(a, { zuletzt: z.tag, seit: s.lies('ablauf-' + id)?.seit || s.lies('_seit') || heute }, heute) };
  }), heute);
}

export default {
  id: 'erledigungen',
  name: 'Handy-Erledigungen',
  kurz: 'Führt dich Schritt für Schritt durch kleine Handy-Erledigungen wie den Stundenplan am Freitag.',
  stil: 'stil.css',
  hosts: [],

  seite(flaeche, w) {
    const s = w.speicher, $ = q => flaeche.querySelector(q), heute = () => w.daten().heute;
    if (!s.lies('_seit')) s.schreib('_seit', heute());
    let bearbeiten = null, sofortOffen = '', gesperrt = 0;
    const lauf = () => s.lies('lauf'); // { id, antworten, stelle, fertig: [Aufgabentexte] }
    const setzeLauf = l => l ? s.schreib('lauf', l) : s.loesche('lauf');

    function zeichne() {
      const l = lauf(), a = l && ablaeufe(w).find(x => x.id === l.id);
      if (bearbeiten) return zeichneBearbeiten();
      if (a && !l.pause) return zeichneLauf(a, l);
      const alle = ablaeufe(w), jetzt = L.sofort(w.daten().aufgaben, heute()), dran = alle.filter(x => x.f.dran), sonst = alle.filter(x => !x.f.dran);
      const zeile = x => `<li><button type="button" class="ablauf" data-start="${w.esc(x.id)}"><span><b>${w.esc(x.name)}</b><span class="sub">${w.esc(x.f.dran ? L.seitText(x.f.seit, heute()) + (x.dauer ? `, ${x.dauer} Min.` : '') : L.taktText(x))}</span></span><span class="pfeil">›</span></button><button type="button" class="mehr" data-bearbeiten="${w.esc(x.id)}" aria-label="${w.esc(x.name)} ändern">✎</button></li>`;
      const verlauf = s.namen().filter(n => n.startsWith('erledigt-')).sort().reverse().slice(0, 5).map(n => s.lies(n)).filter(Boolean);
      flaeche.innerHTML = `${a ? `<div class="karte wichtig"><b>${w.esc(a.name)}</b><p class="sub">Angefangen. Es geht da weiter, wo du aufgehört hast.</p><div class="knoepfe"><button type="button" class="btn" data-a="weiter">Weitermachen</button><button type="button" class="btn leise" data-a="verwerfen">Verwerfen</button></div></div>` : ''}
        ${dran.length ? `<h2>Jetzt dran</h2><ul class="list">${dran.map(zeile).join('')}</ul>` : ''}
        ${jetzt.length ? `<h2>Aus deinen Aufgaben</h2><p class="note">Das geht sofort am Handy.</p><ul class="list">${jetzt.map(({ aufgabe: t, tun }) => `<li class="hoch"><button type="button" class="ablauf" data-sofort="${w.esc(t.id)}" aria-expanded="${sofortOffen === t.id}"><b>${w.esc(t.inhalt.replace(/https?:\S+/g, '').trim() || t.inhalt)}</b><span class="pfeil">›</span></button>
          ${sofortOffen === t.id ? `<div class="knoepfe" data-id="${w.esc(t.id)}">${tun.url ? `<a class="btn" href="${w.esc(tun.url)}" target="_blank" rel="noopener noreferrer">${w.esc(tun.text)}</a>` : ''}<button type="button" class="btn leise" data-a="aufgabeFertig">Erledigt</button><button type="button" class="btn leise" data-a="aufgabeMorgen">Morgen</button></div>` : ''}</li>`).join('')}</ul>` : ''}
        <h2>${dran.length ? 'Sonst' : 'Abläufe'}</h2><ul class="list">${sonst.map(zeile).join('')}</ul>
        <div class="knoepfe"><button type="button" class="btn leise" data-a="neu">Eigenen Ablauf schreiben</button></div>
        ${verlauf.length ? `<details><summary>Zuletzt erledigt</summary><ul class="list">${verlauf.map(v => `<li><b>${w.esc(v.name)}</b> <span class="sub">${w.esc(v.tag.split('-').reverse().join('.'))}</span>${v.antworten.map(([f, t]) => `<div class="sub">${w.esc(f)}: ${w.esc(t)}</div>`).join('')}</li>`).join('')}</ul></details>` : ''}`;
    }

    function zeichneLauf(a, l) {
      const schritte = L.schritteFuer(a, l.antworten), i = Math.min(l.stelle, schritte.length), x = schritte[i], alt = x ? l.antworten[x.frage] || '' : '';
      const weiter = t => `<div class="knoepfe"><button class="btn"${x?.art === 'link' || x?.art === 'hinweis' || x?.art === 'kopieren' ? ' type="button" data-a="schritt"' : ''}>${t}</button></div>`;
      const inhalt = !x ? schluss(a, l) : {
        hinweis: () => `<p class="ansage">${w.esc(x.text)}</p>${weiter('Gemacht')}`,
        link: () => `<p class="ansage">${w.esc(x.text)}</p><a class="btn breit" href="${w.esc(x.url)}" target="_blank" rel="noopener noreferrer">${/^tel:/.test(x.url) ? 'Anrufen' : 'Öffnen'}</a><div class="knoepfe"><button type="button" class="btn leise" data-a="schritt">Gemacht, weiter</button></div>`,
        kopieren: () => `<p class="ansage">Kopiere diesen Text</p><p class="karte">${w.esc(x.inhalt)}</p><button type="button" class="btn breit" data-a="kopieren">Kopieren und weiter</button>`,
        frage: () => `<form autocomplete="off"><label class="ansage" for="antwort">${w.esc(x.text)}</label><textarea id="antwort" rows="2" maxlength="2000">${w.esc(alt)}</textarea>${weiter('Weiter')}</form>`,
        datum: () => `<form autocomplete="off"><label class="ansage" for="antwort">${w.esc(x.text)}</label><input id="antwort" maxlength="100" placeholder="z. B. Samstag 14 Uhr" value="${w.esc(alt)}"><p class="note" id="verstanden"></p>${weiter('Weiter')}</form>`,
        wahl: () => `<p class="ansage">${w.esc(x.text)}?</p><div class="stapel">${x.optionen.map(o => `<button type="button" class="btn ${o === alt ? '' : 'leise'} breit" data-wahl="${w.esc(o)}">${w.esc(o)}</button>`).join('')}</div>`
      }[x.art]();
      flaeche.innerHTML = `<div class="oben"><button type="button" class="link" data-a="${i ? 'zurueck' : 'pause'}">${i ? 'Zurück' : 'Schließen'}</button><span class="sub">${x ? `Schritt ${i + 1} von ${schritte.length}` : 'Geschafft'}</span><button type="button" class="link" data-a="pause">Pause</button></div>
        <svg class="balken" viewBox="0 0 100 4" preserveAspectRatio="none" aria-hidden="true"><rect width="100" height="4" class="leer"/><rect width="${schritte.length ? i / schritte.length * 100 : 100}" height="4" class="voll"/></svg><p class="sub">${w.esc(a.name)}</p>${inhalt}`;
      verstanden();
    }
    function schluss(a, l) {
      const auf = L.aufgabenAus(a, l.antworten);
      return `<p class="ansage">Alle Schritte sind durch.</p>${auf.map((t, i) => { const r = parse(t), da = (l.angelegt || []).includes(t); return `<div class="karte"><b>${w.esc(r.titel)}</b><p class="sub">${w.esc(wannText(r))}</p><button type="button" class="btn leise" data-anlegen="${i}"${da ? ' disabled' : ''}>${da ? 'Angelegt' : 'Als Aufgabe anlegen'}</button></div>`; }).join('')}<div class="knoepfe"><button type="button" class="btn breit" data-a="fertig">Fertig</button></div>`;
    }
    function verstanden() {
      const v = $('#verstanden'), wert = $('#antwort')?.value.trim();
      if (v) v.textContent = !wert ? '' : L.verstehtDatum(wert) ? '→ ' + wannText(parse(wert)) : 'Ich erkenne darin kein Datum.';
    }
    function zeichneBearbeiten() {
      const a = L.leseAblauf(bearbeiten.text), i = { link: '↗', frage: '?', wahl: '?', datum: '?', kopieren: '⧉', aufgabe: '+', hinweis: '○' };
      const vorschau = `${a.name ? `<b>${w.esc(a.name)}</b><p class="sub">${w.esc(L.taktText(a))}</p>` : ''}<ol class="vorschau">${a.schritte.map(x => `<li><span class="zeichen">${i[x.art]}</span><span>${w.esc(x.art === 'kopieren' ? `Kopieren: ${x.inhalt}` : x.art === 'aufgabe' ? `Aufgabe anlegen: ${x.text}` : x.text)}${x.optionen ? ` <span class="sub">${w.esc(x.optionen.join(' oder '))}</span>` : ''}${x.wenn ? `<span class="sub fall">nur bei „${w.esc(x.wenn.ist)}“</span>` : ''}</span></li>`).join('')}</ol>${a.fehler.map(f => `<p class="meldung">${w.esc(f)}</p>`).join('')}`;
      if ($('#text')) { $('#vor').innerHTML = vorschau; $('#sichern').disabled = !!a.fehler.length; return; }
      flaeche.innerHTML = `<form autocomplete="off"><label for="text">Erste Zeile: Name. Zweite Zeile: wann und wie lange. Dann ein Schritt je Zeile.</label><textarea id="text" rows="11" maxlength="6000" spellcheck="false">${w.esc(bearbeiten.text)}</textarea>
        <div class="karte" id="vor">${vorschau}</div>
        <details><summary>Was kann ein Schritt?</summary><ul class="list"><li><b>- Seite öffnen: https://…</b><br>wird ein Knopf</li><li><b>- ? Was</b><br>fragt dich etwas. Danach steht {Was} für deine Antwort.</li><li><b>- ? Geklappt (ja / nein)</b><br>lässt dich wählen</li><li><b>- ? Wann (Datum)</b><br>versteht „Samstag 14 Uhr“</li><li><b>- wenn Geklappt = nein: Alex fragen</b><br>kommt nur in diesem Fall</li><li><b>- Kopieren: Text</b><br>kopiert für eine andere App</li><li><b>- Aufgabe: {Was} {Wann}</b><br>bietet am Ende eine Aufgabe an</li></ul></details>
        <div class="knoepfe"><button class="btn" id="sichern"${a.fehler.length ? ' disabled' : ''}>Sichern</button><button type="button" class="btn leise" data-a="abbrechen">Abbrechen</button>${bearbeiten.id ? '<button type="button" class="btn leise" data-a="entfernen">Entfernen</button>' : ''}</div></form>`;
    }

    // ---------- Bedienung ----------
    const naechster = neu => { const l = lauf(); setzeLauf({ ...l, ...neu, stelle: l.stelle + 1 }); gesperrt = Date.now() + DOPPELTIPP; zeichne(); };
    const aktuell = () => { const l = lauf(), a = ablaeufe(w).find(x => x.id === l.id); return { l, a, x: L.schritteFuer(a, l.antworten)[l.stelle] }; };
    const antworte = wert => { const { l, x } = aktuell(); naechster({ antworten: { ...l.antworten, [x.frage]: wert } }); };
    const aufgabe = b => w.daten().aufgaben.find(t => t.id === b.closest('[data-id]').dataset.id);
    const AKTION = {
      weiter: () => { setzeLauf({ ...lauf(), pause: false }); zeichne(); },
      pause: () => { const l = lauf(); setzeLauf(l.stelle || Object.keys(l.antworten).length ? { ...l, pause: true } : null); zeichne(); },
      verwerfen: () => { const l = lauf(); setzeLauf(null); zeichne(); w.melde('Verworfen', () => { setzeLauf(l); if (!w.ende.aborted) zeichne(); }); },
      zurueck: () => { const l = lauf(); setzeLauf({ ...l, stelle: Math.max(0, l.stelle - 1) }); zeichne(); },
      schritt: () => naechster({}),
      async kopieren() { try { await navigator.clipboard.writeText(aktuell().x.inhalt); w.melde('Kopiert'); naechster({}); } catch { w.melde('Kopieren hat nicht geklappt. Markiere den Text bitte von Hand.'); } },
      fertig() {
        const { l, a } = aktuell(), alt = s.lies('zuletzt-' + a.id), name = 'erledigt-' + String(Date.now()) + '-x';
        s.schreib('zuletzt-' + a.id, { tag: heute() });
        s.schreib(name, { name: a.name, tag: heute(), antworten: Object.entries(l.antworten).filter(([, t]) => t) });
        for (const n of s.namen().filter(n => n.startsWith('erledigt-')).sort().slice(0, -VERLAUF)) s.loesche(n);
        setzeLauf(null); zeichne();
        w.melde(`„${a.name}“ erledigt`, () => { alt ? s.schreib('zuletzt-' + a.id, alt) : s.loesche('zuletzt-' + a.id); s.loesche(name); setzeLauf(l); if (!w.ende.aborted) zeichne(); });
      },
      neu: () => { bearbeiten = { id: '', text: 'Name\nalle 2 Wochen, 5 Minuten\n- Erster Schritt' }; flaeche.innerHTML = ''; zeichne(); },
      abbrechen: () => { bearbeiten = null; zeichne(); },
      entfernen: () => { const { id } = bearbeiten, n = 'ablauf-' + id, alt = s.lies(n); bearbeiten = null; s.schreib(n, { weg: true, seit: heute() }); zeichne(); w.melde('Ablauf entfernt', () => { alt ? s.schreib(n, alt) : s.loesche(n); if (!w.ende.aborted) zeichne(); }); },
      aufgabeFertig: b => { const t = aufgabe(b); sofortOffen = ''; w.aufgabe.erledigt(t); },
      aufgabeMorgen: b => { const t = aufgabe(b); sofortOffen = ''; w.aufgabe.verschieben(t, L.morgen(heute()) + (t.faellig || '').slice(10)); }
    };
    flaeche.addEventListener('click', e => {
      const b = e.target.closest('button'); if (!b || (Date.now() < gesperrt && b.dataset.a !== 'zurueck')) return;
      const d = b.dataset;
      if (d.start) { setzeLauf({ id: d.start, antworten: {}, stelle: 0 }); return zeichne(); }
      if (d.bearbeiten) { bearbeiten = { id: d.bearbeiten, text: ablaeufe(w).find(x => x.id === d.bearbeiten).text }; flaeche.innerHTML = ''; return zeichne(); }
      if (d.sofort) { sofortOffen = sofortOffen === d.sofort ? '' : d.sofort; return zeichne(); }
      if (d.wahl) return antworte(d.wahl);
      if (d.anlegen) {
        const { l, a } = aktuell(), t = L.aufgabenAus(a, l.antworten)[+d.anlegen], r = parse(t);
        setzeLauf({ ...l, angelegt: [...l.angelegt || [], t] });
        w.aufgabe.neu({ inhalt: r.titel, dueString: dueString(r), faellig: r.datum ? r.datum + (r.zeit ? 'T' + r.zeit : '') : '' });
        return zeichne();
      }
      if (d.a) AKTION[d.a](b);
    });
    flaeche.addEventListener('input', e => { if (e.target.id === 'antwort') verstanden(); if (e.target.id === 'text') { bearbeiten.text = e.target.value; zeichne(); } });
    flaeche.addEventListener('submit', e => {
      e.preventDefault();
      if (Date.now() < gesperrt) return;
      if ($('#antwort')) return antworte($('#antwort').value.trim());
      const { id, text } = bearbeiten, neu = id || 'e' + Date.now().toString(36);
      if (L.leseAblauf(text).fehler.length) return;
      s.schreib('ablauf-' + neu, { text, seit: s.lies('ablauf-' + neu)?.seit || heute() });
      bearbeiten = null; zeichne(); w.melde('Gesichert');
    });
    // Neu zeichnen nur in der Übersicht, damit nichts Getipptes verloren geht.
    w.beiAenderung(() => { if (!bearbeiten && !$('#antwort')) zeichne(); });
    zeichne();
  },

  karte(flaeche, w) {
    if (!w.speicher.lies('_seit')) w.speicher.schreib('_seit', w.daten().heute);
    const zeichne = () => {
      const alle = ablaeufe(w), l = w.speicher.lies('lauf'), an = l && alle.find(x => x.id === l.id), dran = alle.filter(x => x.f.dran);
      flaeche.innerHTML = an ? `<b>${w.esc(an.name)}</b><div class="sub">Angefangen, hier weitermachen</div>` : dran.length ? `<b>${w.esc(dran[0].name)}</b><div class="sub">${w.esc(L.seitText(dran[0].f.seit, w.daten().heute))}${dran[0].dauer ? `, ${dran[0].dauer} Min.` : ''}${dran.length > 1 ? ` · und ${dran.length - 1} weitere` : ''}</div>` : '<span class="sub">Am Handy ist gerade nichts zu erledigen.</span>';
    };
    w.beiAenderung(zeichne);
    zeichne();
  },

  beispiel: { aufgaben: [
    { id: 'b1', inhalt: 'Praxis anrufen 0123 456789', faellig: '2026-01-02', notiz: '', serie: false }, { id: 'b2', inhalt: 'Therme reservieren', faellig: '', notiz: '', serie: false },
    { id: 'b3', inhalt: 'Regal bauen', faellig: '', notiz: '', serie: false }, { id: 'b4', inhalt: 'Anleitung ansehen https://example.com/anleitung', faellig: '', notiz: '', serie: false }] }
};
