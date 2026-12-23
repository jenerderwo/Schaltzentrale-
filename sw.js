// Hält die App-Dateien auf dem Gerät, damit sie sofort und ohne Netz startet.
// Bei jeder Änderung an der App FASSUNG hochzählen. Daten laufen nicht hierüber.
const FASSUNG = 'zentrale-9';
const DATEIEN = ['./', 'stil.css', 'app.js', 'dienst.js', 'radio.js', 'spotify.js', 'logik/radio.js', 'logik/gewichte.js', 'logik/parse.js', 'logik/aufgaben.js', 'logik/abgleich.js', 'logik/befehle.js', 'logik/wege.js', 'logik/tag.js', 'logik/qrcode.fremd.mjs', 'manifest.webmanifest', 'bilder/fraunces-600.woff2', 'bilder/icon-192.png'];
// Experimente einzeln: Fehlt eine Datei, scheitert nicht die ganze App.
const neu = d => new Request(d, { cache: 'reload' });
const LABOR = ['labor/labor.js', 'labor/abgleich.js', 'labor/liste.js', 'labor/werkzeug.js', 'labor/basis.css'];
self.addEventListener('install', e => {
  e.waitUntil(caches.open(FASSUNG).then(c => c.addAll(DATEIEN.map(neu)).then(() => Promise.allSettled(LABOR.map(d => c.add(neu(d)))))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(k => Promise.all(k.filter(n => n !== FASSUNG).map(n => caches.delete(n)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(caches.match(e.request, { ignoreSearch: true }).then(r => r || fetch(e.request)));
});
