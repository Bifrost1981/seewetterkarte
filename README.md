# Seewetter-Karte

Karte mit Wind, Böen, Seegang, Strömung und Wassertemperatur für Segelreviere. Stufe 1: Datenprobe. Nicht zur Navigation, kein Ersatz für amtliche Seewetterberichte.

- `pipeline/bauen.py` schneidet die Reviere aus und schreibt je Revier die Pakete `wetter` und `strom` (Format: `pipeline/paket.py`)
- `pipeline/pruefen.py` vergleicht sie mit der Punktabfrage von Open-Meteo
- `tests/` rechnet mit Kunstdaten bekannter Lösung: `python -m pytest -q tests`
- Ablauf „Datenprobe“ unter Actions, Start von Hand oder bei Änderungen am Programm; das Ergebnis steht in der Zusammenfassung des Laufs und auf dem Zweig `daten`

Strömung von Copernicus Marine braucht die GitHub-Secrets `COPERNICUSMARINE_SERVICE_USERNAME` und `COPERNICUSMARINE_SERVICE_PASSWORD`. Ohne sie wird Météo-France SMOC (8 km) genutzt.

Daten: ECMWF, Météo-France, DWD über Open-Meteo.com (CC BY 4.0); E.U. Copernicus Marine Service Information.
