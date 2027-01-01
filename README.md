# Schaltzentrale

Persönliche App für Aufgaben und Alltag. Oberfläche als installierbare Web-App (GitHub Pages), dahinter ein Google-Skript im eigenen Konto.

**Dieses Repository ist öffentlich.** Hier steht nur Programmcode: keine Schlüssel, keine persönlichen Links, IDs oder Daten. Die stehen im Google-Skript (Datei „Einstellungen“ und Skripteigenschaften). Einzige Ausnahme: der ohnehin öffentliche Griffbrett-Rechner in der Werkstatt.

| Datei | Aufgabe |
|---|---|
| `index.html`, `stil.css`, `app.js` | Darstellung und Bedienung |
| `dienst.js` | einzige Stelle für das Google-Skript und den Speicher auf dem Gerät |
| `spotify.js` | einzige Stelle für Spotify (Anmeldung, Abspielen, Lieblingssongs) |
| `radio.js` | Radio: Ansicht und Steuerung, wird nur geladen, wenn es unter „Übersicht“ eingeschaltet ist |
| `logik/` | Datumserkennung, Aufgaben, Tagesablauf, Wege, Abgleich, Gewichte und Songauswahl; ohne Browser testbar |
| `labor/` | Experimente mit eigenem Schalter, abgeschirmt vom Rest; Regeln in `labor/SCHNITTSTELLE.md`, einbauen mit `labor/einbauen.mjs` |
| `skript/` | Code für das Google-Skript, wird von Hand dorthin kopiert |
| `sw.js` | Start ohne Netz; `FASSUNG` bei jeder Änderung hochzählen |

Tests: `npm test`. `logik/qrcode.fremd.mjs` ist die unveränderte Bibliothek qrcode-generator (MIT), die Schrift Fraunces steht unter der OFL.
