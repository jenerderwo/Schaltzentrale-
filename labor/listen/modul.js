// Wunschliste und Verkaufen-Vorrat. Gespeichert wird in Todoist (Projekt „Listen“), hier wird nur angezeigt und geführt.
import * as L from './logik.js';

const FRIST = 5000, WIEDER = 30000;
const EINSTELLEN = 'https://www.kleinanzeigen.de/p-anzeige-aufgeben.html', MEINE = 'https://www.kleinanzeigen.de/m-meine-anzeigen.html';
const FEHLER = {
  einstellung: 'Im Google-Skript fehlt noch die Angabe, wo deine Listen liegen.',
  netz: 'Kein Kontakt zu deinen Listen. Du siehst den letzten Stand, Änderungen werden gemerkt.',
  neu: 'Deine Listen erscheinen, sobald das Google-Skript auf dem neuen Stand ist.'
};

let nachlauf;
const versucht = new Set(); // schon gesendet, aber ohne Ergebnis: nicht pausenlos wiederholen
const warteliste = w => w.speicher.lies('_warten', []);
/** Schickt alles, dessen Frist um ist. Was nicht ankommt, bleibt gemerkt. → Antwort des Skripts, bei „weg“ mit dem betroffenen Eintrag */
async function sende(w) {
  const s = w.speicher, senden = warteliste(w).filter(b => b.ab <= Date.now());
  const r = await w.skript({ befehle: senden });
  senden.forEach(b => versucht.add(b.uuid));
  if (r?.fehler) return r;
  if (!r?.eintraege) throw new Error('alt');
  const fertig = senden.filter(b => r.ergebnisse?.[b.uuid]);
  s.schreib('_warten', warteliste(w).filter(b => !fertig.some(f => f.uuid === b.uuid)));
  s.schreib('_stand', { eintraege: r.eintraege, um: Date.now() });
  return { weg: fertig.find(b => r.ergebnisse[b.uuid] === 'weg') };
}
/** Ohne offene Seite: erst senden, wenn „Rückgängig“ nicht mehr angeboten wird. */
function spaeter(w, danach) {
  clearTimeout(nachlauf);
  const l = warteliste(w);
  if (l.length) nachlauf = setTimeout(async () => { try { if (warteliste(w).length) await sende(w); } catch { /* beim nächsten Öffnen */ } danach?.(); }, Math.max(0, Math.max(...l.map(b => b.ab)) - Date.now()) + 50);
}

export default {
  id: 'listen',
  name: 'Listen',
  kurz: 'Deine Wunschliste nach Preis und ein geführter Weg, Sachen zu verkaufen.',
  stil: 'stil.css',
  hosts: [],

  seite(flaeche, w) {
    const s = w.speicher, $ = q => flaeche.querySelector(q), heute = () => w.daten().heute;
    // Namen mit „_“ bleiben auf dem Gerät: Eine abgeglichene Warteschlange würde Erledigtes ein zweites Mal ausführen.
    let reiter = s.lies('_reiter', 'wunsch'), offen = '', grenze = null, meldung = '', laedt = false, nochmal = false, uhr;
    let gang = null, nicht = [], formular = false; // gang: { id, schritt } = geführtes Einstellen

    flaeche.innerHTML = `<div class="wahl" role="group" aria-label="Liste">
      <button type="button" data-reiter="wunsch">Wünsche</button><button type="button" data-reiter="verkauf">Verkaufen</button></div>
      <p class="meldung" id="meldung" role="status" hidden></p><div id="inhalt"></div>`;

    // ---------- Stand und Abgleich ----------
    const warten = () => warteliste(w);
    const eintraege = () => L.mitWartenden(s.lies('_stand')?.eintraege || [], warten(), heute());
    const wuensche = () => eintraege().filter(e => e.liste === 'wunsch' && !L.istBeispiel(e)).map(L.leseWunsch);
    const artikel = () => eintraege().filter(e => e.liste === 'verkauf' && !L.istBeispiel(e)).map(L.leseArtikel);
    async function hole() {
      if (laedt) { nochmal = true; return; }
      laedt = true;
      let gut = false;
      try {
        do {
          nochmal = false;
          const { weg, ...r } = await sende(w);
          if (r.fehler) { meldung = FEHLER[r.fehler] || FEHLER.netz; return; }
          meldung = weg ? `„${weg.inhalt || 'Ein Eintrag'}“ wurde inzwischen in Todoist geändert. Deine Änderung ist nicht übernommen.` : '';
          gut = true;
        } while (nochmal);
      } catch { meldung = s.lies('_stand') ? FEHLER.netz : FEHLER.neu; }
      finally { laedt = false; if (!w.ende.aborted) { zeichne(); planen(gut ? 50 : WIEDER); } }
    }
    function planen(sofort = 50) {
      clearTimeout(uhr);
      const l = warten();
      if (l.length) uhr = setTimeout(hole, Math.min(...l.map(b => versucht.has(b.uuid) ? WIEDER : Math.max(sofort, b.ab - Date.now() + 50))));
    }
    function aendern(b, text, dazu) {
      const uuid = crypto.randomUUID();
      s.schreib('_warten', [...warten(), { ...b, uuid, ab: Date.now() + FRIST }]);
      dazu?.tun();
      if (text) w.melde(text, () => { s.schreib('_warten', warten().filter(x => x.uuid !== uuid)); dazu?.zurueck(); if (!w.ende.aborted) zeichne(); });
      zeichne(); planen();
    }
    const alsText = e => ({ inhalt: e.inhalt, text: e.text });
    /** Artikel sichern: vorher = was gerade in der Liste steht, damit das Skript Fremdes nicht überschreibt */
    const sichere = (a, text, dazu) => aendern({ art: 'aendern', id: a.id, ...L.schreibeArtikel(a), vorher: alsText(eintraege().find(e => e.id === a.id)) }, text, dazu);

    // ---------- Wünsche ----------
    function wunschZeile(x, vorrat) {
      const auf = offen === x.id, b = L.bedenkzeit(x, heute()), durch = auf && vorrat.length ? L.bezahltDurch(x.preis, vorrat) : null;
      const unter = [x.wartet ? 'wird gespeichert …' : x.seit && 'seit ' + L.vorWieLange(x.seit, heute()).replace(/^vor /, ''), b && !b.reif && `noch ${b.rest} ${b.rest === 1 ? 'Tag' : 'Tage'} Bedenkzeit`].filter(Boolean).join(' · ').replace('seit heute', 'heute dazugekommen').replace('seit gestern', 'gestern dazugekommen');
      return `<li><button type="button" class="zeile" data-auf="${w.esc(x.id)}" aria-expanded="${auf}"${x.wartet ? ' disabled' : ''}><span><b>${w.esc(x.name)}</b><span class="sub">${w.esc(unter)}</span></span><span class="preis">${x.preis === null ? '?' : L.euro(x.preis)}</span></button>
        ${auf ? `<div class="mehr">${x.links.map(l => `<a class="btn leise" href="${w.esc(l)}" target="_blank" rel="noopener noreferrer">${w.esc(L.seite(l) || 'Link')}</a>`).join('')}
          ${durch ? `<p class="note">Bezahlt, wenn du ${durch.artikel.map(a => `„${w.esc(a.name)}“`).join(' und ')} verkaufst (etwa ${L.euro(durch.summe)}).</p>` : ''}
          <form class="reihe" data-form="preis" autocomplete="off"><input name="preis" inputmode="decimal" aria-label="Preis" placeholder="Preis in €" value="${x.preis === null ? '' : String(x.preis).replace('.', ',')}"><button class="btn leise">Preis ändern</button></form>
          <div class="knoepfe"><button type="button" class="btn" data-a="gekauft">Gekauft</button><button type="button" class="btn leise" data-a="doch-nicht">Will ich nicht mehr</button></div></div>` : ''}</li>`;
    }
    function zeichneWuensche() {
      const alle = wuensche(), vorrat = artikel().filter(a => !a.wartet), alt = L.nochGewollt(alle.filter(x => !x.wartet), heute(), s.lies('behalten', {}))[0];
      const sichtbar = grenze ? alle.filter(x => x.preis !== null && x.preis <= grenze) : alle, summe = alle.reduce((n, x) => n + (x.preis || 0), 0);
      $('#inhalt').innerHTML = `<form class="reihe" data-form="wunsch" autocomplete="off"><input name="text" maxlength="500" enterkeyhint="done" placeholder="z. B. Schleifpapier ~12" aria-label="Neuer Wunsch"><button class="btn">Dazu</button></form>
        ${alt ? `<div class="karte ruhig" data-id="${w.esc(alt.id)}"><b>Willst du „${w.esc(alt.name)}“ noch?</b><p class="sub">Steht seit ${L.vorWieLange(alt.seit, heute()).replace(/^vor /, '')} auf der Liste.</p><div class="knoepfe"><button type="button" class="btn leise" data-a="behalten">Ja, behalten</button><button type="button" class="btn leise" data-a="doch-nicht">Nein, weg damit</button></div></div>` : ''}
        ${alle.length > 3 ? `<div class="chips" role="group" aria-label="Preisgrenze">${[null, 25, 50, 100, 250].map(g => `<button type="button" data-grenze="${g || ''}" aria-pressed="${grenze === g}">${g ? 'bis ' + g + ' €' : 'alle'}</button>`).join('')}</div>` : ''}
        ${L.nachPreis(sichtbar).map(g => `<h3>${g.titel}</h3><ul class="list">${g.liste.map(x => wunschZeile(x, vorrat)).join('')}</ul>`).join('') || `<p class="note">${alle.length ? 'In diesem Rahmen ist nichts dabei.' : s.lies('_stand') ? 'Deine Wunschliste ist leer. Schreib oben etwas hinein, den Preis mit ~ dahinter.' : ''}</p>`}
        ${summe ? `<p class="note">${alle.length} Wünsche, zusammen etwa ${L.euro(Math.round(summe))}.</p>` : ''}`;
    }

    // ---------- Verkaufen ----------
    const einnahmen = () => s.namen().filter(n => n.startsWith('verkauft-')).map(n => s.lies(n)).filter(Boolean);
    function artikelZeile(a) {
      const z = L.zustand(a, heute()), auf = offen === a.id, senken = z === 'online' ? L.preisSenken(a, heute(), s.lies('gesenkt-' + a.id, '')) : null, rest = L.verlaengerbar(a, heute());
      const unter = a.wartet ? 'wird gespeichert …' : z === 'online' ? `online ${a.online.bis ? 'bis ' + L.deutsch(a.online.bis) : 'seit ' + L.vorWieLange(a.online.von, heute()).replace(/^vor /, '')}` : z === 'abgelaufen' ? 'war online, abgelaufen' : z === 'bereit' ? 'bereit zum Einstellen' : 'es fehlt: ' + L.fehlt(a).join(', ');
      return `<li><button type="button" class="zeile" data-auf="${w.esc(a.id)}" aria-expanded="${auf}"${a.wartet ? ' disabled' : ''}><span><b>${w.esc(a.name)}</b><span class="sub">${w.esc(unter)}</span>${senken || rest !== null ? `<span class="tipp">${rest !== null ? `läuft in ${rest} Tagen ab` : `Tipp: auf ${L.euro(senken)} senken`}</span>` : ''}</span><span class="preis">${a.preis === null ? '?' : L.euro(a.preis) + (a.vb ? ' VB' : '')}</span></button>
        ${auf ? `<div class="mehr">${z === 'online' ? `
          ${senken ? `<button type="button" class="btn leise breit" data-a="senken">Auf ${L.euro(senken)} senken</button>` : ''}
          ${rest !== null ? '<button type="button" class="btn leise breit" data-a="verlaengert">Habe ich verlängert</button>' : ''}
          <form class="reihe" data-form="verkauft" autocomplete="off"><input name="preis" inputmode="decimal" aria-label="Verkauft für" value="${a.preis === null ? '' : String(a.preis).replace('.', ',')}"><button class="btn">Verkauft</button></form>
          <div class="knoepfe"><a class="btn leise" href="${MEINE}" target="_blank" rel="noopener noreferrer">Meine Anzeigen</a><button type="button" class="btn leise" data-a="beenden">Ist nicht mehr online</button><button type="button" class="btn leise" data-a="gang">Bearbeiten</button></div>`
          : `<div class="knoepfe"><button type="button" class="btn" data-a="gang">${z === 'entwurf' ? 'Vorbereiten' : 'Einstellen'}</button><button type="button" class="btn leise" data-a="aussortieren">Doch nicht verkaufen</button></div>`}</div>` : ''}</li>`;
    }
    function zeichneVerkauf() {
      if (gang) return zeichneGang();
      const alle = artikel(), v = L.heuteVerkaufen(alle, heute(), nicht), geld = einnahmen(), jahr = heute().slice(0, 4), dies = geld.filter(x => x.am.startsWith(jahr));
      const G = { online: 'Online', bereit: 'Bereit', abgelaufen: 'Abgelaufen', entwurf: 'In Vorbereitung' };
      $('#inhalt').innerHTML = `${v ? `<div class="karte wichtig" data-id="${w.esc(v.artikel.id)}"><span class="sub">Heute was verkaufen?</span><div class="titel">${w.esc(v.artikel.name)}</div><p>${w.esc(v.grund)}.</p><div class="knoepfe"><button type="button" class="btn" data-a="gang">Los</button>${alle.length > 1 ? '<button type="button" class="btn leise" data-a="anderes">Etwas anderes</button>' : ''}</div></div>` : nicht.length ? '<div class="karte ruhig">Das war alles. Dann heute eben nicht. <button type="button" class="link" data-a="vonvorn">Noch einmal von vorn</button></div>' : ''}
        <form class="reihe" data-form="artikel" autocomplete="off"><input name="text" maxlength="200" enterkeyhint="done" placeholder="Was kann weg?" aria-label="Neuer Artikel"><button class="btn">Dazu</button></form>
        ${Object.entries(G).map(([k, titel]) => { const l = alle.filter(a => L.zustand(a, heute()) === k); return l.length ? `<h3>${titel}</h3><ul class="list">${l.map(artikelZeile).join('')}</ul>` : ''; }).join('') || `<p class="note">${s.lies('_stand') ? 'Noch nichts zum Verkaufen notiert.' : ''}</p>`}
        ${dies.length ? `<p class="note">${jahr} schon ${dies.length} ${dies.length === 1 ? 'Sache' : 'Sachen'} verkauft, zusammen ${L.euro(dies.reduce((n, x) => n + x.preis, 0))}.</p>` : ''}`;
    }
    const SCHRITTE = ['Fotos', 'Preis', 'Text', 'Einstellen'];
    function zeichneGang() {
      const a = artikel().find(x => x.id === gang.id);
      if (!a) { gang = null; return zeichneVerkauf(); }
      const link = /^https?:/.test(a.fotos), kopier = (was, text) => `<button type="button" class="btn leise breit" data-kopier="${was}">${was} kopieren</button>`;
      const T = [
        () => `<p>Fünf Fotos reichen: ganz, Rückseite, Typenschild, Zubehör und jede Macke.</p>${link ? `<a class="btn leise breit" href="${w.esc(a.fotos)}" target="_blank" rel="noopener noreferrer">Vorhandene Fotos ansehen</a>` : ''}
          <form data-form="fotos" autocomplete="off"><label for="ordner">Wo liegen sie?</label><input id="ordner" name="fotos" placeholder="Link zum Ordner, oder leer lassen" value="${w.esc(link ? a.fotos : '')}"><div class="knoepfe"><button class="btn">Fotos sind da</button></div></form>`,
        () => `<p>Schau kurz, wofür Ähnliches gerade angeboten wird, und bleib etwas darunter.</p><a class="btn leise breit" href="https://www.kleinanzeigen.de/s-${encodeURIComponent(a.name.toLowerCase().replace(/[^a-z0-9äöüß]+/g, '-').replace(/^-|-$/g, ''))}/k0" target="_blank" rel="noopener noreferrer">Ähnliche Anzeigen ansehen</a>
          <form data-form="preise" autocomplete="off"><div class="paar"><div><label for="p1">Preis in €</label><input id="p1" name="preis" inputmode="decimal" required value="${a.preis ?? ''}"></div><div><label for="p2">Mindestens</label><input id="p2" name="mindestens" inputmode="decimal" value="${a.mindestens ?? ''}"></div></div><label class="haken"><input type="checkbox" name="vb"${a.vb || a.preis === null ? ' checked' : ''}> Verhandlungsbasis</label><p class="sub">„Mindestens“ bleibt nur bei dir. Tiefer schlägt die App nie vor.</p><div class="knoepfe"><button class="btn">Weiter</button></div></form>`,
        () => a.anzeige && !formular ? `<form data-form="text"><label for="anz">Anzeigentext</label><textarea id="anz" name="anzeige" rows="8" required>${w.esc(a.anzeige)}</textarea><div class="knoepfe"><button class="btn">Passt so</button><button type="button" class="btn leise" data-a="neuertext">Neu zusammenstellen</button></div></form>`
          : `<form data-form="bauen" autocomplete="off"><label for="f1">Zustand</label><input id="f1" name="zustand" placeholder="z. B. sehr gut, kleine Kratzer"><label for="f2">Was sollte man wissen?</label><textarea id="f2" name="details" rows="3" placeholder="Maße, Alter, Zubehör"></textarea><label for="f3">Warum gibst du es ab?</label><input id="f3" name="grund"><label for="f4">Abholung in</label><input id="f4" name="abholung" value="${w.esc(s.lies('abholort', ''))}"><label class="haken"><input type="checkbox" name="versand" checked> Versand möglich</label><div class="knoepfe"><button class="btn">Text erstellen</button></div></form>`,
        () => `<p>Kopiere nacheinander, dann füge es bei Kleinanzeigen ein.</p><div class="stapel">${kopier('Titel')}${kopier('Preis')}${kopier('Text')}<a class="btn leise breit" href="${EINSTELLEN}" target="_blank" rel="noopener noreferrer">Kleinanzeigen öffnen</a></div><div class="knoepfe"><button type="button" class="btn breit" data-a="online">Ist online</button></div>`
      ];
      $('#inhalt').innerHTML = `<div data-id="${w.esc(a.id)}"><button type="button" class="link" data-a="gangzu">Später weiter</button><h2>${w.esc(a.name)}</h2>
        <ol class="schritte">${SCHRITTE.map((t, i) => `<li><button type="button" data-schritt="${i}"${gang.schritt === i ? ' aria-current="step"' : ''}>${t}</button></li>`).join('')}</ol>${T[gang.schritt]()}</div>`;
    }
    /** Beim ersten fehlenden Schritt beginnen */
    const ersterSchritt = a => !a.fotos ? 0 : a.preis === null ? 1 : !a.anzeige ? 2 : 3;

    function zeichne() {
      for (const b of flaeche.querySelectorAll('[data-reiter]')) b.setAttribute('aria-pressed', b.dataset.reiter === reiter);
      $('#meldung').textContent = meldung; $('#meldung').hidden = !meldung;
      // Gerade Getipptes übersteht das Neuzeichnen nach einem Abgleich.
      const aktiv = flaeche.getRootNode().activeElement, form = aktiv?.closest?.('form')?.dataset.form;
      const werte = form ? Object.fromEntries([...aktiv.form.elements].filter(x => x.name).map(x => [x.name, x.type === 'checkbox' ? x.checked : x.value])) : null;
      (reiter === 'wunsch' ? zeichneWuensche : zeichneVerkauf)();
      const neu = werte && $(`form[data-form="${form}"]`);
      if (neu) { for (const x of neu.elements) if (x.name in werte) x.type === 'checkbox' ? x.checked = werte[x.name] : x.value = werte[x.name]; neu.elements[aktiv.name]?.focus({ preventScroll: true }); }
    }

    // ---------- Bedienung ----------
    const fertigMit = (id, inhalt, text, dazu) => { offen = ''; aendern({ art: 'erledigt', id, inhalt }, text, dazu); };
    const AKTION = {
      gekauft: id => { const x = wuensche().find(y => y.id === id); fertigMit(id, x.name, `„${x.name}“ gekauft`); },
      'doch-nicht': id => { const x = wuensche().find(y => y.id === id); fertigMit(id, x.name, `„${x.name}“ ist weg`); },
      behalten: id => { s.schreib('behalten', { ...s.lies('behalten', {}), [id]: heute() }); zeichne(); },
      anderes: id => { nicht.push(id); zeichne(); },
      vonvorn: () => { nicht = []; zeichne(); },
      gang: id => { const a = artikel().find(x => x.id === id); gang = { id, schritt: ersterSchritt(a) }; formular = false; zeichne(); flaeche.getRootNode().host?.scrollIntoView?.({ block: 'start' }); },
      gangzu: () => { gang = null; zeichne(); },
      neuertext: () => { formular = true; zeichne(); },
      online: id => { const a = artikel().find(x => x.id === id); gang = null; offen = ''; sichere(L.eingestellt(a, heute()), `„${a.name}“ ist online. Viel Glück!`); },
      senken: id => { const a = artikel().find(x => x.id === id), n = 'gesenkt-' + id, war = s.lies(n, ''), p = L.preisSenken(a, heute(), war); sichere({ ...a, preis: p }, `Notiert: ${L.euro(p)}. Ändere den Preis auch in der Anzeige.`, { tun: () => s.schreib(n, heute()), zurueck: () => s.schreib(n, war) }); },
      verlaengert: id => { const a = artikel().find(x => x.id === id); sichere(L.eingestellt(a, heute(), a.online.wo), 'Läuft wieder 60 Tage'); },
      beenden: id => { const a = artikel().find(x => x.id === id); sichere(L.beendet(a, heute()), `„${a.name}“ ist nicht mehr online`); },
      aussortieren: id => { const a = artikel().find(x => x.id === id); fertigMit(id, a.name, `„${a.name}“ ist aus der Liste`); }
    };
    flaeche.addEventListener('click', async e => {
      const b = e.target.closest('button'); if (!b) return;
      const d = b.dataset, id = b.closest('[data-id]')?.dataset.id || b.closest('li')?.querySelector('[data-auf]')?.dataset.auf;
      if (d.reiter) { reiter = d.reiter; s.schreib('_reiter', reiter); offen = ''; gang = null; return zeichne(); }
      if (d.auf) { offen = offen === d.auf ? '' : d.auf; return zeichne(); }
      if (d.grenze !== undefined) { grenze = +d.grenze || null; return zeichne(); }
      if (d.schritt) { gang.schritt = +d.schritt; formular = false; return zeichne(); }
      if (d.kopier) {
        const a = artikel().find(x => x.id === gang.id), text = { Titel: a.name, Preis: String(a.preis ?? '').replace('.', ','), Text: a.anzeige }[d.kopier];
        try { await navigator.clipboard.writeText(text); b.textContent = d.kopier + ' kopiert ✓'; } catch { w.melde('Kopieren hat nicht geklappt.'); }
        return;
      }
      if (d.a) AKTION[d.a](id);
    });
    const FORM = {
      wunsch(f) {
        const t = f.text.value.trim(), x = L.leseWunsch({ inhalt: t.replace(/https?:\S+/g, '').trim(), text: '' }), link = L.linksIn(t)[0] || '';
        const name = x.name || L.seite(link); if (!name) return;
        const da = L.schonDa(wuensche(), { name, link }); if (da) { w.melde(`Steht schon da: „${da.name}“`); return; }
        f.reset(); aendern({ art: 'neu', liste: 'wunsch', ...L.schreibeWunsch({ name, preis: x.preis, link }) }, `„${name}“ steht auf der Wunschliste`);
      },
      artikel(f) { const t = f.text.value.trim(); if (!t) return; f.reset(); aendern({ art: 'neu', liste: 'verkauf', inhalt: t, text: '' }, `„${t}“ notiert`); },
      preis(f, id) {
        const p = L.leseBetrag(f.preis.value), e = eintraege().find(x => x.id === id); if (p === null) { w.melde('Bitte nur eine Zahl, zum Beispiel 45.'); return; }
        f.preis.blur(); aendern({ art: 'aendern', id, ...L.mitPreis(e, p), vorher: alsText(e) }, `Preis jetzt ${L.euro(p)}`);
      },
      verkauft(f, id) {
        const a = artikel().find(x => x.id === id), p = L.leseBetrag(f.preis.value); if (p === null) { w.melde('Für wie viel? Bitte nur eine Zahl.'); return; }
        f.preis.blur(); const n = 'verkauft-' + id;
        fertigMit(id, a.name, `Verkauft für ${L.euro(p)}`, { tun: () => s.schreib(n, { name: a.name, preis: p, am: heute() }), zurueck: () => s.loesche(n) });
      },
      fotos(f, id) { weiter(id, { fotos: f.fotos.value.trim() || 'auf dem Handy' }, 1); },
      preise(f, id) { const p = L.leseBetrag(f.preis.value), m = L.leseBetrag(f.mindestens.value); if (p === null) { w.melde('Bitte einen Preis eintragen, zum Beispiel 45.'); return; } weiter(id, { preis: p, mindestens: m, vb: f.vb.checked }, 2); },
      bauen(f, id) { const a = artikel().find(x => x.id === id), g = n => f[n].value; s.schreib('abholort', g('abholung').trim()); formular = false; weiter(id, { anzeige: L.anzeigentext({ name: a.name, zustand: g('zustand'), details: g('details'), grund: g('grund'), abholung: g('abholung'), versand: f.versand.checked }) }, 2); },
      text(f, id) { weiter(id, { anzeige: f.anzeige.value.trim() }, 3); }
    };
    function weiter(id, neu, schritt) {
      flaeche.getRootNode().activeElement?.blur();
      const a = artikel().find(x => x.id === id), b = { ...a, ...neu };
      gang.schritt = schritt;
      if (JSON.stringify(a) === JSON.stringify(b)) zeichne(); else sichere(b, '');
    }
    flaeche.addEventListener('submit', e => { e.preventDefault(); FORM[e.target.dataset.form](e.target, e.target.closest('[data-id]')?.dataset.id || e.target.closest('li')?.querySelector('[data-auf]')?.dataset.auf); });

    clearTimeout(nachlauf);
    zeichne(); hole(); planen();
    return () => { clearTimeout(uhr); spaeter(w); };
  },

  karte(flaeche, w) {
    const zeichne = () => {
      const heute = w.daten().heute, alle = L.mitWartenden(w.speicher.lies('_stand')?.eintraege || [], warteliste(w), heute).filter(e => e.liste === 'verkauf' && !L.istBeispiel(e)).map(L.leseArtikel);
      const n = warteliste(w).length, ab = alle.map(a => [a, L.verlaengerbar(a, heute)]).filter(([, r]) => r !== null).sort((a, b) => a[1] - b[1])[0];
      flaeche.innerHTML = n ? `<b>Listen</b><div class="sub">${n === 1 ? 'Eine Änderung ist' : n + ' Änderungen sind'} noch nicht in Todoist.</div>`
        : ab ? `<b>Anzeige verlängern</b><div class="sub">„${w.esc(ab[0].name)}“ läuft ${ab[1] < 1 ? 'heute' : ab[1] === 1 ? 'morgen' : `in ${ab[1]} Tagen`} ab</div>` : '';
    };
    w.beiAenderung(zeichne);
    zeichne(); spaeter(w, () => w.ende.aborted || zeichne()); // Rest von einem früheren Mal, falls die App zu früh beendet wurde
  },

  skriptBeispiel: beispielSkript()
};

function beispielSkript() {
  const vor = n => { const d = new Date(); d.setDate(d.getDate() - n); return L.plusTage(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`, 0); };
  let l = [
    { id: '1', liste: 'wunsch', inhalt: 'Japansäge ~42 €', text: '- Händler: https://example.com/saege', seit: vor(40) }, { id: '2', liste: 'wunsch', inhalt: 'Kopfhörer ~180 €', text: '- Händler: https://example.com/a\n- Alternative: https://example.org/b', seit: vor(9) },
    { id: '3', liste: 'wunsch', inhalt: 'Buch über Holzarten ~24,90 €', text: '', seit: vor(1) }, { id: '4', liste: 'wunsch', inhalt: 'Wanderrucksack', text: '', seit: vor(230) }, { id: '5', liste: 'wunsch', inhalt: 'Bandsäge ~690 €', text: '', seit: vor(75) },
    { id: '6', liste: 'verkauf', inhalt: 'Effektgerät', text: '- Fotos: https://example.com/fotos\n- Letzter Preis: 80 € VB\n- Mindestens: 60 €\n- Online: seit ' + L.deutsch(vor(20)) + ' (Kleinanzeigen)\n- Anzeigentext:\n  Verkaufe Effektgerät.', seit: vor(30) },
    { id: '7', liste: 'verkauf', inhalt: 'Monitor 24 Zoll', text: '- Fotos: auf dem Handy\n- Letzter Preis: 60 €\n- Anzeigentext:\n  Verkaufe Monitor.\n  Nur Abholung.', seit: vor(12) },
    { id: '8', liste: 'verkauf', inhalt: 'Gitarrenkoffer', text: '', seit: vor(3) }, { id: '9', liste: 'verkauf', inhalt: 'Kaffeemühle', text: '- Fotos: auf dem Handy\n- Letzter Preis: 25 €\n- Online: seit ' + L.deutsch(vor(55)) + ' (Kleinanzeigen)\n- Anzeigentext:\n  Verkaufe Kaffeemühle.', seit: vor(60) }
  ];
  return ({ befehle = [] }) => { l = L.mitWartenden(l, befehle, vor(0)).map(({ wartet, ...e }) => ({ ...e, id: e.id.replace('neu:', 'n') })); return { eintraege: l, ergebnisse: Object.fromEntries(befehle.map(b => [b.uuid, 'ok'])) }; };
}
