// Prüft ein Experiment: node labor/pruefen.mjs <id>   (im Hauptordner des Repositorys; braucht Playwright und Chromium)
import { createRequire } from 'node:module';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';

const id = process.argv[2], ordner = `labor/${id}`, maengel = [];
const soll = (gut, text) => { if (!gut) maengel.push(text); };
soll(/^(_vorlage|[a-z0-9-]{2,24})$/.test(id || ''), 'Name nur aus a–z, 0–9 und -');
const dateien = fs.readdirSync(ordner, { recursive: true }).map(String).filter(d => fs.statSync(path.join(ordner, d)).isFile());
for (const d of ['modul.js', 'logik.js', 'logik.test.js', 'vorschau.html']) soll(dateien.includes(d), `${d} fehlt`);
const modulText = fs.readFileSync(`${ordner}/modul.js`, 'utf8');
const hosts = [...(/hosts:\s*\[([^\]]*)\]/.exec(modulText)?.[1] || '').matchAll(/['"]([^'"]+)['"]/g)].map(m => m[1]);
for (const h of hosts) soll(/^https:\/\/[\w.-]+$/.test(h), `hosts: „${h}“ muss wie https://name.de aussehen`);
const VERBOTEN = {
  '.js': [[/\blocalStorage\b|\bsessionStorage\b|document\.cookie/, 'Speicher nur über w.speicher'], [/\bfetch\(|XMLHttpRequest|WebSocket|sendBeacon/, 'Netz nur über w.hole oder w.skript'],
    [/document\.(getElementById|querySelector|body)/, 'nur in der eigenen Fläche suchen (flaeche.querySelector)'], [/import\s*\((?!'\.\/[\w-]+\.fremd\.js'\))/, 'kein dynamisches import(), außer für eine mitgelieferte .fremd.js'], [/['"][./]*(dienst|spotify|app|radio|sw)\.js['"]/, 'die Kerndateien der App sind tabu, alles läuft über w'], [/\beval\(|new Function/, 'eval ist gesperrt'], [/\b(alert|confirm|prompt)\(/, 'keine Browser-Fenster, dafür w.melde'], [/ style=|\son\w+="/, 'style="…" und onclick="…" im HTML sind durch die Sicherheitsregel der App gesperrt: Klassen, element.style oder addEventListener nehmen']],
  '.css': [[/@import|url\(\s*['"]?https?:/, 'keine fremden Stile oder Schriften']]
};
const ohneKommentar = d => fs.readFileSync(path.join(ordner, d), 'utf8').replace(/\/\*[\s\S]*?\*\/|(^|\s)\/\/.*$/gm, '');
for (const d of dateien.filter(d => !/\.(test|fremd)\.js$/.test(d))) for (const [re, text] of VERBOTEN[path.extname(d)] || []) soll(!re.test(ohneKommentar(d)), `${d}: ${text}`);
if (dateien.includes('logik.js')) soll(!/\bdocument\b|\bwindow\b|new Date\(\)|Date\.now/.test(ohneKommentar('logik.js')), 'logik.js: kein document/window, Datum und Uhrzeit als Angabe hineinreichen');
const groesse = dateien.reduce((n, d) => n + fs.statSync(path.join(ordner, d)).size, 0);
soll(groesse < 400000, `Ordner ist ${Math.round(groesse / 1000)} kB groß, höchstens 400`);
const tests = spawnSync('node', ['--test', `${ordner}/logik.test.js`], { encoding: 'utf8' });
soll(tests.status === 0, 'Tests schlagen fehl:\n' + tests.stdout.split('\n').filter(z => /^not ok|expected|actual/.test(z)).join('\n'));

// Vorschau unter denselben Sicherheitsregeln wie die App
const CSP = /http-equiv="Content-Security-Policy" content="([^"]+)"/.exec(fs.readFileSync('index.html', 'utf8'))[1].replace('connect-src', 'connect-src ' + hosts.join(' '));
const TYP = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.svg': 'image/svg+xml', '.json': 'application/json', '.woff2': 'font/woff2' };
const server = http.createServer((q, a) => {
  const f = path.join('.', decodeURIComponent(new URL(q.url, 'http://x').pathname));
  if (!fs.existsSync(f) || !fs.statSync(f).isFile()) { a.writeHead(404); return a.end(); }
  a.writeHead(200, { 'Content-Type': TYP[path.extname(f)] || 'application/octet-stream', 'Content-Security-Policy': CSP }); a.end(fs.readFileSync(f));
}).listen(0);
const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT || 'playwright');
const b = await chromium.launch(process.env.CHROMIUM ? { executablePath: process.env.CHROMIUM, args: ['--no-sandbox'] } : {});
fs.mkdirSync('/tmp/labor', { recursive: true });
for (const [name, breite, farbe] of [['handy-hell', 360, 'light'], ['handy-dunkel', 360, 'dark'], ['pc', 1200, 'light']]) {
  const p = await b.newPage({ viewport: { width: breite, height: 780 }, colorScheme: farbe, locale: 'de-DE', timezoneId: 'Europe/Berlin' });
  p.on('pageerror', e => maengel.push(`${name}: ${e}`));
  p.on('console', m => { if (m.type() === 'error' && !/net::ERR|status of/.test(m.text())) maengel.push(`${name}: ${m.text()}`); });
  await p.goto(`http://localhost:${server.address().port}/${ordner}/vorschau.html`);
  await p.waitForSelector('body[data-bereit]', { timeout: 8000 }).catch(() => maengel.push(`${name}: Vorschau startet nicht`));
  await p.waitForTimeout(600);
  soll(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${name}: breiter als der Bildschirm`);
  await p.screenshot({ path: `/tmp/labor/${id}-${name}.png`, fullPage: true });
  await p.close();
}
await b.close(); server.close();
console.log(maengel.length ? 'MÄNGEL\n- ' + [...new Set(maengel)].join('\n- ') : 'ALLES OK', `\nBilder: /tmp/labor/${id}-*.png`);
process.exit(maengel.length ? 1 : 0);
