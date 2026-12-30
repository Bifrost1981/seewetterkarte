# Seewetter-Karte

Bewegte Karte mit Wind, Böen, Seegang, Strömung und Wassertemperatur für Segelreviere (ganze Nord- und Ostsee in 13 Karten, Kanaren), mit Zeitband über 10 Tage und Betrieb ohne Netz. Nicht zur Navigation, kein Ersatz für amtliche Seewetterberichte.

App: https://bifrost1981.github.io/seewetterkarte/ (GitHub Pages: Quelle „GitHub Actions“; der Ablauf „Daten“ liefert App und Daten aus)

- `docs/` die App, ohne fremde Bibliotheken. Nach jeder Änderung `python werkzeug/fassung.py` aufrufen, sonst kommt die neue Fassung nicht auf die Geräte (ein Test prüft das).
- `pipeline/bauen.py` schneidet die Reviere aus und schreibt die Pakete (Format: `pipeline/paket.py`), `abnahme.py` prüft sie vor dem Umschalten, `pruefen.py` vergleicht mit der Punktabfrage von Open-Meteo
- `kueste/` Küstenlinie aus OpenStreetMap
- Neues Revier: in `pipeline/reviere.json` und `docs/reviere.js` eintragen, hochladen, Küste vom Zweig `kueste` nach `docs/land/` holen, `python werkzeug/fassung.py`
- Tests: `python -m pytest -q tests` und `node tests/app.test.mjs <Ordner daten> [Bilderordner]` (Playwright)

Abläufe unter Actions:
- **Daten** fragt stündlich nach neuen Modellläufen und baut nur dann. Ist bei Pages „GitHub Actions“ gewählt, liefert er App und Daten zusammen aus. Sonst landen die Daten auf dem Zweig `daten`, ohne Verlauf; dabei wächst das Repository. Fällt eine Quelle aus, bleiben die alten Daten stehen; rot wird der Lauf erst, wenn sie älter als 24 Stunden sind.
- **Datenprobe** prüft Änderungen am Programm, Bericht auf dem Zweig `probe`.
- **Kueste** baut die Küste neu, wenn sich `kueste/` ändert.

GitHub schaltet Zeitpläne in öffentlichen Repositories nach 60 Tagen ohne Aktivität ab. Dann unter Actions den Ablauf „Daten“ wieder einschalten.

Strömung von Copernicus Marine braucht die GitHub-Secrets `COPERNICUSMARINE_SERVICE_USERNAME` und `COPERNICUSMARINE_SERVICE_PASSWORD`. Ohne sie wird Météo-France SMOC (8 km) genutzt.

Daten: ECMWF, Météo-France über Open-Meteo.com (CC BY 4.0); E.U. Copernicus Marine Service Information; Küste © OpenStreetMap-Mitwirkende (ODbL); Schrift Barlow (SIL OFL 1.1).
