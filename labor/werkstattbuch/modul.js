// Werkstattbuch: Ansicht. Alles Rechnen steht in logik.js.
import * as l from './logik.js';

// Jeder Auftrag, Artikel und Händler ist ein eigener Eintrag: So überschreiben sich Handy und PC beim Abgleich nicht.
const ARTEN = { auftraege: 'auftrag-', artikel: 'artikel-', haendler: 'haendler-' };
function lade(w) {
  const namen = w.speicher.namen(), s = { fassung: 1 };
  for (const [liste, vorn] of Object.entries(ARTEN)) s[liste] = namen.filter(n => n.startsWith(vorn)).map(n => w.speicher.lies(n)).filter(x => x?.id);
  const nach = f => (a, b) => (f(a) > f(b)) - (f(a) < f(b));
  s.auftraege.sort(nach(x => x.seit + x.id)); s.artikel.sort(nach(x => x.seit + x.id)); s.haendler.sort((a, b) => (a.rang || 0) - (b.rang || 0));
  if (!s.haendler.length) s.haendler = structuredClone(l.LEER.haendler);
  return s;
}
function sichere(w, alt, neu) {
  for (const [liste, vorn] of Object.entries(ARTEN)) {
    const da = new Set(neu[liste].map(x => x.id));
    for (const x of alt[liste]) if (!da.has(x.id)) w.speicher.loesche(vorn + x.id);
    for (const x of neu[liste]) w.speicher.schreib(vorn + x.id, x); // Unverändertes überspringt der Speicher selbst
  }
}
const neueId = () => Date.now().toString(36) + crypto.randomUUID().slice(0, 4);

export default {
  id: 'werkstattbuch',
  name: 'Werkstattbuch',
  kurz: 'Aufträge, Sammelbestellungen und Rechnungsangaben, die voneinander wissen.',
  stil: 'stil.css',
  hosts: [],

  seite(flaeche, w) {
    const { esc } = w, heute = () => w.daten().heute;
    let s = lade(w), reiter = 'auftraege', offen = '', rechnung = null, abschluss = null, eingabe = { auftrag: w.start?.text || '' };
    const $ = q => flaeche.querySelector(q);
    /** Speichert und zeichnet. Mit Text erscheint eine Meldung, die den vorigen Stand zurückholen kann. */
    function setze(neu, text, spaeter) {
      const vorher = s;
      try { sichere(w, s, neu); } catch (e) { return w.melde(e.message); }
      s = neu; spaeter ? zeichneSpaeter() : zeichne();
      if (text) w.melde(text, () => { sichere(w, s, vorher); s = vorher; zeichne(); });
    }
    // Nach dem Ändern eines Feldes nicht sofort neu zeichnen: Sonst verschwindet der Knopf, den David gerade antippt, oder das nächste Feld.
    let wartet = false, gedrueckt = false, uhr;
    function zeichneSpaeter() {
      wartet = true; clearTimeout(uhr);
      uhr = setTimeout(() => { if (wartet && !gedrueckt && !flaeche.querySelector('input:focus,textarea:focus,select:focus')) zeichne(); }, 80);
    }
    flaeche.addEventListener('pointerdown', () => { gedrueckt = true; });
    for (const art of ['pointerup', 'pointercancel']) addEventListener(art, () => { gedrueckt = false; if (wartet) zeichneSpaeter(); }, { signal: w.ende });
    flaeche.addEventListener('focusout', () => { if (wartet) zeichneSpaeter(); });
    async function kopiere(text, was = 'Kopiert') {
      try { await navigator.clipboard.writeText(text); w.melde(was); } catch { w.melde('Kopieren ging nicht. Halte den Text gedrückt und kopiere ihn von Hand.'); }
    }

    // ---------- Aufträge ----------
    function vorschauAuftrag(t) {
      const a = l.leseAuftrag(t, heute());
      return !t.trim() ? 'Schreib einfach los, mit Kunde, Frist und Preis.' : `<b>${esc(a.arbeit || '?')}</b>` + [a.instrument, a.kunde && 'für ' + a.kunde, a.frist && 'bis ' + l.tagText(a.frist, heute()), a.preis != null && l.euro(a.preis), a.telefon, a.mail].filter(Boolean).map(x => ' · ' + esc(x)).join('');
    }
    function auftragZeile(a) {
      const auf = offen === a.id, spaet = a.frist && l.tageBis(heute(), a.frist) < 0 && !['fertig', 'abgeholt'].includes(a.status);
      return `<li data-id="${esc(a.id)}"><button type="button" class="kopf" data-tun="auf" aria-expanded="${auf}"><span><b>${esc(l.titel(a))}</b><span class="sub">${esc(a.arbeit)}</span><span class="sub">${esc(l.lageText(a, s, heute()))}</span></span><span class="rechts ${spaet ? 'spaet' : ''}">${a.frist ? esc(l.tagText(a.frist, heute())) : ''}</span></button>${auf ? auftragInnen(a) : ''}</li>`;
    }
    const feld = (name, titel, wert, mehr = '') => `<label>${titel}<input data-feld="${name}" value="${esc(wert ?? '')}" ${mehr}></label>`;
    function auftragInnen(a) {
      const weiter = { offen: ['arbeit', 'Anfangen'], arbeit: ['fertig', 'Fertig'], fertig: ['abgeholt', 'Abgeholt'], abgeholt: ['fertig', 'Doch nicht abgeholt'] }[a.status];
      const vorschlag = l.schritteFuer(a.arbeit), teile = s.artikel.filter(x => x.bezug.art === 'auftrag' && x.bezug.id === a.id);
      return `<div class="innen">
        <div class="knoepfe"><button class="btn" type="button" data-tun="status" data-wert="${weiter[0]}">${weiter[1]}</button><button class="btn leise" type="button" data-tun="rechnung">Rechnung</button>${a.telefon ? `<a class="btn leise" href="tel:${esc(a.telefon.replace(/[^\d+]/g, ''))}">Anrufen</a>` : ''}</div>
        ${a.schritte.map((x, i) => `<label class="haken"><input type="checkbox" data-schritt="${i}" ${x.fertig ? 'checked' : ''}><span class="${x.fertig ? 'fertig' : ''}">${esc(x.text)}</span></label>`).join('')}
        ${!a.schritte.length && vorschlag.length ? '<button class="btn leise breit" type="button" data-tun="schritte">Arbeitsschritte vorschlagen</button>' : ''}
        <form class="zeile" data-form="schritt"><input placeholder="Neuer Schritt" aria-label="Neuer Schritt" enterkeyhint="done"><button class="btn leise">Dazu</button></form>
        ${teile.length ? `<h3>Teile</h3>${teile.map(t => `<div>${t.menge > 1 ? t.menge + 'x ' : ''}${esc(t.name)} <span class="sub">${{ korb: 'im Korb', bestellt: 'bestellt', da: 'ist da' }[t.status]}</span></div>`).join('')}` : ''}
        <form class="zeile" data-form="teil"><input placeholder="Teil fehlt, z. B. Buchse 6,90" aria-label="Fehlendes Teil" enterkeyhint="done"><button class="btn leise">In den Korb</button></form>
        <details><summary>Angaben ändern</summary>
          ${feld('arbeit', 'Arbeit', a.arbeit)}${feld('instrument', 'Instrument', a.instrument)}${feld('kunde', 'Kunde', a.kunde)}
          <div class="paar">${feld('frist', 'Fertig bis', a.frist, 'type="date"')}${feld('preis', 'Preis', a.preis == null ? '' : l.euro(a.preis), 'inputmode="decimal"')}</div>
          ${feld('telefon', 'Telefon', a.telefon, 'type="tel"')}${feld('mail', 'E-Mail', a.mail, 'type="email"')}
          <label>Anschrift (zwei Zeilen)<textarea data-feld="adresse">${esc(a.adresse)}</textarea></label>
          <label>Notizen und Maße<textarea data-feld="notiz" placeholder="z. B. Saitenlage vorher 2,4 / 1,9 mm">${esc(a.notiz)}</textarea></label>
          <button class="btn leise" type="button" data-tun="weg">Auftrag löschen</button>
        </details></div>`;
    }
    function zeigeAuftraege() {
      const alle = l.sortiert(s.auftraege), laufend = alle.filter(a => a.status !== 'abgeholt'), alt = alle.filter(a => a.status === 'abgeholt');
      return `<form data-form="auftrag" autocomplete="off"><div class="zeile"><input name="text" placeholder="Tele von Kim: neuer Sattel bis Freitag 80 €" aria-label="Neuer Auftrag" enterkeyhint="done" value="${esc(eingabe.auftrag || '')}"><button class="btn">Anlegen</button></div><p class="vorschau">${vorschauAuftrag(eingabe.auftrag || '')}</p></form>
        ${laufend.length ? `<ul class="list">${laufend.map(auftragZeile).join('')}</ul>` : leer('Noch keine Aufträge.')}
        ${alt.length ? `<details${alt.some(a => a.id === offen) ? ' open' : ''}><summary>Abgeholt (${alt.length})</summary><ul class="list">${alt.map(auftragZeile).join('')}</ul></details>` : ''}${sicherung()}`;
    }
    const leer = text => `<div class="karte"><p>${text}</p>${s.auftraege.length || s.artikel.length ? '' : '<button class="btn leise" type="button" data-tun="beispiel">Mit erfundenen Beispielen ansehen</button>'}</div>`;
    const sicherung = () => `<details><summary>Sichern und übertragen</summary><p class="note">Kopiere ab und zu eine Sicherung und lege sie in deine Notizen. Einspielen ersetzt alles, was hier steht.</p>
      <div class="knoepfe"><button class="btn leise" type="button" data-tun="sichern">Sicherung kopieren</button><button class="btn leise" type="button" data-tun="leeren">Alles löschen</button></div>
      <form data-form="einspielen"><textarea aria-label="Sicherung einfügen" placeholder="Sicherung hier einfügen"></textarea><div class="knoepfe"><button class="btn leise">Einspielen</button></div></form></details>`;

    // ---------- Bestellen ----------
    function vorschauArtikel(t) {
      if (!t.trim()) return 'Mit Stückpreis, Händler und „für …“, wenn es nicht für dich ist.';
      const a = l.leseArtikel(t, s);
      return `<b>${a.menge > 1 ? a.menge + 'x ' : ''}${esc(a.name || '?')}</b> · ${a.preis == null ? 'ohne Preis' : l.euro(a.preis)} · ${esc(s.haendler.find(h => h.id === a.haendler)?.name)} · ${esc(l.bezugText(a, s))}`;
    }
    const artikelZeile = a => `<li data-artikel="${esc(a.id)}"><button type="button" class="kopf" data-tun="artikel" aria-expanded="${offen === a.id}"><span><b>${a.menge > 1 ? a.menge + 'x ' : ''}${esc(a.name)}</b><span class="sub">${esc(l.bezugText(a, s))}</span></span><span class="rechts">${a.preis == null ? 'Preis fehlt' : l.euro(l.wert(a))}</span></button>
      ${offen === a.id ? `<div class="innen"><div class="paar">${feld('menge', 'Anzahl', a.menge, 'type="number" min="1" max="99"')}${feld('preis', 'Stückpreis', a.preis == null ? '' : l.euro(a.preis), 'inputmode="decimal"')}</div>
        <label>Händler<select data-feld="haendler">${s.haendler.map(h => `<option value="${esc(h.id)}" ${h.id === a.haendler ? 'selected' : ''}>${esc(h.name)}</option>`).join('')}</select></label>
        <label>Für wen<select data-feld="bezug"><option value="selbst">für dich</option>${a.bezug.art === 'person' ? `<option value="person" selected>${esc(a.bezug.name)}</option>` : ''}${s.auftraege.filter(x => x.status !== 'abgeholt' || x.id === a.bezug.id).map(x => `<option value="${esc(x.id)}" ${x.id === a.bezug.id ? 'selected' : ''}>${esc(l.titel(x))}</option>`).join('')}</select></label>
        <div class="knoepfe">${/^https?:/.test(a.link) ? `<a class="btn leise" href="${esc(a.link)}" target="_blank" rel="noopener">Artikel ansehen</a>` : ''}<button class="btn leise" type="button" data-tun="artikelweg">Entfernen</button></div></div>` : ''}</li>`;
    function haendlerBlock(h) {
      const k = l.korb(s, h, heute()), unterwegs = s.artikel.filter(a => a.haendler === h.id && a.status === 'bestellt');
      const satz = { leer: 'Der Korb ist leer.', sammeln: `Noch ${l.euro(k.fehlt)} bis zum kostenlosen Versand.` + (k.frist ? ` Spätestens ${l.tagText(k.frist.tag, heute())} bestellen${k.frist.grund === 'auftrag' ? `, damit „${l.titel(k.frist.auftrag)}“ rechtzeitig fertig wird` : ''}.` : ''), reif: 'Kostenloser Versand erreicht. Du kannst bestellen.', entscheiden: `${k.frist?.grund === 'auftrag' ? `Für „${esc(l.titel(k.frist.auftrag))}“ wird es Zeit.` : 'Die Wartezeit ist um.'} Es fehlen ${l.euro(k.fehlt)}: auffüllen oder Versand zahlen?` }[k.lage];
      const misch = k.lage === 'entscheiden' ? l.fuellen(k.fehlt, h.fueller) : [];
      return `<section data-haendler="${esc(h.id)}"><h2>${esc(h.name)}</h2><div class="karte ${{ reif: 'ruhig', entscheiden: 'wichtig' }[k.lage] || ''}"><p>${k.lage === 'entscheiden' ? satz : esc(satz)}</p>
        ${k.artikel.length ? `<progress max="${h.mindest || 1}" value="${Math.min(k.gesamt, h.mindest)}" aria-label="Warenwert"></progress><div class="sub">${l.euro(k.gesamt)} von ${l.euro(h.mindest)}${k.ohnePreis ? ` · ${k.ohnePreis} ohne Preis` : ''}</div>` : ''}
        ${misch.map((m, i) => `<div class="knoepfe"><button class="btn leise breit" type="button" data-tun="fuellen" data-i="${i}">${m.teile.map(t => (t.menge > 1 ? t.menge + 'x ' : '') + esc(t.name)).join(' + ')} · ${l.euro(m.summe)}</button></div>`).join('')}
        ${k.lage === 'entscheiden' && !misch.length ? `<p class="sub">${h.fueller.length ? 'Deine Lückenfüller reichen dafür nicht.' : 'Trag unten bei den Regeln Lückenfüller ein, dann schlage ich dir passende vor.'}</p>` : ''}
        ${k.artikel.length ? `<div class="knoepfe"><button class="btn ${k.lage === 'sammeln' ? 'leise' : ''}" type="button" data-tun="bestellen">Ist bestellt</button><button class="btn leise" type="button" data-tun="liste">Liste kopieren</button></div>` : ''}</div>
        <ul class="list">${k.artikel.map(artikelZeile).join('')}</ul>
        ${unterwegs.length ? `<h3>Unterwegs</h3><ul class="list">${unterwegs.map(artikelZeile).join('')}</ul><div class="knoepfe"><button class="btn leise" type="button" data-tun="da">Paket ist da</button></div>` : ''}
        <details><summary>Regeln für ${esc(h.name)}</summary><div class="paar">${feld('h-mindest', 'Versandfrei ab', l.euro(h.mindest), 'inputmode="decimal"')}${feld('h-versand', 'Versand sonst', h.versand == null ? '' : l.euro(h.versand), 'inputmode="decimal" placeholder="unbekannt"')}${feld('h-frist', 'Höchstens warten (Tage)', h.frist, 'type="number" min="0" max="365" placeholder="egal"')}${feld('h-lieferung', 'Lieferung dauert (Tage)', h.lieferung, 'type="number" min="0" max="60"')}</div>
        <h3>Lückenfüller</h3>${h.fueller.map((f, i) => `<div class="kopier"><span>${esc(f.name)} · ${l.euro(f.preis)}</span><button class="weg" type="button" data-tun="fuellerweg" data-i="${i}" aria-label="${esc(f.name)} entfernen">✕</button></div>`).join('')}
        <form class="zeile" data-form="fueller"><input placeholder="Saiten 6,90" aria-label="Neuer Lückenfüller" enterkeyhint="done"><button class="btn leise">Dazu</button></form></details></section>`;
    }
    function zeigeBestellen() {
      return `<form data-form="artikel" autocomplete="off"><div class="zeile"><input name="text" placeholder="2x Poti 500k 4,90 für Kim" aria-label="Neuer Artikel" enterkeyhint="done" value="${esc(eingabe.artikel || '')}"><button class="btn">Dazu</button></div><p class="vorschau">${vorschauArtikel(eingabe.artikel || '')}</p></form>
        ${abschluss ? zeigeAbschluss() : ''}${s.haendler.map(haendlerBlock).join('')}
        <details><summary>Weiterer Händler</summary><form class="zeile" data-form="haendler"><input placeholder="Name" aria-label="Name des Händlers" enterkeyhint="done"><button class="btn leise">Anlegen</button></form></details>`;
    }
    function zeigeAbschluss() {
      const g = l.abrechnung(abschluss.artikel, s, abschluss.versand).filter(x => x.fremd);
      return g.length ? `<div class="karte ruhig"><b>Wer bekommt noch Geld von wem?</b>${g.map(x => `<button type="button" class="kopier" data-kopie="${esc(l.nachricht(x))}"><span>${esc(x.name)} schuldet dir ${l.euro(x.betrag)}</span><small>Nachricht kopieren</small></button>`).join('')}<button class="btn leise" type="button" data-tun="abschlusszu">Schließen</button></div>` : '';
    }

    // ---------- Rechnung ----------
    function zeigeRechnung() {
      if (!rechnung) return `<div class="karte"><p>Für die Buchhaltungsseite der Werkstatt: Ich suche dir alle Angaben zusammen, du kopierst sie Feld für Feld.</p></div>
        <h2>Aus einem Auftrag</h2>${s.auftraege.length ? `<ul class="list">${l.sortiert(s.auftraege).map(a => `<li data-id="${esc(a.id)}"><button type="button" class="kopf" data-tun="rechnung"><span><b>${esc(l.titel(a))}</b><span class="sub">${esc(a.arbeit)}</span></span><span class="rechts">${a.preis == null ? '' : l.euro(a.preis)}</span></button></li>`).join('')}</ul>` : '<p class="note">Noch keine Aufträge.</p>'}
        <h2>Vom Zettel</h2><p class="note">Fotografiere den Zettel, tippe in Google Fotos auf „Lens“, markiere den Text und kopiere ihn. Dann hier einfügen.</p>
        <form data-form="zettel"><textarea aria-label="Text vom Zettel" placeholder="Name, Anschrift, Posten …">${esc(eingabe.zettel || '')}</textarea><div class="knoepfe"><button class="btn">Angaben heraussuchen</button></div></form>`;
      const r = rechnung, p = l.rechnungPruefen(r);
      const kopie = (titel, wert) => wert ? `<li><button type="button" class="kopier" data-kopie="${esc(wert)}"><span><span class="sub">${titel}</span><br>${esc(wert)}</span><small>Kopieren</small></button></li>` : '';
      return `<div class="karte ${p.hinweise.length ? 'wichtig' : 'ruhig'}">${p.hinweise.length ? p.hinweise.map(esc).join('<br>') : 'Alles da.'}</div>
        <ul class="list">${kopie('Name', r.name)}${kopie('Straße', r.strasse)}${kopie('Postleitzahl', r.plz)}${kopie('Ort', r.ort)}${kopie('E-Mail', r.mail)}${kopie('Telefon', r.telefon)}${r.posten.map(x => kopie(x.preis == null ? 'Posten ohne Preis' : 'Posten zu ' + l.euro(x.preis), x.text)).join('')}</ul>
        <p class="ende">Summe ${l.euro(p.gesamt)}</p><p class="note">Falls 19 % Mehrwertsteuer enthalten sind: netto ${l.euro(p.netto)}, Steuer ${l.euro(p.steuer)}. Ob das für eure Rechnungen gilt, weißt du besser als ich.</p>
        <div class="knoepfe"><button class="btn" type="button" data-kopie="${esc(l.rechnungText(r))}">Alles kopieren</button><button class="btn leise" type="button" data-tun="rechnungzu">Zurück</button></div>
        <details data-korrektur><summary>Berichtigen</summary>${[['name', 'Name'], ['strasse', 'Straße'], ['plz', 'Postleitzahl'], ['ort', 'Ort'], ['mail', 'E-Mail'], ['telefon', 'Telefon']].map(([k, t]) => feld('r-' + k, t, r[k])).join('')}
        <h3>Posten</h3>${r.posten.map((x, i) => `<div class="posten"><input data-posten="${i}" data-art="text" value="${esc(x.text)}" aria-label="Posten"><input data-posten="${i}" data-art="preis" value="${x.preis == null ? '' : l.euro(x.preis)}" inputmode="decimal" aria-label="Preis"><button class="weg" type="button" data-tun="postenweg" data-i="${i}" aria-label="Posten entfernen">✕</button></div>`).join('')}<button class="btn leise" type="button" data-tun="postenneu">Posten dazu</button></details>`;
    }

    // ---------- Zeichnen und Bedienen ----------
    function zeichne() {
      // Aufgeklappte Bereiche bleiben beim Neuzeichnen offen
      wartet = false;
      const auf = new Set([...flaeche.querySelectorAll('details[open]>summary')].map(x => x.textContent.replace(/\d+/g, '')));
      const tut = l.anstehend(s, heute());
      flaeche.innerHTML = `<div class="wahlleiste">${[['auftraege', 'Aufträge'], ['bestellen', 'Bestellen'], ['rechnung', 'Rechnung']].map(([k, t]) => `<button type="button" data-reiter="${k}" aria-pressed="${k === reiter}">${t}</button>`).join('')}</div>
        ${reiter === 'auftraege' && tut.length ? `<div class="karte wichtig">${tut.map(t => `<button type="button" class="kopier" data-ziel="${t.art}" data-id="${esc(t.id)}"><span>${esc(t.text)}</span><small>Ansehen</small></button>`).join('')}</div>` : ''}
        ${{ auftraege: zeigeAuftraege, bestellen: zeigeBestellen, rechnung: zeigeRechnung }[reiter]()}`;
      for (const d of flaeche.querySelectorAll('details')) if (auf.has(d.querySelector('summary').textContent.replace(/\d+/g, ''))) d.open = true;
    }

    flaeche.addEventListener('click', e => {
      const b = e.target.closest('button');
      if (!b) return;
      const id = b.closest('[data-id]')?.dataset.id, aid = b.closest('[data-artikel]')?.dataset.artikel, hid = b.closest('[data-haendler]')?.dataset.haendler;
      const auftrag = s.auftraege.find(a => a.id === id), h = s.haendler.find(x => x.id === hid);
      if (b.dataset.reiter) { reiter = b.dataset.reiter; offen = ''; return zeichne(); }
      if (b.dataset.kopie) return void kopiere(b.dataset.kopie);
      if (b.dataset.ziel) { reiter = b.dataset.ziel === 'auftrag' ? 'auftraege' : 'bestellen'; offen = b.dataset.id; zeichne(); return void (b.dataset.ziel === 'auftrag' ? $(`li[data-id="${CSS.escape(offen)}"]`) : $(`[data-haendler="${CSS.escape(offen)}"]`))?.scrollIntoView({ block: 'start' }); }
      const tun = {
        auf: () => { offen = offen === id ? '' : id; zeichne(); },
        artikel: () => { offen = offen === aid ? '' : aid; zeichne(); },
        status: () => setze(l.auftragAendern(s, id, { status: b.dataset.wert }), `„${l.titel(auftrag)}“: ${l.STATUS[b.dataset.wert]}`),
        schritte: () => setze(l.auftragAendern(s, id, { schritte: l.schritteFuer(auftrag.arbeit).map(text => ({ text, fertig: false })) })),
        weg: () => setze(l.auftragWeg(s, id), 'Auftrag gelöscht'),
        rechnung: () => { rechnung = l.rechnungAus(auftrag, s); reiter = 'rechnung'; zeichne(); },
        artikelweg: () => setze(l.artikelWeg(s, aid), 'Entfernt'),
        bestellen: () => { abschluss = { artikel: l.korb(s, h, heute()).artikel, versand: l.korb(s, h, heute()).fehlt ? h.versand || 0 : 0 }; setze(l.bestellt(s, hid, heute()), `${h.name}: als bestellt vermerkt`); flaeche.scrollIntoView?.({ block: 'start' }); },
        liste: () => kopiere(l.korb(s, h, heute()).artikel.map(a => `${a.menge}x ${a.name}${a.link ? ' ' + a.link : ''}`).join('\n'), 'Liste kopiert'),
        da: () => setze(l.angekommen(s, hid), 'Teile sind da'),
        fuellen: () => { const m = l.fuellen(l.korb(s, h, heute()).fehlt, h.fueller)[+b.dataset.i]; if (m) setze(m.teile.reduce((n, t) => l.artikelNeu(n, { name: t.name, menge: t.menge, preis: t.preis, haendler: hid, bezug: { art: 'selbst' }, link: '' }, neueId(), heute()), s), 'In den Korb gelegt'); },
        fuellerweg: () => setze(l.haendlerAendern(s, hid, { fueller: h.fueller.filter((_, i) => i !== +b.dataset.i) })),
        abschlusszu: () => { abschluss = null; zeichne(); },
        rechnungzu: () => { rechnung = null; zeichne(); },
        postenweg: () => { rechnung.posten.splice(+b.dataset.i, 1); zeichne(); },
        postenneu: () => { rechnung.posten.push({ text: '', preis: null }); zeichne(); },
        beispiel: () => setze(l.beispielStand(heute()), 'Beispiele geladen'),
        sichern: () => kopiere(JSON.stringify(s), 'Sicherung kopiert'),
        leeren: () => { offen = ''; setze(structuredClone(l.LEER), 'Alles gelöscht'); }
      }[b.dataset.tun];
      tun?.();
    });
    flaeche.addEventListener('input', e => {
      const f = e.target.closest('form')?.dataset.form;
      if (f === 'auftrag') { eingabe.auftrag = e.target.value; $('.vorschau').innerHTML = vorschauAuftrag(e.target.value); }
      if (f === 'artikel') { eingabe.artikel = e.target.value; $('.vorschau').innerHTML = vorschauArtikel(e.target.value); }
      if (f === 'zettel') eingabe.zettel = e.target.value;
    });
    flaeche.addEventListener('change', e => {
      const t = e.target, wert = t.value.trim(), id = t.closest('[data-id]')?.dataset.id, aid = t.closest('[data-artikel]')?.dataset.artikel, hid = t.closest('[data-haendler]')?.dataset.haendler;
      if (t.dataset.schritt) { const a = s.auftraege.find(x => x.id === id); return setze(l.auftragAendern(s, id, { schritte: a.schritte.map((x, i) => i === +t.dataset.schritt ? { ...x, fertig: t.checked } : x), status: a.status === 'offen' ? 'arbeit' : a.status })); }
      if (t.dataset.posten) { rechnung.posten[+t.dataset.posten][t.dataset.art] = t.dataset.art === 'preis' ? l.cent(wert) : wert; rechnung.summe = null; return zeichneSpaeter(); }
      const f = t.dataset.feld;
      if (!f) return;
      const falsch = () => { w.melde('Das habe ich nicht verstanden.'); zeichne(); };
      const betrag = l.cent(wert), zahl = Math.round(+wert);
      if (f.startsWith('r-')) { rechnung[f.slice(2)] = wert; return zeichneSpaeter(); }
      if (f.startsWith('h-')) {
        const k = f.slice(2), geld = k === 'mindest' || k === 'versand';
        if (wert && (geld ? betrag == null : !(zahl >= 0)) || !wert && ['mindest', 'lieferung'].includes(k)) return falsch();
        return setze(l.haendlerAendern(s, hid, { [k]: !wert ? null : geld ? betrag : zahl }), '', true);
      }
      if (aid) {
        if (f === 'preis' && wert && betrag == null || f === 'menge' && !(zahl >= 1)) return falsch();
        const alt = s.artikel.find(a => a.id === aid).bezug;
        return setze(l.artikelAendern(s, aid, { [f]: f === 'preis' ? betrag : f === 'menge' ? zahl : f === 'bezug' ? (wert === 'selbst' ? { art: 'selbst' } : wert === 'person' ? alt : { art: 'auftrag', id: wert }) : wert }), '', true);
      }
      if (id) {
        if (f === 'preis' && wert && betrag == null) return falsch();
        setze(l.auftragAendern(s, id, { [f]: f === 'preis' ? betrag : f === 'frist' ? wert || null : wert }), '', true);
      }
    });
    flaeche.addEventListener('submit', e => {
      e.preventDefault();
      const f = e.target, feld = f.querySelector('input,textarea'), text = feld.value.trim(), id = f.closest('[data-id]')?.dataset.id, hid = f.closest('[data-haendler]')?.dataset.haendler;
      if (!text) return;
      ({
        auftrag() { const a = l.leseAuftrag(text, heute()); if (!a.arbeit) return; eingabe.auftrag = ''; const neu = neueId(); offen = neu; setze(l.auftragNeu(s, a, neu, heute()), 'Auftrag angelegt'); },
        artikel() { const a = l.leseArtikel(text, s); if (!a.name) return; eingabe.artikel = ''; setze(l.artikelNeu(s, a, neueId(), heute()), 'In den Korb gelegt'); $('[data-form=artikel] input').focus(); },
        teil() { const a = l.leseArtikel(text, s); if (a.name) setze(l.artikelNeu(s, { ...a, bezug: { art: 'auftrag', id } }, neueId(), heute()), `In den Korb: ${a.name}`); },
        schritt() { const a = s.auftraege.find(x => x.id === id); setze(l.auftragAendern(s, id, { schritte: [...a.schritte, { text, fertig: false }] })); $('[data-form=schritt] input')?.focus(); },
        fueller() { const a = l.leseArtikel(text, { haendler: [] }), h = s.haendler.find(x => x.id === hid); if (!a.preis) return w.melde('Schreib den Preis dazu, z. B. „Saiten 6,90“.'); setze(l.haendlerAendern(s, hid, { fueller: [...h.fueller, { name: a.name, preis: a.preis }] })); },
        haendler() { setze({ ...s, haendler: [...s.haendler, { id: neueId(), rang: s.haendler.length, name: text, mindest: 5000, versand: null, frist: null, lieferung: 3, fueller: [] }] }, `${text} angelegt. Prüfe die Regeln.`); },
        zettel() { rechnung = l.leseRechnung(text); zeichne(); },
        einspielen() { const neu = l.ausSicherung(text); neu ? setze(neu, 'Sicherung eingespielt') : w.melde('Das ist keine Sicherung aus dem Werkstattbuch.'); }
      })[f.dataset.form]?.();
    });
    w.beiAenderung(() => { s = lade(w); zeichneSpaeter(); });
    zeichne();
  },

  karte(flaeche, w) {
    const zeichne = () => {
      const s = lade(w), t = l.anstehend(s, w.daten().heute), n = s.auftraege.filter(a => ['offen', 'arbeit'].includes(a.status)).length;
      flaeche.innerHTML = `<b>Werkstatt</b>${t.length ? t.slice(0, 2).map(x => `<div>${w.esc(x.text)}</div>`).join('') + (t.length > 2 ? `<div class="sub">und ${t.length - 2} mehr</div>` : '') : `<div class="sub">${n ? `${n} ${n === 1 ? 'Auftrag' : 'Aufträge'} offen, nichts drängt.` : 'Keine offenen Aufträge.'}</div>`}`;
    };
    w.beiAenderung(zeichne);
    zeichne();
  }
};
