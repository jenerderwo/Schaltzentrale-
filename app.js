// Darstellung und Bedienung. Logik liegt in logik/, Netz und Speicher in dienst.js.
import { parse, dueString } from './logik/parse.js';
import { gruppieren, kurzDatum, neueFaelligkeit, routineZu, tagPlus, wann, wannText } from './logik/aufgaben.js';
import { dauer, hm, tagesplan, zeitleiste } from './logik/tag.js';
import { alsStandard, eingetragen, heimLohnt, schreibeWeg, standardFuer, wegId, ZUHAUSE } from './logik/wege.js';
import { erstelleAbgleich } from './logik/abgleich.js';
import * as dienst from './dienst.js';


const FRIST = 5000;          // so lange geht „Rückgängig“ (ms)
const ABGLEICH_ALLE = 120000;
const WEGE_MORGEN_AB = 18;   // ab dieser Stunde gilt „Wege klären“ für morgen
const HINWEIS_RUHT = 3;      // so viele Tage bleibt ein weggeklickter Hinweis weg

const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// ---------- Uhr ----------
function uhr() {
  const d = new Date(), text = hm(d.getHours() * 60 + d.getMinutes());
  if (text === $('clock').textContent) return;
  $('clock').textContent = text;
  $('datum').textContent = d.toLocaleDateString('de-DE', { weekday: 'long', day: 'numeric', month: 'long' });
}
uhr();

// ---------- Reiter ----------
const ICON = {
  radio: '<path d="M9 18V6l10-2v12"/><circle cx="6.5" cy="18" r="2.5"/><circle cx="16.5" cy="16" r="2.5"/>',
  heute: '<path d="M4 6h16v14H4z"/><path d="M4 10h16M8 3v4M16 3v4"/>',
  uebersicht: '<rect x="4" y="4" width="7" height="7" rx="1.5"/><rect x="13" y="4" width="7" height="7" rx="1.5"/><rect x="4" y="13" width="7" height="7" rx="1.5"/><rect x="13" y="13" width="7" height="7" rx="1.5"/>',
  aufgaben: '<path d="M5 6l2 2 3-3M5 13l2 2 3-3M13 7h6M13 14h6M5 20h14"/>',
  werkstatt: '<path d="M14 4l6 6-3 3-6-6zM11 7l-7 7 6 6 7-7"/>',
  urlaub: '<path d="M3 20h18M12 20V9M12 9c-3-3-7-2-8 0 3-1 5 0 8 0zm0 0c3-3 7-2 8 0-3-1-5 0-8 0z"/>'
};
const track = $('track');
// Reihenfolge der Reiter = Reihenfolge in index.html, in der Leiste und beim Wischen gleich.
$('radio').hidden = !dienst.radioAn();
const panes = [...document.querySelectorAll('.pane:not([hidden])')];
$('tabs').innerHTML = panes.map(p => `<button type="button" data-id="${p.id}" aria-current="false"><svg viewBox="0 0 24 24" aria-hidden="true">${ICON[p.id]}</svg>${esc(p.dataset.name)}</button>`).join('');
let aktiv = -1, labor = null; // labor: kommt weiter unten dazu
function markiere(i) {
  if (i === aktiv) return;
  aktiv = i;
  for (const b of $('tabs').children) b.setAttribute('aria-current', b.dataset.id === panes[i].id);
  labor?.reiter(panes[i].id);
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
  if (e.composedPath()[0].closest?.('input, textarea, select, [data-pfeiltasten]') || e.target.closest('dialog, .voll')) return; // composedPath: sieht auch Felder in der abgeschirmten Fläche eines Experiments
  const n = aktiv + (e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0);
  if (n !== aktiv && panes[n]) zeige(panes[n].id, true);
});
zeige('heute', false);

// ---------- Meldungen ----------
let toastT;
function toast(text, undo) {
  clearTimeout(toastT);
  const el = $('toast');
  (document.querySelector('dialog[open]') || document.body).append(el); // hinter einem offenen Fenster wäre „Rückgängig“ nicht erreichbar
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
let voll = false;
function standSichern(s) {
  if (dienst.standSpeichern(s)) { voll = false; return; }
  if (!voll) setTimeout(() => toast('Der Speicher auf diesem Gerät ist voll. Änderungen gehen verloren, wenn du die App ohne Netz schließt.'), FRIST);
  voll = true;
}
const abgleich = erstelleAbgleich({ stand: dienst.standLesen(), speichere: standSichern, sende: dienst.sende, geaendert: () => zeichne(), melde: t => toast(t) });
const holen = () => { if (dienst.verbindung()) abgleich.abgleichen(); };

/** Ein Handgriff von David, auch wenn er aus mehreren Befehlen besteht: gemeinsam rückgängig zu machen. */
function aendern(befehle, text) {
  const liste = [befehle].flat().map(b => ({ uuid: crypto.randomUUID(), ...b }));
  for (const b of liste) abgleich.befehl(b, FRIST);
  toast(text, () => {
    for (const b of liste) abgleich.zurueck(b.uuid);
    if ($('wege').open) naechsterWeg();
  });
  setTimeout(holen, FRIST + 50);
}

// ---------- Der Tag ----------
const offeneZeilen = new Set();
const planFuer = (s, datum) => tagesplan(s.termine || [], datum, { tag: s.tage?.[datum], standards: s.standards, orte: s.orte });
const terminZu = key => (abgleich.sicht().termine || []).find(t => t.id + '|' + t.beginn === key);
const bezug = t => ({ id: t.id, beginn: t.beginn, kalender: t.kalender });
/** Ausfall, Routinen und Wege gehen erst, wenn das Google-Skript auf dem neuen Stand ist. */
const kannAendern = () => !!abgleich.stand.standards;
/** Aufgabe in Todoist, die zu diesem Routine-Termin gehört (Kalender-ID in der Beschreibung). */
const routineAufgabe = (s, key, datum) => routineZu(s.routinen, key.split('|')[0], datum);

function knoepfe(z) {
  if (!kannAendern()) return '';
  if (z.weg) return '<button type="button" data-tun="weg">Weg ändern</button>';
  if (!z.key) return '';
  return (z.art === 'routine' ? `<button type="button" class="ok" data-tun="routine">${z.erledigt ? 'Doch nicht erledigt' : 'Erledigt'}</button>` : '') + '<button type="button" data-tun="faelltaus">Fällt aus</button>';
}
function tagZeile(z, jetzt) {
  const klasse = { frei: 'free', abfahrt: 'bus', weg: 'way' }[z.art] || '';
  const zustand = { vorbei: 'past', jetzt: 'cur', kommt: 'fut' }[z.zustand];
  const linie = z.linie === undefined ? '' : `<div class="nowline" data-top="${z.linie}"><span>${hm(jetzt)}</span></div>`;
  const noch = z.zustand === 'jetzt' ? `<span class="left">noch ${dauer(z.bis - jetzt)}${z.art === 'frei' ? ' frei' : ''}</span>` : '';
  const ende = z.bis > z.von && (z.art !== 'abfahrt' || z.zustand === 'vorbei') ? `<span class="end">– ${hm(z.bis)}</span>` : '';
  const wecker = z.wecker !== undefined ? `<span class="alarm">⏰ ${hm(z.wecker)}</span>` : '';
  const k = z.weg || z.key, tun = knoepfe(z), auf = offeneZeilen.has(k);
  const mehr = z.details?.length || tun ? `<div class="det"${auf ? '' : ' hidden'}>${(z.details || []).map(d => `<div>${esc(d)}</div>`).join('')}${tun ? `<div class="act">${tun}</div>` : ''}</div>` : '';
  const sub = [z.sub, z.vorlaeufig ? 'Standardweg' : ''].filter(Boolean).join(' · ');
  return `<li class="row ${klasse} ${zustand}${z.erledigt ? ' done' : ''}"${mehr ? ` data-det="${esc(k)}" tabindex="0" aria-expanded="${auf}"` : ''}>${linie}<div class="t">${hm(z.von)}${ende}${wecker}</div><div><div class="what">${z.erledigt ? '✓ ' : ''}${esc(z.titel)}</div>${sub ? `<div class="sub">${esc(sub)}</div>` : ''}${noch}${mehr}</div></li>`;
}
function zeichneTag() {
  const s = abgleich.sicht(), { termine, termineFehler, zeit } = s;
  const d = new Date(), jetzt = d.getHours() * 60 + d.getMinutes();
  const hinweis = termineFehler ? '<li class="note">Der Kalender konnte nicht geladen werden.</li>' : '';
  if (!termine) {
    $('tl').innerHTML = hinweis || (zeit ? '<li class="note">Der Kalender erscheint, sobald das Google-Skript auf dem neuen Stand ist.</li>' : '');
    return;
  }
  const heute = planFuer(s, tagPlus(0)), morgen = planFuer(s, tagPlus(1));
  const erledigt = s.tage?.[tagPlus(0)]?.erledigt || [];
  for (const z of heute.zeilen) z.erledigt = z.art === 'routine' && erledigt.includes(z.key);
  zeichneHinweise(s, heute);
  const offen = (d.getHours() >= WEGE_MORGEN_AB ? morgen : heute).offen.length;
  $('wegeKnopf').hidden = !kannAendern() || !offen;
  $('wegeKnopf').textContent = `Wege für ${d.getHours() >= WEGE_MORGEN_AB ? 'morgen' : 'heute'} klären (${offen})`;
  $('tl').innerHTML = hinweis + (zeitleiste(heute.zeilen, jetzt).map(z => tagZeile(z, jetzt)).join('') || '<li class="note">Heute stehen keine festen Termine an.</li>');
  const linie = document.querySelector('.nowline');
  if (linie) linie.style.top = linie.dataset.top + '%';
  $('ganztags').hidden = !heute.ganztags.length;
  $('ganztags').textContent = heute.ganztags.join(' · ');
  $('morgenBlock').hidden = !(morgen.zeilen.length || morgen.ganztags.length);
  $('morgen').innerHTML = morgen.ganztags.map(t => `<p>${esc(t)}</p>`).join('') + morgen.zeilen.map(z => `<p><b>${hm(z.von)}</b> ${esc(z.titel)}${z.wecker !== undefined ? ` (⏰ ${hm(z.wecker)})` : ''}</p>`).join('');
}
function zeichneHinweise(s, heute) {
  const grenze = tagPlus(-HINWEIS_RUHT), key = h => (h.mailId || h.text).slice(0, 300);
  const vomMorgen = (s.hinweise || []).filter(h => !((s.hinweiseWeg || {})[key(h)] > grenze));
  $('hinweise').innerHTML = vomMorgen.map(h => `<li><span>${esc(h.text)}</span><button type="button" data-key="${esc(key(h))}" aria-label="Hinweis erledigt">✓</button></li>`).join('') + heute.hinweise.map(t => `<li><span>${esc(t)}</span></li>`).join('');
  $('hinweise').hidden = !$('hinweise').innerHTML;
}
$('hinweise').addEventListener('click', e => {
  const key = e.target.closest('button')?.dataset.key;
  if (key) aendern({ art: 'hinweisweg', key, um: tagPlus(0) }, 'Hinweis erledigt');
});

function zeileTun(was, k) {
  const heute = tagPlus(0), t = terminZu(k);
  offeneZeilen.delete(k);
  if (was === 'weg') wegeOeffnen(heute, k);
  if (was === 'faelltaus' && t) aendern({ art: 'faelltaus', termin: bezug(t) }, `„${t.titel}“ fällt aus`);
  if (was === 'routine' && t) {
    const s = abgleich.sicht(), angabe = s.tage?.[heute] || {}, bisher = angabe.erledigt || [], war = bisher.includes(k), aufgabe = routineAufgabe(s, k, heute);
    if (abgleich.stand.fassung >= 2) {
      // Das Skript mischt die Änderung ein und kann die Aufgabe in Todoist auch wieder öffnen.
      const id = war ? angabe.aufgaben?.[k] : aufgabe?.id;
      const befehle = [{ art: 'routine', datum: heute, key: k, erledigt: !war, aufgabe: id || '' }];
      if (id) befehle.push({ art: war ? 'oeffnen' : 'erledigt', id });
      return aendern(befehle, war ? `„${t.titel}“ wieder offen` : `„${t.titel}“ erledigt`);
    }
    const befehle = [{ art: 'tag', datum: heute, angabe: { ...angabe, erledigt: war ? bisher.filter(x => x !== k) : [...bisher, k] } }];
    if (aufgabe && !war) befehle.push({ art: 'erledigt', id: aufgabe.id });
    aendern(befehle, war ? `„${t.titel}“ in der App wieder offen, in Todoist bleibt es erledigt` : `„${t.titel}“ erledigt`);
  }
}
function zeileTippen(e) {
  const k = e.target.closest('[data-det]')?.dataset.det;
  if (!k) return;
  const was = e.target.closest('button')?.dataset.tun;
  if (was) return zeileTun(was, k);
  if (!offeneZeilen.delete(k)) offeneZeilen.add(k);
  zeichneTag();
  $('tl').querySelector(`[data-det="${CSS.escape(k)}"]`)?.focus({ preventScroll: true });
}
$('tl').addEventListener('click', zeileTippen);
$('tl').addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.matches('[data-det]')) zeileTippen(e); });

// ---------- Wege klären ----------
let wegeSeit = 0; // Ein Doppeltipp darf nicht schon den nächsten Weg treffen.
const zuSchnell = () => Date.now() - wegeSeit < 400;
let wegeTag = '', weg = null; // Tag im Dialog und der Weg, der gerade gezeigt wird
const tagesangabe = () => abgleich.sicht().tage?.[wegeTag] || {};
const tagMerken = (neu, text) => aendern({ art: 'tag', datum: wegeTag, angabe: abgleich.stand.fassung >= 2 ? neu : { ...tagesangabe(), ...neu } }, text);
function wegeOeffnen(datum, id) {
  wegeTag = datum;
  const w = id && planFuer(abgleich.sicht(), datum).wege.find(x => wegId(x) === id);
  if (w) zeigeWeg(w); else naechsterWeg();
  if (!$('wege').open) $('wege').showModal();
}
$('wegeKnopf').onclick = () => wegeOeffnen(tagPlus(new Date().getHours() >= WEGE_MORGEN_AB ? 1 : 0));
const wegeTitel = t => { $('wegeTitel').textContent = t; };
function naechsterWeg() {
  const plan = planFuer(abgleich.sicht(), wegeTag);
  if (!tagesangabe().start) return zeigeTagesangabe();
  if (plan.offen.length) return zeigeWeg(plan.offen[0]);
  wegeTitel('Alle Wege sind geklärt');
  $('wegeInhalt').innerHTML = `<ul class="list">${plan.wege.map(w => `<li><button type="button" class="wahl" data-weg="${esc(wegId(w))}"><b>${esc(w.von)} → ${esc(w.nach)}</b><span class="sub">${esc(schreibeWeg(eingetragen(w)))}</span></button></li>`).join('')}</ul>
   <div class="knoepfe"><button class="btn" type="button" data-zu>Fertig</button><button class="btn leise" type="button" data-w="tag">Start/Ende</button></div>`;
}
function zeigeTagesangabe() {
  const { start = ZUHAUSE, ende = ZUHAUSE, zuhause = [] } = tagesangabe();
  const feld = (id, titel, wert) => `<label for="${id}">${titel}</label><input id="${id}" value="${esc(wert)}"><div class="act">${(abgleich.stand.startorte || [ZUHAUSE]).map(o => `<button type="button" data-fuer="${id}" data-ort="${esc(o)}">${esc(o)}</button>`).join('')}</div>`;
  wegeTitel('Start und Ende des Tages');
  $('wegeInhalt').innerHTML = `<form data-form="tag" autocomplete="off">${feld('tagStart', 'Wo startest du?', start)}${feld('tagEnde', 'Wo bist du am Ende?', ende)}
   ${zuhause.length ? '<label class="haken"><input type="checkbox" id="heimBleibt" checked> Zwischendurch nach Hause beibehalten</label>' : ''}
   <div class="knoepfe"><button class="btn">Weiter</button><button class="btn leise" type="button" data-zu>Später</button></div></form>`;
}
function zeigeWeg(w) {
  weg = w;
  const { standards = [] } = abgleich.sicht(), fest = eingetragen(w), standard = standardFuer(w, standards);
  const r = fest && !fest.skip && !fest.kein ? fest : standard || {}, heim = heimLohnt(w, standards);
  const zeiten = [w.herkunft && `${w.herkunft.titel} endet um ${hm(w.herkunft.bis)}`, w.ziel && `${w.ziel.titel} beginnt um ${hm(w.ziel.von)}`].filter(Boolean).join(', ');
  wegeSeit = Date.now();
  wegeTitel(`${w.von} → ${w.nach}`);
  $('wegeInhalt').innerHTML = `<p class="note">${esc(zeiten)}.${!fest && standard ? ' Dein Standardweg ist schon eingetragen.' : ''}</p>
   ${heim ? `<button class="btn leise breit" type="button" data-w="heim">Zwischendurch nach Hause (${dauer(heim.zuhause)} dort)</button>` : ''}
   <form data-form="weg" autocomplete="off">
   <div class="paar"><div><label for="wegAb">Abfahrt (wenn fest)</label><input id="wegAb" type="time" value="${esc(r.abfahrt || '')}"></div><div><label for="wegMin">Dauer in Minuten</label><input id="wegMin" type="number" inputmode="numeric" min="1" max="600" value="${r.wegzeit || ''}"></div></div>
   <label for="wegNotiz">Notiz</label><input id="wegNotiz" value="${esc(r.notiz || '')}" placeholder="z. B. Linie, Umstieg">
   <label class="haken"><input type="checkbox" id="wegMerken"${standard ? '' : ' checked'}> Als Standardweg merken</label>
   <p class="meldung" id="wegMeldung" role="alert"></p>
   <div class="knoepfe"><button class="btn">Übernehmen</button><button class="btn leise" type="button" data-w="kein">Kein Weg nötig</button><button class="btn leise" type="button" data-w="skip">Überspringen</button></div>
   <div class="knoepfe"><button class="btn leise" type="button" data-w="tag">Start/Ende</button><button class="btn leise" type="button" data-zu>Pause</button></div></form>`;
}
function wegSpeichern(r, merken) {
  const befehle = [{ art: 'weg', termin: bezug(weg.speicher), zeile: weg.art, angabe: schreibeWeg(r) }];
  if (merken) befehle.push({ art: 'standard', weg: alsStandard(weg, r) });
  aendern(befehle, `${weg.von} → ${weg.nach}: ${schreibeWeg(r)}`);
  naechsterWeg();
}
$('wege').addEventListener('close', () => document.body.append($('toast')));
$('wege').addEventListener('submit', e => {
  e.preventDefault();
  if (zuSchnell()) return;
  if (e.target.dataset.form === 'tag') {
    const { zuhause = [] } = tagesangabe();
    tagMerken({ start: $('tagStart').value.trim() || ZUHAUSE, ende: $('tagEnde').value.trim() || ZUHAUSE, zuhause: $('heimBleibt')?.checked ? zuhause : [] }, 'Start und Ende gemerkt');
    return naechsterWeg();
  }
  const r = { abfahrt: $('wegAb').value, wegzeit: Math.round(+$('wegMin').value) || 0, notiz: $('wegNotiz').value.trim() };
  if (!r.abfahrt && !r.wegzeit) { $('wegMeldung').textContent = 'Bitte die Abfahrt oder die Dauer eintragen.'; return; }
  wegSpeichern(r, $('wegMerken').checked);
});
$('wege').addEventListener('click', e => {
  const b = e.target.closest('button');
  if (!b || (b.dataset.w && zuSchnell())) return;
  if (b.dataset.ort) $(b.dataset.fuer).value = b.dataset.ort;
  if (b.dataset.weg) zeigeWeg(planFuer(abgleich.sicht(), wegeTag).wege.find(w => wegId(w) === b.dataset.weg));
  if (b.dataset.w === 'tag') zeigeTagesangabe();
  if (b.dataset.w === 'kein') wegSpeichern({ kein: true });
  if (b.dataset.w === 'skip') wegSpeichern({ skip: true });
  if (b.dataset.w === 'heim') { tagMerken({ zuhause: [...tagesangabe().zuhause || [], weg.ziel.key] }, 'Zwischendurch nach Hause'); naechsterWeg(); }
});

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
  const { aufgaben } = abgleich.sicht();
  if (!aufgaben) {
    const text = !dienst.verbindung() || abgleich.fehler() ? '' : 'Aufgaben werden geladen …';
    $('listen').innerHTML = `<p class="note">${text}</p>`;
    return;
  }
  const g = gruppieren(aufgaben);
  const liste = l => `<ul class="list">${l.map(zeile).join('')}</ul>`;
  const block = (titel, l) => l.length ? `<h3>${titel}</h3>${liste(l)}` : '';
  const klappe = (id, titel, l) => l.length ? `<details id="${id}"${$(id)?.open || l.some(t => t.id === offen) ? ' open' : ''}><summary>${titel} (${l.length})</summary>${liste(l)}</details>` : '';
  // Ein gerade getipptes Datum übersteht das Neuzeichnen.
  const alt = $('listen').querySelector('.act input');
  const getippt = alt && { wert: alt.value, fokus: alt === document.activeElement, id: alt.closest('li').dataset.id };
  // Kalendereinträge mit „[flexibel]“ gehören zu heute, erledigt werden sie im Kalender.
  const flexibel = tagesplan(abgleich.stand.termine || [], tagPlus(0)).flexibel.map(t => `<li><div class="task fest"><span class="box"></span><span class="what">${esc(t)}</span><span class="when">flexibel</span></div></li>`).join('');
  const heute = g.heute.length || flexibel ? `<h3>Heute</h3><ul class="list">${g.heute.map(zeile).join('')}${flexibel}</ul>` : '';
  $('listen').innerHTML = (block('Überfällig', g.ueber) + heute + block('Morgen', g.morgen) + block('Nächste Tage', g.naechste)
    || '<p class="note">Für die nächsten Tage ist nichts offen.</p>') + klappe('spaeter', 'Später', g.spaeter) + klappe('ohne', 'Ohne Datum', g.ohne);
  const neu = $('listen').querySelector('.act input');
  if (neu && getippt?.id === offen) {
    neu.value = getippt.wert; hinweis(neu);
    if (getippt.fokus) neu.focus({ preventScroll: true });
  }
}
function hinweis(inp) {
  const r = parse(inp.value);
  inp.nextElementSibling.textContent = !inp.value.trim() ? '' : r.datum && !r.titel ? '→ ' + wannText(r) : r.titel ? `Nicht erkannt: „${r.titel}“` : 'Kein Datum erkannt';
}
function verschieben(id, datum, zeit) {
  const t = abgleich.sicht().aufgaben.find(x => x.id === id);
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
    const t = abgleich.sicht().aufgaben.find(x => x.id === id);
    offen = '';
    if (t) aendern({ art: 'erledigt', id }, `„${t.inhalt}“ erledigt`);
  }
});
$('listen').addEventListener('input', e => hinweis(e.target));
$('listen').addEventListener('keydown', e => {
  if (e.key !== 'Enter' || !e.target.matches('input')) return;
  e.preventDefault();
  const r = parse(e.target.value);
  if (r.datum && !r.titel) verschieben(e.target.closest('li').dataset.id, r.datum, r.zeit);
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
const kacheln = gruppen => (gruppen || []).map(g => `<section><h2>${esc(g.gruppe)}</h2><div class="tiles">${g.kacheln.filter(k => k.url.startsWith('https://')).map(k => `<a class="tile" href="${esc(k.url)}" target="_blank" rel="noopener"><b>${esc(k.name)}</b><span>${esc(k.info)}</span></a>`).join('')}</div></section>`).join('');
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
  if (!$('heuteSeite').hidden) $('heuteLink').href = s.heuteSeite;
}
/** Unerwartete Daten dürfen einen Teil leer lassen, aber nie die App anhalten: Der nächste Abgleich heilt sie wieder. */
function zeichne() {
  for (const tun of [zeichneTag, zeichneAufgaben, zeichneStatus, () => labor?.geaendert()]) try { tun(); } catch (e) { console.error(e); }
}

// ---------- Verbindung ----------
function verbindenOeffnen(v = dienst.verbindung()) {
  const bisher = dienst.verbindung();
  $('verbindenWarnung').hidden = !bisher || !v || v.adresse === bisher.adresse;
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

// ---------- Radio (nur, wenn David es eingeschaltet hat) ----------
$('radioSchalter').checked = dienst.radioAn();
$('radioSchalter').onchange = e => { dienst.radioSchalten(e.target.checked); location.reload(); };
if (dienst.radioAn()) {
  // Zurück von der Spotify-Anmeldung: gleich das Radio zeigen.
  if (new URLSearchParams(location.search).has('state')) zeige('radio', false);
  import('./radio.js').then(r => r.starteRadio({ toast, imBlick: () => panes[aktiv]?.id === 'radio' })).catch(e => { console.error(e); $('radioMeldung').textContent = 'Das Radio konnte nicht geladen werden.'; });
}

// ---------- Labor (Experimente, alle anfangs aus) ----------
import('./labor/labor.js').then(async l => {
  labor = await l.starteLabor({
    daten() {
      const s = abgleich.sicht(), radio = dienst.radioStand();
      return {
        heute: tagPlus(0), zeit: s.zeit, termine: s.termine || [], aufgaben: s.aufgaben || [], routinen: s.routinen || [], tage: s.tage || {}, standards: s.standards || [], orte: s.orte || [],
        hinweise: s.hinweise || [], kacheln: s.kacheln || {}, radio: { songs: radio.songs || [], vorrat: radio.vorrat || [], notizen: radio.notizen || [], gewichte: radio.gewichte || [] }
      };
    },
    aendern(befehle, text) { if (dienst.verbindung()) aendern(befehle, text); else toast('Die App ist noch nicht verbunden.'); },
    eingeben(text) { zeige('aufgaben'); addIn.value = text; addIn.dispatchEvent(new Event('input', { bubbles: true })); addIn.focus({ preventScroll: true }); },
    zeigeReiter: id => zeige(id, false), reiter: () => panes[aktiv]?.id,
    melde: toast, skript: dienst.laborFrage, skriptNeu: () => abgleich.stand.fassung >= 2
  });
}).catch(e => console.error(e));

// ---------- Installieren, Aktualisieren ----------
let installFrage;
addEventListener('beforeinstallprompt', e => { e.preventDefault(); installFrage = e; $('installieren').hidden = false; });
$('installieren').onclick = () => { installFrage?.prompt(); $('installieren').hidden = true; };
if ('serviceWorker' in navigator) {
  const schonDa = !!navigator.serviceWorker.controller;
  navigator.serviceWorker.register('sw.js');
  // Neue Fassung ist geladen: neu starten, außer David tippt gerade.
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (schonDa && !addIn.value && !$('gedankeIn').value && !labor?.offen() && !offen && !document.querySelector('dialog[open]')) location.reload(); });
}

// ---------- Start ----------
zeichne();
setInterval(() => { const vorher = $('clock').textContent; uhr(); if ($('clock').textContent !== vorher) zeichne(); }, 10000);
function zuJetzt() {
  const linie = document.querySelector('.nowline'), h = $('heute');
  if (linie && linie.getBoundingClientRect().top > h.clientHeight * .75) h.scrollTop += linie.getBoundingClientRect().top - h.clientHeight * .4;
}
zuJetzt();
anhangPruefen();
holen();
setInterval(() => { if (!document.hidden) holen(); }, ABGLEICH_ALLE);
addEventListener('online', holen);
document.addEventListener('visibilitychange', () => {
  if (document.hidden) { if (abgleich.stand.befehle.length) { abgleich.fristenBeenden(); $('toast').hidden = true; holen(); } }
  else { uhr(); zeichne(); zuJetzt(); holen(); }
});
