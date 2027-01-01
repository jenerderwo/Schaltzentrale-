// Das Einzige, womit ein Experiment mit der App spricht. Beschreibung: labor/SCHNITTSTELLE.md
import { lies, schreib } from '../dienst.js';

export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const GESAMT = 1500000; // alle Experimente zusammen; der Browser gibt der ganzen App nur etwa 5 MB
const GRENZE = 200000; // Zeichen je Eintrag, damit ein Experiment den Speicher der App nicht füllt
const einfrieren = o => { if (o && typeof o === 'object' && !Object.isFrozen(o)) { Object.freeze(o); Object.values(o).forEach(einfrieren); } return o; };

const VORNE = 'labor:', ZEITEN = 'labor-zeiten';
/** Wann zuletzt geändert, je Eintrag: Grundlage für den Abgleich zwischen Geräten (labor/abgleich.js) */
export const zeiten = () => lies(ZEITEN) || {};
export const zeitenSchreiben = z => schreib(ZEITEN, z);
let nachAenderung = () => {};
export const beiSpeichern = tun => { nachAenderung = tun; };

/**
 * Speicher eines Experiments unter seinem eigenen Namen. Einträge werden zwischen Davids Geräten abgeglichen,
 * außer der Name beginnt mit „_“ (Zwischenspeicher, nur dieses Gerät).
 */
export function speicherFuer(id) {
  const k = name => `${VORNE}${id}:${name}`;
  const gemerkt = name => { if (name.startsWith('_')) return; zeitenSchreiben({ ...zeiten(), [`${id}:${name}`]: Date.now() }); nachAenderung(); };
  return {
    lies: (name, ersatz = null) => lies(k(name)) ?? ersatz,
    schreib(name, wert) {
      const text = JSON.stringify(wert);
      if (text.length > GRENZE) throw new Error('Zu viele Daten für diesen Speicher.');
      if (text === localStorage.getItem(k(name))) return;
      const belegt = Object.keys(localStorage).reduce((n, x) => n + (x.startsWith(VORNE) && x !== k(name) ? localStorage.getItem(x).length : 0), 0);
      if (belegt + text.length > GESAMT) throw new Error('Der Speicher für Experimente ist voll.');
      schreib(k(name), wert); gemerkt(name);
    },
    loesche(name) { if (localStorage.getItem(k(name)) !== null) { localStorage.removeItem(k(name)); gemerkt(name); } },
    namen: () => Object.keys(localStorage).filter(x => x.startsWith(k(''))).map(x => x.slice(k('').length))
  };
}

/**
 * app: { daten(), aendern(befehle, text), melde(text, zurueck), skript(name, anfrage), schliessen() } kommt aus app.js,
 * in der Vorschau aus labor/vorschau.js mit Beispieldaten.
 */
export function werkzeugFuer(id, app, start = {}, sichtbar = () => true) {
  const ende = new AbortController(), zuhoerer = new Set();
  // Gerade erst angelegt: Todoist kennt sie noch nicht und würde die Änderung ablehnen.
  const gespeichert = a => { const gut = !!a?.id && !a.wartet && !String(a.id).startsWith('neu:'); if (!gut) w.melde('Die Aufgabe wird noch gespeichert. Versuch es gleich noch einmal.'); return gut; };
  let hosts = [], skriptTeil = id;
  const w = {
    id, esc, start, ende: ende.signal, speicher: speicherFuer(id),
    /** Schreibgeschützte Kopie des Stands */
    daten: () => einfrieren(structuredClone(app.daten() || {})),
    beiAenderung: tun => { zuhoerer.add(tun); },
    melde: (text, zurueck) => app.melde(String(text).slice(0, 200), zurueck),
    schliessen: () => app.schliessen(),
    /** Hat David die Seite gerade vor sich? Ein Experiment in einem Reiter läuft weiter, wenn er wegwischt. */
    sichtbar: () => !document.hidden && sichtbar(),
    istAn: andere => app.istAn(andere),
    oeffnen: andere => app.oeffnen(id, andere),
    aufgabe: {
      /** Eine Aufgabe oder eine Liste davon, gemeinsam zurückzunehmen */
      neu(angaben) {
        const liste = [angaben].flat().filter(a => a?.inhalt?.trim()).slice(0, 20);
        if (liste.length) app.aendern(liste.map(({ inhalt, dueString = '', faellig = '', notiz = '', serie = false, liste: ziel }) => ({ art: 'neu', inhalt: inhalt.trim(), notiz, dueString, faellig, serie: !!serie, ...(ziel ? { liste: ziel } : {}) })), liste.length > 1 ? `${liste.length} Aufgaben angelegt` : `Angelegt: ${liste[0].inhalt.trim()}`);
      },
      erledigt: (aufgabe, text) => { if (gespeichert(aufgabe)) app.aendern({ art: 'erledigt', id: aufgabe.id }, text || `„${aufgabe.inhalt}“ erledigt`); },
      verschieben: (aufgabe, faellig, text) => { if (gespeichert(aufgabe)) app.aendern({ art: 'verschieben', id: aufgabe.id, faellig }, text || `„${aufgabe.inhalt}“ verschoben`); }
    },
    /** Öffentliche Quelle abfragen (JSON). Die Adresse muss in modul.js unter hosts stehen. */
    async hole(url, { frist = 15000 } = {}) {
      if (!hosts.includes(new URL(url).origin)) throw new Error('Diese Adresse ist nicht angemeldet: ' + new URL(url).origin);
      const r = await fetch(url, { credentials: 'omit', referrerPolicy: 'no-referrer', signal: AbortSignal.any([ende.signal, AbortSignal.timeout(frist)]) });
      if (!r.ok) throw new Error('Antwort ' + r.status);
      return r.json();
    },
    skript: anfrage => app.skript(skriptTeil, anfrage)
  };
  return {
    werkzeug: w,
    erlaube(modul) { hosts = modul.hosts || []; skriptTeil = modul.skriptTeil || id; },
    geaendert() { for (const tun of zuhoerer) try { tun(); } catch (e) { console.error(`Labor ${id}:`, e); } },
    beenden() { zuhoerer.clear(); ende.abort(); }
  };
}

/** Baut die abgeschirmte Fläche für ein Experiment. Stile und IDs wirken nur darin. */
export async function flaeche(huelle, ordner, stil) {
  const wurzel = huelle.shadowRoot || huelle.attachShadow({ mode: 'open' });
  wurzel.replaceChildren();
  const links = ['labor/basis.css', ...stil ? [`${ordner}/${stil}`] : []].map(href => Object.assign(document.createElement('link'), { rel: 'stylesheet', href: new URL('../' + href, import.meta.url).href }));
  const geladen = links.map(l => new Promise(r => { l.onload = l.onerror = r; }));
  const inhalt = Object.assign(document.createElement('div'), { className: 'inhalt' });
  wurzel.append(...links, inhalt);
  await Promise.race([Promise.all(geladen), new Promise(r => setTimeout(r, 2000))]);
  return inhalt;
}
