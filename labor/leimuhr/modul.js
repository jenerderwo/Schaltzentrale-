// Leimuhr: Ansicht. Rechnung in logik.js. Jede Uhr ist ein eigener Eintrag „uhr-…“.
import * as l from './logik.js';

const uhren = w => w.speicher.namen().filter(n => n.startsWith('uhr-')).map(n => w.speicher.lies(n)).filter(l.brauchbar);
const vorlagen = w => l.VORLAGEN.map(v => { const eigen = w.speicher.lies('vorlage-' + v.id); return Array.isArray(eigen) && eigen.length === v.stufen.length && eigen.every(x => x > 0) ? { ...v, stufen: v.stufen.map(([n], i) => [n, eigen[i]]) } : v; });

export default {
  id: 'leimuhr',
  name: 'Leimuhr',
  kurz: 'Sagt, wann die Zwingen ab können und wann die Leimstelle belastbar ist, für mehrere Teile zugleich.',
  stil: 'stil.css',
  hosts: [],

  seite(flaeche, w) {
    const { esc } = w;
    let ton = null, was = '';
    const gemeldet = new Set(uhren(w).filter(u => l.lage(u, Date.now()).erreicht).map(u => u.id + u.gesehen));
    const sichere = u => w.speicher.schreib('uhr-' + u.id, u);
    /** Drei kurze Töne. Der Ton darf erst nach einem Antippen starten, das erlaubt der Browser sonst nicht. */
    function klingle() {
      navigator.vibrate?.([200, 100, 200]);
      if (!ton) return;
      for (let i = 0; i < 3; i++) {
        const o = ton.createOscillator(), g = ton.createGain(), t = ton.currentTime + i * 0.35;
        o.frequency.value = 880; g.gain.setValueAtTime(0.15, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.3);
        o.connect(g).connect(ton.destination); o.start(t); o.stop(t + 0.3);
      }
    }
    flaeche.addEventListener('pointerup', () => { try { ton ||= new AudioContext(); } catch { /* ohne Ton geht es auch */ } }, { once: true });

    const karte = (u, jetzt) => {
      const x = l.lage(u, jetzt), danach = u.stufen[u.gesehen + 1];
      return `<div class="karte ${x.erreicht ? 'wichtig' : ''}" data-id="${esc(u.id)}"><div class="uhrkopf"><b>${esc(u.was || 'Leimstelle')}</b><span class="sub">seit ${l.uhrText(u.start, jetzt)}</span></div>
        <div class="gross rest">${l.restText(x)}</div><div>${esc(x.stufe.name)}: ${l.uhrText(x.stufe.ende, jetzt)}</div><div class="schiene"><i data-breit="${x.anteil * 100}"></i></div>
        ${danach ? `<div class="sub">Danach: ${esc(danach.name)} ${l.uhrText(danach.ende, jetzt)}</div>` : ''}
        <div class="knoepfe"><button class="btn ${x.erreicht ? '' : 'leise'}" type="button" data-tun="weiter">${x.letzte ? 'Fertig' : 'Ist erledigt'}</button><button class="btn leise" type="button" data-tun="erinnern">Erinnern</button><button class="btn leise" type="button" data-tun="weg">Abbrechen</button></div></div>`;
    };
    function zeichneUhren() {
      const jetzt = Date.now(), liste = l.sortiert(uhren(w), jetzt);
      flaeche.querySelector('.uhren').innerHTML = liste.map(u => karte(u, jetzt)).join('') || '<p class="note">Gerade klebt nichts. Schreib unten auf, was du leimst, und tippe auf den Leim.</p>';
      for (const i of flaeche.querySelectorAll('[data-breit]')) i.style.width = i.dataset.breit + '%';
      for (const u of liste) if (l.lage(u, jetzt).erreicht && !gemeldet.has(u.id + u.gesehen)) { gemeldet.add(u.id + u.gesehen); klingle(); }
    }
    function zeichne() {
      flaeche.innerHTML = `<div class="uhren"></div><h2>Neu leimen</h2><label>Was leimst du?<input class="was" placeholder="z. B. Steg, Balken 3" maxlength="60" value="${esc(was)}"></label>
        <div class="leime">${vorlagen(w).map(v => `<button type="button" data-leim="${v.id}"><span><b>${esc(v.name)}</b><span class="sub">${v.stufen.map(([n, m]) => `${esc(n)} ${l.dauerText(m)}`).join(', ')}</span></span><span class="los">Los</span></button>`).join('')}</div>
        <form class="zeile" data-form="eigen"><label>Oder eigene Zeit<input name="zeit" placeholder="z. B. 45 oder 1,5 h"></label><button class="btn leise">Los</button></form>
        <details><summary>Zeiten anpassen</summary><p class="note">Das sind Richtwerte. Das Etikett deines Leims gilt, und Kälte verlängert alles.</p>${vorlagen(w).map(v => `<h3>${esc(v.name)}</h3><div class="paar">${v.stufen.map(([n, m], i) => `<label>${esc(n)}<input data-vorlage="${v.id}" data-i="${i}" value="${l.dauerText(m)}"></label>`).join('')}</div>`).join('')}</details>
        <p class="note">Der Ton kommt nur, solange diese Seite offen ist. Für eine Erinnerung am gesperrten Handy tippe auf „Erinnern“, das legt eine Aufgabe in Todoist an.</p>`;
      zeichneUhren();
    }
    function neu(stufen) {
      const u = l.starte(Date.now().toString(36) + 'u', was || 'Leimstelle', stufen, Date.now());
      sichere(u); was = ''; zeichne(); flaeche.querySelector('.uhren').scrollIntoView({ block: 'nearest' });
      w.melde('Uhr läuft', () => { w.speicher.loesche('uhr-' + u.id); zeichne(); });
    }
    flaeche.addEventListener('input', e => { if (e.target.matches('.was')) was = e.target.value; });
    flaeche.addEventListener('change', e => {
      const { vorlage, i } = e.target.dataset;
      if (!vorlage) return;
      const m = l.minuten(e.target.value), v = vorlagen(w).find(x => x.id === vorlage), zeiten = v.stufen.map(([, z], n) => n === +i ? m : z);
      if (m == null) w.melde('Schreib zum Beispiel „45 min“, „1,5 h“ oder „2 Tage“.');
      else if (zeiten.some((z, n) => n && z <= zeiten[n - 1])) w.melde('Die zweite Zeit muss länger sein als die erste.');
      else { w.speicher.schreib('vorlage-' + vorlage, zeiten); w.melde('Zeit geändert'); }
      e.target.value = l.dauerText(vorlagen(w).find(x => x.id === vorlage).stufen[+i][1]);
    });
    flaeche.addEventListener('submit', e => {
      e.preventDefault();
      const m = l.minuten(e.target.elements.zeit.value);
      m ? neu([['Fertig', m]]) : w.melde('Schreib zum Beispiel „45 min“ oder „1,5 h“.');
    });
    flaeche.addEventListener('click', e => {
      const b = e.target.closest('button'), u = uhren(w).find(x => x.id === b?.closest('[data-id]')?.dataset.id);
      if (b?.dataset.leim) neu(vorlagen(w).find(v => v.id === b.dataset.leim).stufen);
      if (!u) return;
      const x = l.lage(u, Date.now()), zurueck = () => { sichere(u); zeichneUhren(); };
      if (b.dataset.tun === 'erinnern') return w.aufgabe.neu({ inhalt: `${x.stufe.name}: ${u.was}`, faellig: l.faellig(x.stufe.ende), dueString: l.faellig(x.stufe.ende).replace('T', ' ') });
      if (b.dataset.tun === 'weiter' && !x.letzte) { sichere({ ...u, gesehen: u.gesehen + 1 }); w.melde(`${x.stufe.name}: erledigt`, zurueck); }
      else if (b.dataset.tun) { w.speicher.loesche('uhr-' + u.id); w.melde(b.dataset.tun === 'weg' ? 'Uhr abgebrochen' : 'Fertig', zurueck); }
      zeichneUhren();
    });
    w.beiAenderung(zeichneUhren);
    zeichne();
    const takt = setInterval(zeichneUhren, 5000);
    return () => { clearInterval(takt); ton?.close(); };
  },

  karte(flaeche, w) {
    const zeichne = () => {
      const jetzt = Date.now(), liste = l.sortiert(uhren(w), jetzt);
      flaeche.innerHTML = '<b>Leimuhr</b>' + (liste.slice(0, 2).map(u => { const x = l.lage(u, jetzt); return `<div>${w.esc(u.was)} · ${w.esc(x.stufe.name)} ${x.erreicht ? l.restText(x) : l.uhrText(x.stufe.ende, jetzt).replace(/^(?=\d)/, 'um ')}</div>`; }).join('') || '<div class="sub">Gerade klebt nichts.</div>') + (liste.length > 2 ? `<div class="sub">und ${liste.length - 2} mehr</div>` : '');
    };
    w.beiAenderung(zeichne);
    zeichne();
    const takt = setInterval(zeichne, 30000);
    return () => clearInterval(takt);
  }
};
