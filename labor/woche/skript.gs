/** Wochenblick: Termine der nächsten Tage, gleiche Form wie termineLesen(). Liest nur. */
function labor_woche(anfrage) {
  const tage = Math.min(Math.max(Number(anfrage.tage) || 7, 1), 14);
  const von = new Date();
  von.setHours(0, 0, 0, 0);
  const bis = new Date(von);
  bis.setDate(bis.getDate() + tage);
  const alle = [];
  EINSTELLUNGEN.kalender.forEach(function (id, nr) {
    const kalender = CalendarApp.getCalendarById(id);
    if (!kalender) throw new Error('Ein Kalender wurde nicht gefunden.');
    kalender.getEvents(von, bis).forEach(function (t) {
      const ganztags = t.isAllDayEvent(), form = ganztags ? 'yyyy-MM-dd' : "yyyy-MM-dd'T'HH:mm";
      alle.push({
        id: t.getId(), kalender: nr, titel: t.getTitle(),
        beginn: Utilities.formatDate(ganztags ? t.getAllDayStartDate() : t.getStartTime(), ZEITZONE, form),
        ende: Utilities.formatDate(ganztags ? t.getAllDayEndDate() : t.getEndTime(), ZEITZONE, form),
        ganztags: ganztags, ort: t.getLocation() || '', text: t.getDescription() || '', farbe: t.getColor() || ''
      });
    });
  });
  const letzter = new Date(bis);
  letzter.setDate(letzter.getDate() - 1);
  return { termine: alle, bis: Utilities.formatDate(letzter, ZEITZONE, 'yyyy-MM-dd') };
}
function labor_woche_pruefen() {
  return 'Wochenblick: OK (' + labor_woche({ tage: 7 }).termine.length + ' Termine in 7 Tagen)';
}
