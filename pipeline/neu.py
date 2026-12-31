"""Entscheidet, ob ein neuer Bau lohnt. Nur Standardbibliothek, damit die stuendliche Nachfrage Sekunden dauert.

Aufruf: python pipeline/neu.py <stand.json des letzten Baus> [Mindestabstand in Stunden]   Ausgabe: bauen=ja|nein
"""
import datetime as dt
import json
import sys
import urllib.request

QUELLE = "https://openmeteo.s3.amazonaws.com/data_spatial/{}/latest.json"
MODELLE = ("ecmwf_ifs", "ecmwf_wam", "meteofrance_wave")


def lauf(modell):
    with urllib.request.urlopen(QUELLE.format(modell), timeout=30) as f:
        j = json.load(f)
    return dt.datetime.fromisoformat(j["reference_time"].replace("Z", "+00:00")) if j.get("completed") else None


def lies(s):
    return dt.datetime.fromisoformat(s.replace("Z", "+00:00"))


def entscheide(stand, laeufe, jetzt, pause=0):
    """Wind und Welle von ECMWF gehoeren zusammen: warten, bis beide da sind. Anderes loest erst nach sechs Stunden einen Bau aus."""
    if not stand:
        return True, "noch keine Daten vorhanden"
    if jetzt - lies(stand["erzeugt"]) < dt.timedelta(hours=pause):
        return False, f"letzter Bau vor weniger als {pause} h"
    alt = {m: lies(z) for m, z in stand["modelle"].items()}
    neuer = [m for m in MODELLE if laeufe.get(m) and (m not in alt or laeufe[m] > alt[m])]
    if {"ecmwf_ifs", "ecmwf_wam"} <= set(neuer):
        return True, "neuer ECMWF-Lauf"
    if neuer and jetzt - lies(stand["erzeugt"]) >= dt.timedelta(hours=6):
        return True, "neu: " + ", ".join(neuer)
    return False, "nichts Neues" if not neuer else "warte auf den Rest, neu bisher: " + ", ".join(neuer)


def main():
    try:
        stand = json.load(open(sys.argv[1]))
    except (OSError, ValueError, IndexError):
        stand = None
    laeufe = {}
    for m in MODELLE:
        try:
            laeufe[m] = lauf(m)
        except Exception as e:
            print(f"{m}: nicht abrufbar ({type(e).__name__})", file=sys.stderr)
    ja, grund = entscheide(stand, laeufe, dt.datetime.now(dt.timezone.utc), float(sys.argv[2]) if len(sys.argv) > 2 else 0)
    print(grund, file=sys.stderr)
    print("bauen=" + ("ja" if ja else "nein"))


if __name__ == "__main__":
    main()
