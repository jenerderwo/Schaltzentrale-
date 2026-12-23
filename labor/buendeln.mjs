// Fügt die Skript-Teile aller Experimente zu skript/Labor.gs zusammen: node labor/buendeln.mjs. David fügt nur diese eine Datei ein.
import fs from 'node:fs';
import { EXPERIMENTE } from './liste.js';
const teile = EXPERIMENTE.map(x => x.id).filter(id => fs.existsSync(`labor/${id}/skript.gs`)).sort();
const text = '/**\n * Schaltzentrale – Teile der Experimente aus dem Labor. Nicht von Hand ändern: entsteht mit „node labor/buendeln.mjs“\n * aus labor/<id>/skript.gs. Echte Kennungen stehen in „Einstellungen“ unter labor.\n */\n'
  + teile.map(id => `\n// ==================== ${id} ====================\n${fs.readFileSync(`labor/${id}/skript.gs`, 'utf8').trim()}\n`).join('');
fs.writeFileSync('skript/Labor.gs', text);
const namen = [...text.matchAll(/^(?:function|const|let|var) (\w+)/gm)].map(m => m[1]), doppelt = namen.filter((n, i) => namen.indexOf(n) !== i);
if (doppelt.length) { console.error('Doppelte Namen:', doppelt.join(', ')); process.exit(1); }
new Function(text); // Schreibfehler fallen hier auf
console.log(`skript/Labor.gs: ${teile.join(', ')} (${text.length} Zeichen)`);
