# Schaltzentrale

Persönliche App für Aufgaben und Alltag. Oberfläche als installierbare Web-App (GitHub Pages), dahinter ein Google-Skript im eigenen Konto.

**Dieses Repository ist öffentlich.** Hier steht nur Programmcode: keine Schlüssel, keine persönlichen Links, IDs oder Daten. Die stehen im Google-Skript (Datei „Einstellungen“ und Skripteigenschaften).

| Datei | Aufgabe |
|---|---|
| `index.html`, `stil.css`, `app.js` | Darstellung und Bedienung |
| `dienst.js` | einzige Stelle für Netz und Speicher auf dem Gerät |
| `logik/` | Datumserkennung, Aufgaben, Tagesablauf, Wege, Abgleich; ohne Browser testbar |
| `skript/` | Code für das Google-Skript, wird von Hand dorthin kopiert |
| `sw.js` | Start ohne Netz; `FASSUNG` bei jeder Änderung hochzählen |

Tests: `npm test`. `logik/qrcode.fremd.mjs` ist die unveränderte Bibliothek qrcode-generator (MIT), die Schrift Fraunces steht unter der OFL.
