# Labor-Module: so sieht ein Experiment aus

Stand 23.12.2026. Verbindlich für alle, die Experimente für die Schaltzentrale bauen. Fragen und Wünsche an den Thread „Eigene Schaltzentrale-App bauen“.

## Ablauf
1. `/mnt/project-files/schaltzentrale/labor/repo-kopie/` auf die eigene Platte kopieren, z. B. nach `/tmp/app`, und dort arbeiten. In der Kopie nichts ändern außer dem eigenen Ordner `labor/<id>/`.
2. `labor/_vorlage/` nach `labor/<id>/` kopieren und umbauen.
3. `npm run labor -- <id>` muss „ALLES OK“ melden. Danach die Bilder unter `/tmp/labor/` ansehen und die Bedienung selbst durchklicken (Playwright).
4. Ordner nach `/mnt/project-files/schaltzentrale/labor/<id>/` legen, dazu `STATUS.md`. Erste Zeile genau `FERTIG` oder `IN ARBEIT`. Danach: was es tut (2 Sätze), was geprüft ist, was offen oder geraten ist, was David ausprobieren soll, welche neuen Entscheidungen in die Spezifikation gehören.
5. Kurze Nachricht an den App-Thread. Er prüft, baut ein und veröffentlicht. Nur er schreibt ins Repository. Nach „FERTIG“ nichts mehr ändern, ohne es zu sagen.

## Dateien in `labor/<id>/`
| Datei | Inhalt |
|---|---|
| `modul.js` | Beschreibung und Ansicht, `export default { id, name, kurz, stil, hosts, seite, karte }` |
| `logik.js` | reine Rechnung: kein `document`, kein Netz, kein Speicher, Datum und Uhrzeit kommen als Angabe hinein |
| `logik.test.js` | Tests mit `node:test`, Randfälle eingeschlossen |
| `vorschau.html` | aus der Vorlage, nur `data-modul="<id>"` ändern |
| `stil.css` | nur, wenn der Grundstil `labor/basis.css` nicht reicht |
| `STATUS.md` | siehe oben |
Weitere eigene `.js`, `.svg`, `.png` sind erlaubt. Alles zusammen unter 400 kB. Keine Bibliotheken von außen laden. Fremder Code nur mit freier Lizenz, unverändert, als `name.fremd.js` und mit Lizenzhinweis.

## modul.js
- `id` = Ordnername (a–z, 0–9, -). `name` höchstens 20 Zeichen. `kurz` ein Satz, der den Nutzen nennt.
- `seite(flaeche, w)` baut die ganze Seite in das leere Element `flaeche`. Sie öffnet sich im Vollbild, Titel und Zurück-Knopf stellt die App.
- `karte(flaeche, w)` ist freiwillig: kleine Karte unten auf „Heute“, höchstens etwa 3 Zeilen. Antippen öffnet die Seite. Karten starten bei jedem Öffnen der App, also sparsam: kein Netz ohne Zwischenspeicher, kein Takt unter 30 Sekunden.
- Beide dürfen eine Aufräumfunktion zurückgeben (oder ein Promise darauf). Zeitgeber, Mikrofon, Kamera, Ton und Bewegungssensor dort beenden. Ereignisse außerhalb von `flaeche` mit `{ signal: w.ende }` anmelden.
- `beispiel: {…}` überschreibt Felder der Beispieldaten in der Vorschau. `skriptBeispiel(anfrage)` spielt dort das Google-Skript.

## Das Werkzeug `w` (einziger Weg nach draußen)
| Aufruf | Wirkung |
|---|---|
| `w.daten()` | Schreibgeschützte Kopie: `heute` (JJJJ-MM-TT), `termine` (heute und morgen: id, titel, beginn, ende, ganztags, ort, text, farbe), `aufgaben` (id, inhalt, faellig `''`, `JJJJ-MM-TT` oder `JJJJ-MM-TTThh:mm`, notiz, serie), `routinen`, `tage`, `standards`, `hinweise`, `kacheln`, `radio.songs`, `radio.vorrat`, `radio.notizen` (ohne Texte), `radio.gewichte` (Tabellen, erste Zeile Köpfe, leer ohne Radio). Jedes Feld kann fehlen oder leer sein. Beispiele: `labor/beispiel.js` |
| `w.beiAenderung(tun)` | ruft `tun` nach jeder Änderung der Daten auf |
| `w.speicher.lies(name, ersatz)`, `.schreib(name, wert)`, `.loesche(name)`, `.namen()` | eigener Speicher, je Eintrag höchstens 200.000 Zeichen. Er liegt auf dem Gerät und wird über das Google-Skript zwischen Handy und PC abgeglichen (je Eintrag gewinnt der jüngere Stand, zusammen höchstens etwa 400 kB für alle Experimente). Einträge über 60.000 Zeichen bleiben nur auf dem Gerät. Deshalb: viele kleine Einträge statt eines großen, z. B. `auftrag-<nr>`. Namen mit `_` am Anfang bleiben nur auf diesem Gerät: für Zwischenspeicher, Verlaufsdaten und alles, was sich neu laden lässt. Kommt ein neuer Stand vom anderen Gerät, ruft die App `w.beiAenderung` auf. Kein `#` und Ziffern am Namensende |
| `w.aufgabe.neu({ inhalt, dueString, faellig, notiz })`, `.erledigt(aufgabe)`, `.verschieben(aufgabe, faellig)` | ändert Todoist, 5 Sekunden rückgängig. Mit `liste: 'wunsch'` oder `'verkauf'` landet es in der Wunschliste statt im Eingang und erscheint nicht unter „Aufgaben“. `neu` nimmt auch eine Liste (höchstens 20), die sich gemeinsam zurücknehmen lässt. Aufgaben mit `wartet: true` sind noch nicht gespeichert und lassen sich nicht ändern. Nur nach einem Antippen durch David, nie von selbst, nie in Serie. Freitext erkennt `logik/parse.js` (`parse`, `dueString`) |
| `w.melde(text, zurueck)` | kurze Meldung, mit `zurueck` erscheint „Rückgängig“ |
| `w.hole(url)` | JSON von einer öffentlichen Quelle ohne Schlüssel. Adresse vorher in `hosts` eintragen. Fremde Bilder stehen in `bilder` und von Hand in der Sicherheitsregel (img-src). Nie Persönliches mitschicken (Name, Adresse, Termintexte, Aufgaben), Orte höchstens auf 0,1 Grad gerundet |
| `w.skript(anfrage)` | eigener Teil im Google-Skript, siehe unten |
| `skriptTeil` in `modul.js` | Kennung eines anderen Experiments, dessen Skript-Teil dieses mitbenutzt (z. B. `urlaub` für Dokumente) |
| `w.esc(text)` | Pflicht für jeden Text, der in `innerHTML` landet |
| `w.start` | Angaben beim direkten Öffnen über `?labor=<id>&name=wert` (Kurzbefehl, Teilen aus Android), sonst `{}`. Geteiltes kommt als `titel`, `text`, `link` bei `erfassen` an. Werte von außen nie ungeprüft als HTML oder Link verwenden |
| `w.istAn(id)`, `w.oeffnen(id)` | Ist ein anderes Experiment eingeschaltet? Öffnen (`false`, wenn es aus ist). Schließt David es, öffnet sich das eigene neu, `seite()` läuft also noch einmal: Stand vorher speichern |
| `w.sichtbar()` | Hat David die Seite gerade vor sich? Was in `labor/liste.js` mit `direkt: 'Name'` als Unterreiter fest in einem Reiter steht, läuft nach dem Wegwischen und Umschalten weiter. Regelmäßiges Laden daher nur, wenn `w.sichtbar()` |
| `data-pfeiltasten` | Dieses Merkmal an einem Element sagt der App, dass es die Pfeiltasten selbst braucht (z. B. eine Karte). Sonst wechseln sie den Reiter |
| `w.schliessen()`, `w.ende` | Seite schließen; Signal, das beim Schließen auslöst |
Vorhandene Bausteine aus `../../logik/` dürfen benutzt, aber nicht geändert werden (`tag.js` tagesplan und zeitleiste, `aufgaben.js` gruppieren und tagPlus, `parse.js`, `wege.js`, `gewichte.js`, `radio.js`).

## Google-Skript (nur, wenn es ohne nicht geht)
Echte Kennungen (Dokumente, Ordner, Tabellen) stehen nie im Code, sondern in `EINSTELLUNGEN.labor.<id>`; die echten Werte nur in `/mnt/project-files/schaltzentrale/app/labor-einstellungen.txt` ablegen. Zu jedem Teil gehört `function labor_<id>_pruefen()`: liest nur und gibt einen kurzen Satz zurück. Lieber ohne. Das Experiment muss auch ohne seinen Skript-Teil starten und dann verständlich sagen, was fehlt. Wer einen braucht, legt `skript.gs` dazu mit genau einer Funktion `function labor_<id mit _ statt -> (anfrage) { … return objekt; }` und Hilfen, die alle mit `labor_<id>_` beginnen. Nur lesen, außer auf Davids ausdrückliches Antippen. Erlaubt sind die Dienste, die schon freigegeben sind (Kalender, Drive, Tabellen, UrlFetch, Skripteigenschaften). Neue Freigaben bitte vorher mit mir absprechen. Alle Skript-Änderungen kommen in eine einzige Fassung, die David einmal einfügt.

## Schutz (macht die App)
Jedes Experiment läuft in einer abgeschirmten Fläche (Shadow DOM): eigene Stile und IDs. Das trennt das Aussehen, nicht die Rechte: Kerndateien der App nicht einbinden. Und `document.getElementById` findet dort nichts, immer `flaeche.querySelector` nehmen. Alles ist anfangs ausgeschaltet. Fehler werden abgefangen. Hängt sich ein Experiment beim Start auf, schaltet die App es beim nächsten Öffnen ab. Vor Endlosschleifen im laufenden Betrieb kann sie nicht schützen, also Schleifen begrenzen.
Die Sicherheitsregel der App sperrt `style="…"` und `onclick="…"` im HTML-Text, eval, fremde Skripte und nicht angemeldete Adressen. Breiten und Farben daher über Klassen, SVG-Attribute oder `element.style`.

## Regeln
- **Das Repository ist öffentlich.** Keine echten Namen, Adressen, Termine, Kontakte, Kalender- oder Datei-Kennungen, Schlüssel, auch nicht in Beispielen, Tests, Kommentaren oder STATUS.md. Beispiele frei erfinden.
- Zum Testen nie in Davids echte Dienste schreiben. Keine bestehenden Abläufe, Aufgaben oder Schreibweisen ändern.
- Kein Claude-Verbrauch im Betrieb.
- Handy zuerst: 360 px Breite, Daumen, Tasten mindestens 44 px hoch. Hell und dunkel. Am PC nicht breiter als nötig.
- Ruhiges Bild: ein Hauptgedanke je Seite, nichts blinkt. Farben nur über `--bg --wash --ink --soft --grey --hair --clay --claywash --sage --sagewash --now`, Klassen `.btn .leise .breit .knoepfe .karte .wichtig .ruhig .gross .sub .note .meldung .list`.
- Texte auf Deutsch, du-Form, kurze ganze Sätze, keine Fachwörter. Leere und fehlende Daten erklären sich selbst.
- Code einfach halten, Kommentare auf Deutsch und nur, wo der Grund nicht offensichtlich ist.
