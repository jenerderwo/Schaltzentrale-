/**
 * Labor „unterwegs“: fragt die Fahrplanauskunft Baden-Württemberg (EFA-BW, Angebot von MobiData BW / NVBW) ab.
 * Nur lesend, nur Haltestellen und Uhrzeiten gehen hinaus. Antworten werden zwischengespeichert, wie es die Bedingungen verlangen.
 * anfrage: { art: 'live', liste: [{ halt, datum, zeit } | null] } oder { art: 'verbindungen', von, nach, datum, zeit }
 */
const LABOR_UNTERWEGS_EFA = 'https://www.efa-bw.de/nvbw/';

function labor_unterwegs(anfrage) {
  if (anfrage.art === 'live') return labor_unterwegs_live((anfrage.liste || []).slice(0, 6));
  if (anfrage.art === 'verbindungen') return labor_unterwegs_verbindungen(anfrage);
  return { fehler: 'unbekannt' };
}

/** Mehrere Abfragen auf einmal. ab: { schluessel, pfad, werte, sekunden } → je Abfrage die gekürzte Antwort oder null */
function labor_unterwegs_holen(abfragen, kuerzen) {
  const speicher = CacheService.getScriptCache(), ergebnis = [], offen = [];
  abfragen.forEach(function (a, i) {
    ergebnis[i] = null;
    if (!a) return;
    const alt = speicher.get('unterwegs:' + a.schluessel);
    if (alt) ergebnis[i] = JSON.parse(alt); else offen.push({ a: a, i: i });
  });
  if (!offen.length) return ergebnis;
  const antworten = UrlFetchApp.fetchAll(offen.map(function (o) {
    const werte = Object.assign({ outputFormat: 'rapidJSON', coordOutputFormat: 'WGS84[dd.ddddd]' }, o.a.werte);
    return { url: LABOR_UNTERWEGS_EFA + o.a.pfad + '?' + Object.keys(werte).map(function (k) { return k + '=' + encodeURIComponent(werte[k]); }).join('&'), muteHttpExceptions: true };
  }));
  antworten.forEach(function (r, n) {
    const o = offen[n];
    if (r.getResponseCode() !== 200) { console.error('EFA ' + o.a.pfad + ': ' + r.getResponseCode()); return; }
    try {
      ergebnis[o.i] = kuerzen(JSON.parse(r.getContentText()));
      const text = JSON.stringify(ergebnis[o.i]);
      if (ergebnis[o.i] !== null && text.length < 90000) speicher.put('unterwegs:' + o.a.schluessel, text, o.a.sekunden);
    } catch (err) {
      console.error('EFA ' + o.a.pfad + ': unerwartete Antwort');
    }
  });
  return ergebnis;
}

/** Namen → { id, name } der am besten passenden Haltestelle oder null */
function labor_unterwegs_halte(namen) {
  return labor_unterwegs_holen(namen.map(function (n) {
    return n && { schluessel: 'halt:' + String(n).slice(0, 150), pfad: 'XML_STOPFINDER_REQUEST', werte: { type_sf: 'any', name_sf: String(n).slice(0, 150), anyObjFilter_sf: 2 }, sekunden: 21600 };
  }), function (r) {
    const halte = (r.locations || []).filter(function (l) { return l.type === 'stop' && l.id; });
    halte.sort(function (a, b) { return (b.isBest === true) - (a.isBest === true) || (b.matchQuality || 0) - (a.matchQuality || 0); });
    return halte.length ? { id: halte[0].id, name: halte[0].name } : null;
  });
}

function labor_unterwegs_zeit(iso) {
  return iso ? Utilities.formatDate(new Date(iso), 'Europe/Berlin', "yyyy-MM-dd'T'HH:mm") : '';
}
function labor_unterwegs_aus(o) {
  const stand = [].concat(o.realtimeStatus || [], ((o.location || {}).properties || {}).realtimeStatus || []);
  return o.isCancelled === true || stand.indexOf('TRIP_CANCELLED') >= 0 || stand.indexOf('DEPARTURE_CANCELLED') >= 0;
}

function labor_unterwegs_live(liste) {
  const halte = labor_unterwegs_halte(liste.map(function (x) { return x && x.halt; }));
  const abfahrten = labor_unterwegs_holen(liste.map(function (x, i) {
    if (!x || !halte[i]) return null;
    return { schluessel: 'ab:' + [halte[i].id, x.datum, x.zeit].join('|'), pfad: 'XML_DM_REQUEST', sekunden: 60,
      werte: { mode: 'direct', type_dm: 'stop', name_dm: halte[i].id, itdDate: String(x.datum).replace(/-/g, ''), itdTime: String(x.zeit).replace(':', ''), useRealtime: 1, depType: 'stopEvents', limit: 40 } };
  }), function (r) {
    return (r.stopEvents || []).map(function (e) {
      const t = e.transportation || {}, p = (e.location || {}).properties || {};
      return { linie: t.number || t.disassembledName || t.name || '', richtung: (t.destination || {}).name || '', soll: labor_unterwegs_zeit(e.departureTimePlanned), ist: labor_unterwegs_zeit(e.departureTimeEstimated),
        faelltAus: labor_unterwegs_aus(e), steig: p.platformName || p.platform || '', steigGeplant: p.plannedPlatformName || '' };
    });
  });
  return { live: abfahrten };
}

function labor_unterwegs_verbindungen(a) {
  const halte = labor_unterwegs_halte([a.von, a.nach]);
  if (!halte[0] || !halte[1]) return { verbindungen: null };
  const r = labor_unterwegs_holen([{ schluessel: 'vb:' + [halte[0].id, halte[1].id, a.datum, a.zeit].join('|'), pfad: 'XML_TRIP_REQUEST2', sekunden: 60,
    werte: { type_origin: 'any', name_origin: halte[0].id, type_destination: 'any', name_destination: halte[1].id, itdDate: String(a.datum).replace(/-/g, ''), itdTime: String(a.zeit).replace(':', ''), itdTripDateTimeDepArr: 'dep', calcNumberOfTrips: 5, useRealtime: 1, genC: 0 } }], function (r) {
    return (r.journeys || []).map(function (j) {
      return { teile: (j.legs || []).map(function (l) {
        const t = l.transportation || {}, o = l.origin || {}, d = l.destination || {}, name = function (x) { return (x.parent || {}).name && x.type === 'platform' ? x.parent.name : x.name || ''; };
        const klasse = (t.product || {}).class;
        return { linie: t.name || t.disassembledName || t.number || '', fuss: !t.product || klasse === 99 || klasse === 100, von: name(o), nach: name(d),
          abSoll: labor_unterwegs_zeit(o.departureTimePlanned), abIst: labor_unterwegs_zeit(o.departureTimeEstimated), anSoll: labor_unterwegs_zeit(d.arrivalTimePlanned), anIst: labor_unterwegs_zeit(d.arrivalTimeEstimated),
          faelltAus: labor_unterwegs_aus(l) || labor_unterwegs_aus(o) };
      }) };
    });
  });
  return { verbindungen: r[0] };
}

/** Liest nur: eine bekannte Haltestelle und ihre nächsten Abfahrten. */
function labor_unterwegs_pruefen() {
  const jetzt = labor_unterwegs_zeit(new Date().toISOString());
  const r = labor_unterwegs_live([{ halt: 'Stuttgart Hauptbahnhof', datum: jetzt.slice(0, 10), zeit: jetzt.slice(11) }]).live[0];
  if (!r) return 'Unterwegs: Die Fahrplanauskunft antwortet nicht wie erwartet.';
  return 'Unterwegs: OK (' + r.length + ' Abfahrten am Stuttgarter Hauptbahnhof, ' + r.filter(function (a) { return a.ist; }).length + ' davon mit Echtzeit)';
}
