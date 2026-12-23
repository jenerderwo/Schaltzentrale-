// Urlaubsmodus: Was ruht, was liegt im Weg, was ist beim Zurückkommen dran. plan: { von, bis } (beide Tage einschließlich)
import { plusTage, tageZwischen, wochentag } from './tage.js';

const WT = ['So', 'Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa'];
export const kurz = d => `${WT[wochentag(d)]} ${d.slice(8, 10)}.${d.slice(5, 7)}.`;
/** pauseBis: letzter Ruhetag laut Google-Skript, '' = keine Pause → 'aus' | 'geplant' | 'faellig' (hat begonnen, ruht aber noch nicht) | 'an' | 'zurueck' */
export function lage(plan, pauseBis, heute) {
  if (pauseBis && pauseBis >= heute) return 'an';
  if (!plan) return 'aus';
  if (heute < plan.von) return 'geplant';
  if (heute <= plan.bis) return 'faellig';
  return tageZwischen(plan.bis, heute) <= 7 ? 'zurueck' : 'aus';
}
export function pruefe(von, bis, heute) {
  if (!von || !bis) return 'Trag bitte den ersten und den letzten Tag ein.';
  if (bis < von) return 'Der letzte Tag liegt vor dem ersten.';
  if (bis < heute) return 'Der Zeitraum ist schon vorbei.';
  if (tageZwischen(von, bis) > 60) return 'Mehr als 60 Tage am Stück geht nicht. So lange soll nichts unbemerkt ruhen.';
  return '';
}
/** Aufgaben, die in den Urlaub fallen, früheste zuerst */
export const imWeg = (aufgaben, { von, bis }) => (aufgaben || []).filter(a => a.faellig && !a.wartet && a.faellig.slice(0, 10) >= von && a.faellig.slice(0, 10) <= bis).sort((a, b) => a.faellig.localeCompare(b.faellig));
/** Nach dem Urlaub: was seit dem ersten Urlaubstag überfällig ist */
export const liegenGeblieben = (aufgaben, plan, heute) => imWeg(aufgaben, { von: plan.von, bis: plusTage(heute, -1) });
/** Neuer Tag, Uhrzeit bleibt */
export const verlegt = (a, tag) => tag + a.faellig.slice(10);
/** Tage, auf die sich eine Aufgabe verlegen lässt: vorher (nur wenn noch Zeit ist) und danach */
export const ziele = ({ von, bis }, heute) => [...(plusTage(von, -1) >= heute ? [{ text: 'Vorher', tag: plusTage(von, -1) }] : []), { text: 'Danach', tag: plusTage(bis, 1) }];
