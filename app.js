// Darstellung und Bedienung. Logik liegt in logik/, Netz und Speicher in dienst.js.
import { parse, dueString } from './logik/parse.js';
import { gruppieren, kurzDatum, neueFaelligkeit, tagPlus, wann, wannText } from './logik/aufgaben.js';
import { erstelleAbgleich } from './logik/abgleich.js';
import * as dienst from './dienst.js';

// STARTVERHALTEN (Spezifikation E10): Reiter beim Öffnen und Reiter rechts neben „Heute“.
// Möglich sind 'zuletzt' oder ein Reiter wie 'uebersicht'.
const START = 'heute';
const NACH_HEUTE = 'zuletzt';
const FRIST = 5000;          // so lange geht „Rückgängig“ (ms)
const ABGLEICH_ALLE = 120000;

const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// ---------- Uhr ----------
function uhr() {
  const d = new Date();
  $('clock').textContent = d.getHours() + ':' + String(d.getMinutes()).padStart(2, '0');
  $('datum').textContent = d.toLocaleDateString('de-DE', { weekday: 'long', day: 'numeric', month: 'long' });
}
uhr(); setInterval(uhr, 10000);

// ---------- Reiter ----------
const ICON = {
  heute: '<path d="M4 6h16v14H4z"/><path d="M4 10h16M8 3v4M16 3v4"/>',
  uebersicht: '<rect x="4" y="4" width="7" height="7" rx="1.5"/><rect x="13" y="4" width="7" height="7" rx="1.5"/><rect x="4" y="13" width="7" height="7" rx="1.5"/><rect x="13" y="13" width="7" height="7" rx="1.5"/>',
  aufgaben: '<path d="M5 6l2 2 3-3M5 13l2 2 3-3M13 7h6M13 14h6M5 20h14"/>',
  werkstatt: '<path d="M14 4l6 6-3 3-6-6zM11 7l-7 7 6 6 7-7"/>',
  urlaub: '<path d="M3 20h18M12 20V9M12 9c-3-3-7-2-8 0 3-1 5 0 8 0zm0 0c3-3 7-2 8 0-3-1-5 0-8 0z"/>'
};
const REITER = Object.keys(ICON);
const track = $('track');
const gemerkt = localStorage.getItem('zentrale-reiter');
const zuletzt = REITER.includes(gemerkt) ? gemerkt : '';
const nachHeute = NACH_HEUTE === 'zuletzt' ? zuletzt : NACH_HEUTE;
if (nachHeute && nachHeute !== 'heute') $('heute').after($(nachHeute));
const panes = [...document.querySelectorAll('.pane')];
$('tabs').innerHTML = REITER.map(id => `<button type="button" data-id="${id}" aria-current="false"><svg viewBox="0 0 24 24" aria-hidden="true">${ICON[id]}</svg>${esc($(id).dataset.name)}</button>`).join('');
let aktiv = -1;
function markiere(i) {
  if (i === aktiv) return;
  aktiv = i;
  const id = panes[i].id;
  for (const b of $('tabs').children) b.setAttribute('aria-current', b.dataset.id === id);
  if (id !== 'heute') localStorage.setItem('zentrale-reiter', id);
}
function zeige(id, sanft) {
  const i = panes.findIndex(p => p.id === id);
  if (i < 0) return;
  track.scrollTo({ left: i * track.clientWidth, behavior: sanft && !matchMedia('(prefers-reduced-motion: reduce)').matches ? 'smooth' : 'auto' });
  markiere(i);
}
$('tabs').addEventListener('click', e => { const b = e.target.closest('button'); if (b) zeige(b.dataset.id, true); });
let scrollT;
track.addEventListener('scroll', () => { clearTimeout(scrollT); scrollT = setTimeout(() => markiere(Math.round(track.scrollLeft / track.clientWidth)), 60); }, { passive: true });
addEventListener('resize', () => { track.scrollLeft = aktiv * track.clientWidth; });
document.addEventListener('keydown', e => {
  if (e.target.closest('input, dialog')) return;
  const n = aktiv + (e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0);
  if (n !== aktiv && panes[n]) zeige(panes[n].id, true);
});
zeige(START === 'zuletzt' ? zuletzt || 'heute' : START, false);

// ---------- Meldungen ----------
let toastT;
function toast(text, undo) {
  clearTimeout(toastT);
  const el = $('toast');
  el.innerHTML = `<span>${esc(text)}</span>` + (undo ? '<button type="button">Rückgängig</button>' : '');
  el.hidden = false;
  if (undo) el.querySelector('button').onclick = () => { el.hidden = true; undo(); };
  toastT = setTimeout(() => { el.hidden = true; }, FRIST - 200);
}

// ---------- Stand und Abgleich ----------
const FEHLER = {
  netz: 'Kein Netz. Änderungen werden gemerkt und später übertragen.',
  skript: 'Das Google-Skript antwortet gerade nicht. Änderungen werden gemerkt.',
  schluessel: 'Der App-Schlüssel stimmt nicht. Bitte unter „Übersicht“ die Verbindung ändern.',
  todoist: 'Todoist antwortet gerade nicht. Änderungen werden gemerkt.',
  todoist_anmeldung: 'Todoist lässt das Skript nicht hinein. Der Token im Google-Skript muss erneuert werden.',
  intern: 'Im Google-Skript ist ein Fehler aufgetreten. Änderungen werden gemerkt.'
};
const uhrzeit = ms => new Date(ms).toLocaleTimeString('de-DE', { hour: 'numeric', minute: '2-digit' });
const abgleich = erstelleAbgleich({ stand: dienst.standLesen(), speichere: dienst.standSpeichern, sende: dienst.sende, geaendert: () => zeichne(), melde: t => toast(t) });
const holen = () => { if (dienst.verbindung()) abgleich.abgleichen(); };

function aendern(befehl, text) {
  const b = { uuid: crypto.randomUUID(), ...befehl };
  abgleich.befehl(b, FRIST);
  toast(text, () => abgleich.zurueck(b.uuid));
  setTimeout(holen, FRIST + 50);
}

// ---------- Aufgaben ----------
let offen = '';
const notiz = t => [t.wartet ? 'wird gespeichert …' : '', t.serie ? '↻ wiederkehrend' : '', t.notiz].filter(Boolean).join(' · ');
const spalten = t => `<span class="box"></span><span><span class="what">${esc(t.inhalt)}</span>${notiz(t) ? `<span class="sub">${esc(notiz(t))}</span>` : ''}</span><span class="when">${esc(wann(t))}</span>`;
const spaet = t => t.faellig && t.faellig.slice(0, 10) < tagPlus(0) ? 'late' : '';
function zeile(t) {
  if (t.wartet) return `<li><div class="task fest">${spalten(t)}</div></li>`;
  const auf = offen === t.id;
  return `<li class="${spaet(t)}" data-id="${esc(t.id)}"><button type="button" class="task" aria-expanded="${auf}">${spalten(t)}</button>${auf ? '<div class="act"><button type="button" class="ok" data-a="erledigt">Erledigt</button><button type="button" data-a="morgen">Morgen</button><button type="button" data-a="woche">In einer Woche</button><input enterkeyhint="done" placeholder="Neues Datum, z. B. Fr 15 Uhr" aria-label="Neues Datum"><span class="hint"></span></div>' : ''}</li>`;
}
function zeichneAufgaben() {
  const aufgaben = abgleich.aufgaben();
  if (!aufgaben) {
    const text = !dienst.verbindung() || abgleich.fehler() ? '' : 'Aufgaben werden geladen …';
    $('listen').innerHTML = `<p class="note">${text}</p>`; $('heuteListe').innerHTML = `<li class="note">${text}</li>`;
    return;
  }
  const g = gruppieren(aufgaben);
  const liste = l => `<ul class="list">${l.map(zeile).join('')}</ul>`;
  const block = (titel, l) => l.length ? `<h3>${titel}</h3>${liste(l)}` : '';
  const klappe = (id, titel, l) => l.length ? `<details id="${id}"${$(id)?.open || l.some(t => t.id === offen) ? ' open' : ''}><summary>${titel} (${l.length})</summary>${liste(l)}</details>` : '';
  // Ein gerade getipptes Datum übersteht das Neuzeichnen.
  const alt = $('listen').querySelector('.act input');
  const getippt = alt && { wert: alt.value, fokus: alt === document.activeElement, id: alt.closest('li').dataset.id };
  $('listen').innerHTML = (block('Überfällig', g.ueber) + block('Heute', g.heute) + block('Morgen', g.morgen) + block('Nächste Tage', g.naechste)
    || '<p class="note">Für die nächsten Tage ist nichts offen.</p>') + klappe('spaeter', 'Später', g.spaeter) + klappe('ohne', 'Ohne Datum', g.ohne);
  const neu = $('listen').querySelector('.act input');
  if (neu && getippt && getippt.id === offen) { neu.value = getippt.wert; hinweis(neu); if (getippt.fokus) neu.focus({ preventScroll: true }); }
  const faellig = [...g.ueber, ...g.heute];
  $('heuteListe').innerHTML = faellig.length ? faellig.map(t => `<li class="${spaet(t)}"><div class="task fest">${spalten(t)}</div></li>`).join('') : '<li class="note">Heute ist nichts mehr offen.</li>';
}
function hinweis(inp) {
  const r = parse(inp.value);
  inp.nextElementSibling.textContent = !inp.value.trim() ? '' : r.datum ? '→ ' + wannText(r) + (r.titel ? ` (nicht erkannt: „${r.titel}“)` : '') : 'Kein Datum erkannt';
}
function verschieben(id, datum, zeit) {
  const t = abgleich.aufgaben().find(x => x.id === id);
  if (!t) return;
  const faellig = neueFaelligkeit(t.faellig, datum, zeit);
  offen = '';
  aendern({ art: 'verschieben', id, faellig }, `„${t.inhalt}“ → ${wannText({ datum, zeit: faellig.slice(11) })}`);
}
$('listen').addEventListener('click', e => {
  const id = e.target.closest('li')?.dataset.id;
  if (!id) return;
  if (e.target.closest('.task')) {
    offen = offen === id ? '' : id;
    zeichneAufgaben();
    $('listen').querySelector(`li[data-id="${CSS.escape(id)}"] .task`)?.focus({ preventScroll: true });
    return;
  }
  const a = e.target.closest('button')?.dataset.a;
  if (a === 'morgen') verschieben(id, tagPlus(1));
  if (a === 'woche') verschieben(id, tagPlus(7));
  if (a === 'erledigt') {
    const t = abgleich.aufgaben().find(x => x.id === id);
    offen = '';
    if (t) aendern({ art: 'erledigt', id }, `„${t.inhalt}“ erledigt`);
  }
});
$('listen').addEventListener('input', e => hinweis(e.target));
$('listen').addEventListener('keydown', e => {
  if (e.key !== 'Enter' || !e.target.matches('input')) return;
  e.preventDefault();
  const r = parse(e.target.value);
  if (r.datum) verschieben(e.target.closest('li').dataset.id, r.datum, r.zeit);
});

// Neue Aufgabe
const addIn = $('addIn');
function vorschau() {
  const r = parse(addIn.value);
  $('addBtn').disabled = !r.titel;
  $('prev').innerHTML = r.titel ? `→ <b>${esc(r.titel)}</b> · <span class="d">${esc(wannText(r))}</span>` : addIn.value.trim() ? 'Was soll ich eintragen?' : 'Tag und Uhrzeit einfach mit hineinschreiben.';
}
addIn.addEventListener('input', vorschau);
vorschau();
$('addForm').addEventListener('submit', e => {
  e.preventDefault();
  const r = parse(addIn.value);
  if (!r.titel) return;
  if (!dienst.verbindung()) { verbindenOeffnen(); return; }
  aendern({ art: 'neu', inhalt: r.titel, notiz: r.bis ? 'Frist: bis ' + kurzDatum(r.datum) : '', dueString: dueString(r), faellig: r.datum ? neueFaelligkeit('', r.datum, r.zeit) : '', serie: !!r.serie }, `Angelegt: ${r.titel} · ${wannText(r)}`);
  addIn.value = ''; vorschau();
});

// ---------- Kacheln, Status ----------
const kacheln = gruppen => (gruppen || []).map(g => `<h2>${esc(g.gruppe)}</h2><div class="tiles">${g.kacheln.filter(k => k.url.startsWith('https://')).map(k => `<a class="tile" href="${esc(k.url)}" target="_blank" rel="noopener"><b>${esc(k.name)}</b><span>${esc(k.info)}</span></a>`).join('')}</div>`).join('');
function zeichneStatus() {
  const s = abgleich.stand, verbunden = !!dienst.verbindung(), fehler = FEHLER[abgleich.fehler()];
  const text = !verbunden ? '<p class="empty">Noch nicht verbunden. <button class="btn" type="button" data-verbinden>Verbinden</button></p>'
    : fehler ? `<p class="note">${esc(fehler)}${s.zeit ? ` Stand von ${uhrzeit(s.zeit)} Uhr.` : ''}</p>` : '';
  for (const el of document.querySelectorAll('[data-status]')) el.innerHTML = text;
  $('abgleichInfo').textContent = !verbunden ? 'Noch nicht mit dem Google-Skript verbunden.' : s.zeit ? `Zuletzt abgeglichen um ${uhrzeit(s.zeit)} Uhr, Dauer ${(s.dauer / 1000).toLocaleString('de-DE', { maximumFractionDigits: 1 })} s.` : 'Noch nicht abgeglichen.';
  $('handy').hidden = !verbunden;
  $('gruppen').innerHTML = kacheln(s.kacheln?.uebersicht);
  $('werkGruppen').innerHTML = kacheln(s.kacheln?.werkstatt);
  $('heuteSeite').hidden = !s.heuteSeite?.startsWith('https://');
  if (!$('heuteSeite').hidden) { $('heuteLink').href = s.heuteSeite; $('heuteLink').target = '_blank'; $('heuteLink').rel = 'noopener'; }
}
function zeichne() { zeichneAufgaben(); zeichneStatus(); }

// ---------- Verbindung ----------
function verbindenOeffnen(v = dienst.verbindung()) {
  $('adresse').value = v?.adresse || ''; $('schluessel').value = v?.schluessel || ''; $('verbindenMeldung').textContent = '';
  if (!$('verbinden').open) $('verbinden').showModal();
}
document.addEventListener('click', e => {
  if (e.target.closest('[data-verbinden]')) verbindenOeffnen();
  if (e.target.closest('[data-zu]')) e.target.closest('dialog').close();
});
$('neuVerbinden').onclick = () => verbindenOeffnen();
$('verbindenForm').addEventListener('submit', async e => {
  e.preventDefault();
  const v = { adresse: $('adresse').value.trim(), schluessel: $('schluessel').value.trim() };
  const sag = t => { $('verbindenMeldung').textContent = t; };
  if (!dienst.gueltigeAdresse(v.adresse)) return sag('Die Adresse muss mit https://script.google.com/macros/s/ beginnen und mit /exec enden.');
  $('verbindenOk').disabled = true; sag('Wird geprüft …');
  try {
    const r = await dienst.sende([], v);
    if (r.fehler === 'schluessel') return sag('Der Schlüssel stimmt nicht.');
    dienst.verbindungSpeichern(v);
    $('verbinden').close(); toast('Verbunden'); holen();
  } catch { sag('Keine Antwort. Stimmt die Adresse, und steht der Zugriff im Skript auf „Jeder“?'); }
  finally { $('verbindenOk').disabled = false; }
});
$('handy').onclick = async () => {
  const { default: qrcode } = await import('./logik/qrcode.fremd.mjs');
  const qr = qrcode(0, 'M');
  qr.addData(location.origin + location.pathname + dienst.alsAnhang(dienst.verbindung())); qr.make();
  $('qr').innerHTML = qr.createSvgTag({ scalable: true, margin: 0 });
  $('geraet').showModal();
};
function anhangPruefen() {
  const v = dienst.ausAnhang(location.hash);
  if (!v) return;
  history.replaceState(null, '', location.pathname); // Schlüssel nicht in der Adresszeile stehen lassen
  verbindenOeffnen(v);
}
addEventListener('hashchange', anhangPruefen);

// ---------- Installieren, Aktualisieren ----------
let installFrage;
addEventListener('beforeinstallprompt', e => { e.preventDefault(); installFrage = e; $('installieren').hidden = false; });
$('installieren').onclick = () => { installFrage?.prompt(); $('installieren').hidden = true; };
if ('serviceWorker' in navigator) {
  const schonDa = !!navigator.serviceWorker.controller;
  navigator.serviceWorker.register('sw.js');
  // Neue Fassung ist geladen: neu starten, außer David tippt gerade.
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (schonDa && !addIn.value && !offen && !document.querySelector('dialog[open]')) location.reload(); });
}

// ---------- Start ----------
zeichne();
anhangPruefen();
holen();
setInterval(() => { if (!document.hidden) holen(); }, ABGLEICH_ALLE);
addEventListener('online', holen);
document.addEventListener('visibilitychange', () => {
  if (document.hidden) { if (abgleich.stand.befehle.length) { abgleich.fristenBeenden(); $('toast').hidden = true; holen(); } }
  else { uhr(); zeichne(); holen(); }
});
