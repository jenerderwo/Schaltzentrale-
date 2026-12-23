// Hält die App-Dateien auf dem Gerät, damit sie sofort und ohne Netz startet.
// Bei jeder Änderung an der App FASSUNG hochzählen. Daten laufen nicht hierüber.
const FASSUNG = 'zentrale-12';
const DATEIEN = ['./', 'stil.css', 'app.js', 'dienst.js', 'radio.js', 'spotify.js', 'logik/radio.js', 'logik/gewichte.js', 'logik/parse.js', 'logik/aufgaben.js', 'logik/abgleich.js', 'logik/befehle.js', 'logik/wege.js', 'logik/tag.js', 'logik/qrcode.fremd.mjs', 'manifest.webmanifest', 'bilder/fraunces-600.woff2', 'bilder/icon-192.png'];
// Experimente einzeln: Fehlt eine Datei, scheitert nicht die ganze App.
const neu = d => new Request(d, { cache: 'reload' });
const LABOR = ['labor/labor.js', 'labor/abgleich.js', 'labor/liste.js', 'labor/werkzeug.js', 'labor/basis.css', 'labor/aufgefallen/logik.js', 'labor/aufgefallen/modul.js', 'labor/aufgefallen/stil.css', 'labor/geschmack/logik.js', 'labor/geschmack/modul.js', 'labor/geschmack/stil.css', 'labor/werkstattbuch/logik.js', 'labor/werkstattbuch/modul.js', 'labor/werkstattbuch/stil.css', 'labor/urlaub/logik.js', 'labor/urlaub/modul.js', 'labor/urlaub/stil.css', 'labor/wegzeit/logik.js', 'labor/wegzeit/modul.js', 'labor/wegzeit/stil.css', 'labor/unterwegs/fahrplan.js', 'labor/unterwegs/logik.js', 'labor/unterwegs/modul.js', 'labor/unterwegs/stil.css', 'labor/unterwegs/wetter.js', 'labor/listen/geld.js', 'labor/listen/logik.js', 'labor/listen/modul.js', 'labor/listen/stil.css', 'labor/listen/tage.js', 'labor/listen/teilen.js', 'labor/listen/verkaufen.js', 'labor/listen/wuensche.js', 'labor/saiten/logik.js', 'labor/saiten/modul.js', 'labor/saiten/stil.css', 'labor/stimmen/logik.js', 'labor/stimmen/modul.js', 'labor/stimmen/stil.css', 'labor/takt/logik.js', 'labor/takt/modul.js', 'labor/takt/stil.css'];
self.addEventListener('install', e => {
  e.waitUntil(caches.open(FASSUNG).then(c => c.addAll(DATEIEN.map(neu)).then(() => Promise.allSettled(LABOR.map(d => c.add(neu(d)))))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(k => Promise.all(k.filter(n => n.startsWith('zentrale-') && n !== FASSUNG).map(n => caches.delete(n)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  // Seitenaufrufe (auch …/index.html oder mit Angaben) bekommen immer die eine Seite. Vorschauen im Labor bleiben, was sie sind.
  const seite = e.request.mode === 'navigate' && !new URL(e.request.url).pathname.includes('/labor/');
  e.respondWith(caches.match(seite ? './' : e.request, { ignoreSearch: true }).then(r => r || fetch(e.request)));
});
