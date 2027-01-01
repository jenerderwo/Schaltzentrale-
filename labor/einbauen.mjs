// Nimmt ein fertiges Experiment auf: node labor/einbauen.mjs <Ordner> <uebersicht|werkstatt|urlaub>
// Kopiert es nach labor/<id>, prüft es und trägt es in liste.js, sw.js und die Sicherheitsregel ein. Mehrfach aufrufbar.
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const [quelle, bereich] = process.argv.slice(2), id = path.basename(quelle), ziel = 'labor/' + id;
if (path.resolve(quelle) !== path.resolve(ziel)) {
  fs.rmSync(ziel, { recursive: true, force: true });
  fs.cpSync(quelle, ziel, { recursive: true, filter: f => !/STATUS\.md$|node_modules/.test(f) });
}
const pruefung = spawnSync('node', ['labor/pruefen.mjs', id], { stdio: 'inherit' });
if (pruefung.status) process.exit(1);
const { default: m } = await import(path.resolve(ziel, 'modul.js'));
const { EXPERIMENTE } = await import('./liste.js');
const eintrag = { id: m.id, name: m.name, kurz: m.kurz, bereich, ...(m.karte ? { karte: true } : {}), ...(fs.existsSync(ziel + '/skript.gs') ? { skript: true } : {}), ...Object.fromEntries(Object.entries(EXPERIMENTE.find(x => x.id === id) || {}).filter(([k]) => k === 'direkt' || k === 'vonAnfang')) };
const liste = EXPERIMENTE.some(x => x.id === id) ? EXPERIMENTE.map(x => x.id === id ? eintrag : x) : [...EXPERIMENTE, eintrag];
const kopf = fs.readFileSync('labor/liste.js', 'utf8').split('export const')[0];
const s = t => "'" + String(t).replace(/\\/g, '\\\\').replace(/'/g, "\\'") + "'";
fs.writeFileSync('labor/liste.js', kopf + 'export const EXPERIMENTE = [\n' + liste.map(x => `  { id: ${s(x.id)}, name: ${s(x.name)}, kurz: ${s(x.kurz)}, bereich: ${s(x.bereich)}${x.karte ? ', karte: true' : ''}${x.skript ? ', skript: true' : ''}${x.direkt ? `, direkt: ${s(x.direkt)}` : ''}${x.vonAnfang ? ', vonAnfang: true' : ''} }`).join(',\n') + '\n];\n');

const dateien = fs.readdirSync(ziel, { recursive: true }).map(String).filter(d => /\.(js|css|svg|png|json)$/.test(d) && !d.endsWith('.test.js') && !d.endsWith('-nachbau.js')).sort();
let sw = fs.readFileSync('sw.js', 'utf8');
sw = sw.replace(/const LABOR = \[([\s\S]*?)\];/, (_, alt) => {
  const bleibt = [...alt.matchAll(/'([^']+)'/g)].map(x => x[1]).filter(d => !d.startsWith(ziel + '/'));
  return `const LABOR = [${[...bleibt, ...dateien.map(d => `${ziel}/${d}`)].map(d => `'${d}'`).join(', ')}];`;
});
fs.writeFileSync('sw.js', sw);
let html = fs.readFileSync('index.html', 'utf8');
for (const h of m.hosts || []) if (!html.includes(h)) html = html.replace('https://accounts.spotify.com;', `https://accounts.spotify.com ${h};`).replace(/(https:\/\/accounts\.spotify\.com[^;]*);(?= img-src)/, (t, a) => a.includes(h) ? t : `${a} ${h};`);
fs.writeFileSync('index.html', html);
console.log(`${m.name} eingebaut (${dateien.length} Dateien). FASSUNG in sw.js hochzählen und npm test laufen lassen.`);
