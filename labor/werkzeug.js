// Das Einzige, womit ein Experiment mit der App spricht. Beschreibung: labor/SCHNITTSTELLE.md
import { lies, schreib } from '../dienst.js';

export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const GRENZE = 200000; // Zeichen je Eintrag, damit ein Experiment den Speicher der App nicht füllt
const einfrieren = o => { if (o && typeof o === 'object' && !Object.isFrozen(o)) { Object.freeze(o); Object.values(o).forEach(einfrieren); } return o; };

/** Speicher eines Experiments, nur auf diesem Gerät und nur unter seinem eigenen Namen. */
export function speicherFuer(id) {
  const k = name => `labor:${id}:${name}`;
  return {
    lies: (name, ersatz = null) => lies(k(name)) ?? ersatz,
    schreib(name, wert) {
      if (JSON.stringify(wert).length > GRENZE) throw new Error('Zu viele Daten für diesen Speicher.');
      schreib(k(name), wert);
    },
    loesche: name => localStorage.removeItem(k(name)),
    namen: () => Object.keys(localStorage).filter(x => x.startsWith(k(''))).map(x => x.slice(k('').length))
  };
}

/**
 * app: { daten(), aendern(befehle, text), melde(text, zurueck), skript(name, anfrage), schliessen() } kommt aus app.js,
 * in der Vorschau aus labor/vorschau.js mit Beispieldaten.
 */
export function werkzeugFuer(id, app, start = {}) {
  const ende = new AbortController(), zuhoerer = new Set();
  const w = {
    id, esc, start, ende: ende.signal, speicher: speicherFuer(id),
    /** Schreibgeschützte Kopie des Stands */
    daten: () => einfrieren(structuredClone(app.daten() || {})),
    beiAenderung: tun => { zuhoerer.add(tun); },
    melde: (text, zurueck) => app.melde(String(text).slice(0, 200), zurueck),
    schliessen: () => app.schliessen(),
    aufgabe: {
      neu: ({ inhalt, dueString = '', faellig = '', notiz = '' }) => { if (inhalt?.trim()) app.aendern({ art: 'neu', inhalt: inhalt.trim(), notiz, dueString, faellig, serie: false }, `Angelegt: ${inhalt.trim()}`); },
      erledigt: (aufgabe, text) => app.aendern({ art: 'erledigt', id: aufgabe.id }, text || `„${aufgabe.inhalt}“ erledigt`),
      verschieben: (aufgabe, faellig, text) => app.aendern({ art: 'verschieben', id: aufgabe.id, faellig }, text || `„${aufgabe.inhalt}“ verschoben`)
    },
    /** Öffentliche Quelle abfragen (JSON). Die Adresse muss in modul.js unter hosts stehen. */
    async hole(url, { frist = 15000 } = {}) {
      const r = await fetch(url, { credentials: 'omit', referrerPolicy: 'no-referrer', signal: AbortSignal.any([ende.signal, AbortSignal.timeout(frist)]) });
      if (!r.ok) throw new Error('Antwort ' + r.status);
      return r.json();
    },
    skript: anfrage => app.skript(id, anfrage)
  };
  return {
    werkzeug: w,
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
