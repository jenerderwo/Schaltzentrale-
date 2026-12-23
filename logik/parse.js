// Freitext → {titel, datum (YYYY-MM-DD|null), zeit ("HH:MM"|null), serie (englisch für Todoist|null), text (Vorschau)}
export const TAGE = ['sonntag','montag','dienstag','mittwoch','donnerstag','freitag','samstag'];
export const EN = ['sunday','monday','tuesday','wednesday','thursday','friday','saturday'];
const KURZ = ['So','Mo','Di','Mi','Do','Fr','Sa'];
const ZEITEN = {frueh:'08:00',morgens:'08:00',vormittag:'10:00',mittag:'12:00',nachmittag:'15:00',abend:'19:00',nacht:'22:00'};
const TZ = '(früh|frueh|morgens|vormittags?|mittags?|nachmittags?|abends?|nachts?)';
function teil(w){ w=w.toLowerCase().replace('ü','ue'); if(/^frueh/.test(w))return 'frueh'; if(/^morgens/.test(w))return 'morgens'; if(/^vormittag/.test(w))return 'vormittag'; if(/^nachmittag/.test(w))return 'nachmittag'; if(/^mittag/.test(w))return 'mittag'; if(/^abend/.test(w))return 'abend'; if(/^nacht/.test(w))return 'nacht'; return null; }
const MONATE = ['januar','februar','märz','april','mai','juni','juli','august','september','oktober','november','dezember'];
const MON = '(' + MONATE.join('|') + '|jan|feb|mär|apr|jun|jul|aug|sep|sept|okt|nov|dez)\\.?';
const monIdx = w => { w = w.toLowerCase().replace('.', ''); const i = MONATE.indexOf(w); return i >= 0 ? i : MONATE.findIndex(x => x.startsWith(w.slice(0, 3))); };
const ZAHL = ['', 'ein', 'zwei', 'drei', 'vier', 'fünf', 'sechs', 'sieben', 'acht', 'neun', 'zehn'];
const EINHEIT = '(?:l|liter|kg|g|gramm|m|cm|mm|km|h|std|stunden|min|minuten|euro|€|%|x|mal|zoll|fach)';
export const p2 = n => String(n).padStart(2,'0');
export const ymd = d => d.getFullYear()+'-'+p2(d.getMonth()+1)+'-'+p2(d.getDate());
export function parse(input, heute = new Date()){
  let s = ' ' + String(input||'').replace(/\s+/g,' ').trim() + ' ';
  // „Fr 15 Uhr“: Kürzel nur groß geschrieben und nur vor einer Zeitangabe oder am Ende, sonst würde „So geht das“ zum Sonntag.
  s = s.replace(/(?<![\p{L}\p{N}])(So|Mo|Di|Mi|Do|Fr|Sa)\.?(?=,? (?:\d{1,2}[:. ]|um |ab |gegen |früh|morgens|mittags?|nachmittags?|vormittags?|abends?)| $)/gu, (_, k) => TAGE[KURZ.indexOf(k)]);
  s = s.replace(/(?<=\s(?:am|bis|jeden|nächsten|kommenden|diesen) )(So|Mo|Di|Mi|Do|Fr|Sa)\.?(?=[\s,])/g, (_, k) => TAGE[KURZ.indexOf(k)]);
  const base = new Date(heute.getFullYear(), heute.getMonth(), heute.getDate());
  let datum=null, zeit=null, serie=null, tz=null, bis=false;
  const weg = re => { let m=null; s = s.replace(re, (...a)=>{ m=a; return ' '; }); return m; };
  /** Nur herausnehmen, wenn die Angabe gültig ist; „30.2.“ oder „25 Uhr“ bleiben sonst sichtbar im Titel stehen. */
  const wegWenn = (re, gut) => { const m = re.exec(s); return m && gut(m) ? weg(re) : null; };
  const plus = n => { const d=new Date(base); d.setDate(d.getDate()+n); return d; };
  const tagIdx = w => TAGE.indexOf(w.toLowerCase());
  let m;
  // „10.30 Uhr“ ist eine Uhrzeit, kein Datum
  if ((m = wegWenn(/\s(?:um |ab |gegen )?(\d{1,2})\.(\d{2}) uhr(?=\s)/i, m => +m[1] < 24 && +m[2] < 60))) zeit = p2(m[1]) + ':' + m[2];
  // „Samstag 26.12.“: das Datum zählt, der Wochentag ist nur eine Zugabe
  s = s.replace(new RegExp('\\s(?:am )?(?:' + TAGE.join('|') + '),? (?=(?:am |den |dem )?\\d{1,2}\\. ?(?:\\d{1,2}\\.|' + MON + '))', 'i'), ' ');
  // Serien
  if ((m = weg(/\s(jeden tag|täglich)\s/i))) serie = 'every day';
  else if ((m = weg(/\s(werktags|jeden werktag)\s/i))) serie = 'every weekday';
  else if ((m = weg(new RegExp('\\sjeden (' + TAGE.join('|') + ')(' + TZ + ')?\\s','i')))) { serie = 'every ' + EN[tagIdx(m[1])]; if (m[2]) tz = teil(m[2]); }
  else if ((m = weg(new RegExp('\\s(' + TAGE.join('|') + ')s\\s','i')))) serie = 'every ' + EN[tagIdx(m[1])];
  // „bis …“ = Frist; das Datum selbst wird wie jedes andere erkannt
  if (!serie && weg(new RegExp('\\sbis(?: zum| zur| spätestens| am)?(?= (?:heute|morgen|übermorgen|ende|anfang|mitte|monatsende|wochenende|nächste|kommende|in |\\d|' + TAGE.join('|') + '))', 'i'))) bis = true;
  // Jahr für einen Monat: liegt er schon zurück, ist das nächste Jahr gemeint
  const imMonat = (mi, tag, jahr) => { let y = jahr || base.getFullYear(); let d = new Date(y, mi, tag); const ende = new Date(y, mi + 1, 0); if (tag > ende.getDate()) d = ende; if (!jahr && new Date(y, mi + 1, 0) < base) { y++; d = new Date(y, mi, Math.min(tag, new Date(y, mi + 1, 0).getDate())); } return d; };
  // Tag
  if (!serie) {
    if ((m = weg(new RegExp('\\s(?:zum |zur |bis )?(ende|anfang|mitte) ' + MON + '(?: (\\d{4}))?(?=\\s)', 'i')))) {
      const mi = monIdx(m[2]); const tag = /ende/i.test(m[1]) ? 31 : /anfang/i.test(m[1]) ? 1 : 15; datum = imMonat(mi, tag, m[3] ? +m[3] : 0);
    }
    else if ((m = weg(/\s(?:zum |zur )?(?:monatsende|ende (?:des|diesen|dieses) monats?)(?=\s)/i))) datum = new Date(base.getFullYear(), base.getMonth() + 1, 0);
    else if ((m = weg(/\s(?:zum |zur )?ende (?:des |nächsten |kommenden )monats?(?=\s)/i))) datum = new Date(base.getFullYear(), base.getMonth() + 2, 0);
    else if ((m = weg(/\s(?:zum )?(?:wochenende|ende der woche|ende dieser woche)(?=\s)/i))) { let n = (5 - base.getDay() + 7) % 7; datum = plus(n); }
    else if ((m = weg(/\s(?:zum )?ende (?:der )?(?:nächsten|kommenden) woche(?=\s)/i))) { let n = (5 - base.getDay() + 7) % 7; datum = plus(n + 7); }
    else if ((m = weg(new RegExp('\\s(?:am |den )?(\\d{1,2})\\.? ' + MON + '(?: (\\d{4}))?(?=\\s)', 'i')))) {
      const mi = monIdx(m[2]), tag = +m[1];
      if (tag >= 1 && tag <= 31) { let y = m[3] ? +m[3] : base.getFullYear(); let d = new Date(y, mi, tag); if (!m[3] && d < base) d = new Date(y + 1, mi, tag); if (d.getMonth() === mi) datum = d; }
    }
    else if ((m = weg(/\sübermorgen\s/i))) datum = plus(2);
    else if ((m = weg(new RegExp('\\smorgen ?' + TZ + '\\s','i')))) { datum = plus(1); tz = teil(m[1]); }
    else if ((m = weg(new RegExp('\\sheute ?' + TZ + '\\s','i')))) { datum = base; tz = teil(m[1]); }
    else if ((m = weg(/\s(heute)\s/i))) datum = base;
    else if ((m = weg(/\s(morgen)\s/i))) datum = plus(1);
    else if ((m = weg(/\sin (einem|einer|zwei|drei|vier|fünf|sechs|sieben|acht|neun|zehn|\d+) (tag|tagen|woche|wochen)\s/i))) { const n = /\d/.test(m[1]) ? +m[1] : Math.max(1, ZAHL.indexOf(m[1].toLowerCase())); datum = plus(/woch/i.test(m[2]) ? 7*n : n); }
    else if ((m = weg(new RegExp('\\s(?:am |nächsten |nächste |kommenden |diesen )?(' + TAGE.join('|') + ')(' + TZ + ')?\\s','i')))) {
      const ziel = tagIdx(m[1]); let n = (ziel - base.getDay() + 7) % 7; if (n === 0) n = 7; datum = plus(n); if (m[2]) tz = teil(m[2]);
    }
    else {
      const lies = m => {
        let y = m[3] ? +m[3] : base.getFullYear(); if (y < 100) y += 2000;
        let d = new Date(y, +m[2]-1, +m[1]); if (!m[3] && d < base) d = new Date(y+1, +m[2]-1, +m[1]);
        return d.getMonth() === +m[2]-1 && d.getDate() === +m[1] ? d : null;
      };
      // „1.5 l“ ist eine Menge
      if ((m = wegWenn(new RegExp('\\s(?:am )?(\\d{1,2})\\.(\\d{1,2})(?:\\.(\\d{4}|\\d{2})?)?(?=\\s)(?! ' + EINHEIT + '\\s)', 'i'), lies))) datum = lies(m);
    }
  }
  // Uhrzeit
  if (zeit) { /* oben schon erkannt */ }
  else if ((m = wegWenn(new RegExp('\\s(?:um |ab |gegen )?(\\d{1,2})[:.](\\d{2})(?: uhr)?(?=\\s)(?! ' + EINHEIT + '\\s)', 'i'), m => +m[1] < 24 && +m[2] < 60))) zeit = p2(m[1]) + ':' + m[2];
  else if ((m = wegWenn(/\s(?:um |ab |gegen )?(\d{1,2}) uhr(?=\s)/i, m => +m[1] < 24))) zeit = p2(m[1]) + ':00';
  else if ((m = wegWenn(/\s(?:um|gegen) (\d{1,2})(?=\s)/i, m => +m[1] < 24))) zeit = p2(m[1]) + ':00';
  // Tageszeit allein („Abend“, „am Abend“, „abends“)
  if (!tz && (m = weg(new RegExp('\\s(?:am |zum )?' + TZ + '\\s','i')))) tz = teil(m[1]);
  if (!tz && (m = weg(/\s(?:am )?(abend|morgen früh)\s/i))) tz = teil(m[1].split(' ').pop());
  if (zeit && tz && ['abend','nachmittag','nacht'].includes(tz) && +zeit.slice(0,2) < 12) zeit = p2(+zeit.slice(0,2)+12) + zeit.slice(2);
  // Uhrzeit ohne Tag, die heute schon vorbei ist: morgen, sonst wäre die Aufgabe sofort überfällig und erinnert nie.
  if (zeit && !tz && !datum && !serie && zeit < p2(heute.getHours()) + ':' + p2(heute.getMinutes())) datum = plus(1);
  if (!zeit && tz) zeit = ZEITEN[tz];
  if ((zeit || tz) && !datum && !serie) datum = base;
  let titel = s.replace(/\s+/g,' ').trim().replace(/^(am|um|ab|und|,)\s+/i,'').replace(/\s+(am|um|ab|und|,)$/i,'');
  titel = titel.charAt(0).toUpperCase() + titel.slice(1);
  return { titel, datum: datum ? ymd(datum) : null, zeit, serie, bis: bis && !!datum };
}
export function dueString(r){ if (r.serie) return r.serie + (r.zeit ? ' at ' + r.zeit : ''); if (r.datum) return r.datum + (r.zeit ? ' ' + r.zeit : ''); return ''; }
