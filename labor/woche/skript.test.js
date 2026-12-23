import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
test('liefert Termine in der Form der App und den letzten geladenen Tag', () => {
  const d = (t, h) => new Date(2026, 11, t, h);
  const termin = { getId: () => 'a', isAllDayEvent: () => false, getTitle: () => 'Probe', getStartTime: () => d(16, 19), getEndTime: () => d(16, 21), getLocation: () => null, getDescription: () => null, getColor: () => null };
  let spanne;
  const p = n => String(n).padStart(2, '0');
  class Heute extends Date { constructor(...a) { if (a.length) super(...a); else super(2026, 11, 14, 10); } }
  const c = vm.createContext({ Date: Heute, ZEITZONE: 'x', EINSTELLUNGEN: { kalender: ['K'] }, CalendarApp: { getCalendarById: () => ({ getEvents: (v, b) => { spanne = (b - v) / 864e5; return [termin]; } }) }, Utilities: { formatDate: (x, z, f) => `${x.getFullYear()}-${p(x.getMonth() + 1)}-${p(x.getDate())}` + (f.includes('HH') ? `T${p(x.getHours())}:${p(x.getMinutes())}` : '') } });
  vm.runInContext(fs.readFileSync(new URL('./skript.gs', import.meta.url), 'utf8'), c);
  const r = JSON.parse(JSON.stringify(c.labor_woche({ tage: 7 })));
  assert.deepEqual(r, { termine: [{ id: 'a', kalender: 0, titel: 'Probe', beginn: '2026-12-16T19:00', ende: '2026-12-16T21:00', ganztags: false, ort: '', text: '', farbe: '' }], bis: '2026-12-20' });
  assert.equal(spanne, 7);
  c.labor_woche({ tage: 999 }); assert.equal(spanne, 14);
  assert.match(c.labor_woche_pruefen(), /OK \(1 /);
});
