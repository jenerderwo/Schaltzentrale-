// Werkrechner: Ansicht. Jeder Rechner ist eine Zeile in RECHNER: Felder (Name, Vorgabe, Beschriftung) und was herauskommt.
import * as l from './logik.js';
const { de } = l;
const gross = (wert, was, rest = '') => `<div class="karte"><div class="gross">${wert}</div>${was}${rest ? `<p class="sub">${rest}</p>` : ''}</div>`;
const FEHLT = '<p class="note">Trag alle Maße ein, dann rechne ich.</p>';
const tabelle = (kopf, zeilen) => `<table><tr>${kopf.map(k => `<th>${k}</th>`).join('')}</tr>${zeilen.map(z => `<tr>${z.map(x => `<td>${x}</td>`).join('')}</tr>`).join('')}</table>`;
const mm = x => de(x) + ' mm';

const RECHNER = {
  lage: ['Saitenlage', 'Wie viel muss am Steg weg oder dazu?', [['ist', '2,4', 'Gemessen (mm)'], ['soll', '1,8', 'Gewünscht (mm)'], ['bund', '12', 'Gemessen am Bund']], v => {
    const d = l.stegAenderung({ ist: v.ist, soll: v.soll, messBund: v.bund });
    if (d == null) return FEHLT;
    return Math.abs(d) < 0.005 ? gross('Passt', 'Am Steg ist nichts zu tun.') : gross(mm(Math.abs(d)), d < 0 ? 'am Steg tiefer' : 'am Steg höher', 'Stell vorher die Halskrümmung ein, sie verändert die Messung. Bei Stegeinlagen die Unterseite schleifen und beide Seiten einzeln messen.');
  }],
  sattel: ['Sattelkerben', 'Gleich viel Luft zwischen den Saiten, statt gleicher Abstand der Mitten.', [['breite', '43', 'Sattelbreite (mm)'], ['staerken', '10 13 17 26 36 46', 'Saiten, hohe zuerst', 'lang text'], ['bass', '3,5', 'Rand Bass (mm)'], ['diskant', '3', 'Rand Diskant (mm)']], v => {
    const k = l.kerben({ breite: v.breite, randBass: v.bass, randDiskant: v.diskant, staerken: l.staerkenAus(v.staerken) || [] });
    if (!k) return '<p class="note">Das geht so nicht auf. Prüf Breite, Ränder und Saitenstärken.</p>';
    return `<svg class="zeichnung" viewBox="-1 0 ${v.breite + 2} 13" role="img" aria-label="Sattel von vorn"><rect class="holz" x="0" y="3" width="${v.breite}" height="7" rx=".6"/>${k.liste.map(s => `<line class="kerbe" x1="${s.mitte}" x2="${s.mitte}" y1="3.4" y2="5" stroke-width="${s.staerke}"/><text x="${s.mitte}" y="2.3" font-size="2.3" text-anchor="middle">${s.nr}</text>`).join('')}<text x="0" y="12.6" font-size="2.3">Bass</text><text x="${v.breite}" y="12.6" font-size="2.3" text-anchor="end">Diskant</text></svg>
      ${tabelle(['Saite', 'Mitte ab Bass-Kante', 'Kerbe breit'], k.liste.map(s => [s.nr, mm(s.mitte), mm(s.staerke)]))}<p class="sub">Dazwischen bleiben überall ${mm(k.luft)} Luft. Die Kerbe darf etwas breiter sein als die Saite.</p>`;
  }],
  mensur: ['Mensur finden', 'Miss vom Sattel bis zur Mitte eines Bundes.', [['abstand', '323,9', 'Abstand (mm)'], ['nr', '12', 'Bund']], v => {
    const m = l.mensurAus(v.abstand, v.nr);
    return m ? gross(mm(Math.round(m.mensur * 10) / 10), l.zollText(m.mensur), m.nah.length ? 'Dicht dran: ' + m.nah.map(n => `${n.name} (${mm(n.mm)})`).join(', ') + '.' : 'Keine übliche Mensur in der Nähe.') : FEHLT;
  }],
  buende: ['Bundtabelle', 'Alle Maße ab Sattel, damit sich Messfehler nicht summieren.', [['mensur', '648', 'Mensur (mm)'], ['anzahl', '22', 'Bünde']], v => v.mensur >= 200 && v.mensur <= 1200 && v.anzahl >= 1 && v.anzahl <= 36 ? tabelle(['Bund', 'Ab Sattel', 'Ab vorigem'], l.bundtabelle(v.mensur, Math.round(v.anzahl)).map(b => [b.nr, mm(b.vomSattel), mm(b.vomVorigen)])) + '<p class="sub">Für schräge Bünde nimm den Griffbrett-Rechner.</p>' : FEHLT],
  radius: ['Radius', 'Lineal quer aufs Griffbrett legen und den Spalt darunter am Rand messen.', [['sehne', '50', 'Breite (mm)'], ['hoehe', '1,3', 'Spalt am Rand (mm)'], ['r0', '', 'Radius am Sattel (mm)'], ['r12', '', 'Radius am 12. Bund (mm)'], ['spreizung', '52', 'Saiten am Steg, außen (mm)'], ['anzahl', '6', 'Saiten']], v => {
    const r = l.radiusAus(v.sehne, v.hoehe), amSteg = l.kegel(v.r0, v.r12), b = l.stegBogen(amSteg || r, v.spreizung, v.anzahl);
    return (r ? gross(de(r, 0) + ' mm', l.zollText(r), 'Ein Zehntel beim Spalt verschiebt das Ergebnis stark. Miss mit Fühlerlehre.') : FEHLT) + (amSteg > 0 ? `<p>Am Steg gehört dazu ein Radius von <b>${de(amSteg, 0)} mm</b>, wenn er gleichmäßig weiterwächst.</p>` : '')
      + (b ? `<h3>Reiter am Steg</h3>${tabelle(['Saite', 'tiefer als die Mitte'], b.map((x, i) => [i + 1, mm(x)]))}<p class="sub">Gerechnet mit ${amSteg > 0 ? 'dem Radius am Steg' : 'dem gemessenen Radius'}. Für einen Bogen, der von Sattel zu Steg flacher wird, trag die beiden Radien ein.</p>` : '');
  }],
  keil: ['Halskeil', 'Wenn die Reiter schon ganz unten oder oben sind.', [['hoch', '2', 'Saiten am Steg höher um (mm)'], ['tasche', '76', 'Länge der Halstasche (mm)'], ['steg', '257', 'Taschenkante bis Steg (mm)']], v => {
    const k = l.halskeil({ hoch: v.hoch, tasche: v.tasche, bisSteg: v.steg });
    return k ? gross(mm(Math.abs(k.dicke)), v.hoch >= 0 ? 'dick am Ende der Tasche zum Steg hin, auf null auslaufend' : 'dick am Ende der Tasche zum Hals hin, auf null auslaufend', `Das kippt den Hals um ${de(Math.abs(k.winkel))} Grad. Die Taschenkante ist die, an der der Hals den Korpus verlässt.`) : FEHLT;
  }],
  kondensator: ['Kondensator', 'Tipp ab, was draufsteht.', [['text', '473', 'Aufdruck', 'lang text']], (v, esc) => { const n = l.kondensator(v.text); return n == null ? '<p class="note">Zum Beispiel 473, 104K, .022 oder 4n7.</p>' : gross(esc(l.kapText(n)), 'Kapazität', 'Üblich für die Tonblende sind 47 nF bei Einspulern und 22 nF bei Humbuckern.'); }],
  pickup: ['Tonabnehmer', 'Miss an der Buchse, Volumen voll auf, nur ein Tonabnehmer gewählt.', [['gemessen', '7,77', 'Gemessen (kΩ)'], ['poti', '500', 'Volumenpoti (kΩ)']], v => { const r = l.tonabnehmer(v.gemessen, v.poti); return r ? gross(de(r) + ' kΩ', 'hat der Tonabnehmer selbst', 'Potis streuen oft um 10 bis 20 %. Genauer ist es mit abgelötetem Kabel.') : '<p class="note">Der gemessene Wert muss kleiner sein als das Poti. Ist er gleich groß, ist der Tonabnehmer unterbrochen.</p>'; }]
};

export default {
  id: 'werkrechner',
  name: 'Werkrechner',
  kurz: 'Acht kleine Rechner für die Werkbank, von der Saitenlage bis zum Kondensator.',
  stil: 'stil.css',
  hosts: [],
  seite(flaeche, w) {
    let was = w.speicher.lies('_was', 'lage'), werte = w.speicher.lies('_werte', {});
    if (!RECHNER[was]) was = 'lage';
    const wert = (f, vorgabe) => werte[was]?.[f] ?? vorgabe;
    const rechne = () => {
      const [, , felder, ergebnis] = RECHNER[was];
      const v = Object.fromEntries(felder.map(([f, vorgabe, , art = '']) => [f, art.includes('text') ? wert(f, vorgabe) : l.zahl(wert(f, vorgabe))]));
      flaeche.querySelector('.ergebnis').innerHTML = ergebnis(v, w.esc);
    };
    const zeichne = () => {
      const [, satz, felder] = RECHNER[was];
      flaeche.innerHTML = `<div class="wahl">${Object.entries(RECHNER).map(([k, [t]]) => `<button type="button" data-was="${k}" aria-pressed="${k === was}">${t}</button>`).join('')}</div>
        <h2>${RECHNER[was][0]}</h2><p class="note">${satz}</p>
        <div class="felder">${felder.map(([f, vorgabe, titel, art = '']) => `<label class="${art.includes('lang') ? 'lang' : ''}">${titel}<input data-f="${f}" value="${w.esc(wert(f, vorgabe))}" ${art.includes('text') ? 'autocomplete="off" autocapitalize="off"' : 'inputmode="decimal"'}></label>`).join('')}</div><div class="ergebnis" aria-live="polite"></div>`;
      rechne();
    };
    flaeche.addEventListener('click', e => { const k = e.target.closest('[data-was]')?.dataset.was; if (k) { was = k; w.speicher.schreib('_was', was); zeichne(); } });
    flaeche.addEventListener('focusin', e => { if (e.target.matches('input')) e.target.select(); });
    flaeche.addEventListener('input', e => { werte = { ...werte, [was]: { ...werte[was], [e.target.dataset.f]: e.target.value.slice(0, 80) } }; w.speicher.schreib('_werte', werte); rechne(); });
    zeichne();
  }
};
