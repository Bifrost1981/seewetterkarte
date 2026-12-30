"""Letzte Pruefung vor dem Umschalten: Pakete zuruecklesen, Zeitraum pruefen, vorige Datendateien mitnehmen.

Aufruf: python pipeline/abnahme.py <neu> <bisher>
Die vorigen Dateien bleiben eine Runde liegen, weil Beschreibungen bis zu fuenf Minuten zwischengespeichert werden.
"""
import json
import os
import shutil
import sys

import numpy as np

import paket
from quellen import zeit

MINDESTENS = {"wind": 140, "welle": 140, "duenung": 140, "temperatur": 48, "strom": 48}   # Stunden


def pruefe(neu, bisher=None):
    reviere = [d for d in sorted(os.listdir(neu)) if os.path.isdir(os.path.join(neu, d))]
    if not reviere:
        raise SystemExit("keine Reviere gebaut")
    for r in reviere:
        b = json.load(open(os.path.join(neu, r + ".json")))
        for n in ("wetter", "strom"):
            kopf, w = paket.lies(os.path.join(neu, r), n)
            if b[n] != kopf:
                raise SystemExit(f"{r}/{n}: Beschreibung passt nicht zum Paket")
            for g, e in kopf["gruppen"].items():
                z = [zeit(x) for x in e["zeiten"]]
                std = (z[-1] - z[0]).total_seconds() / 3600
                if z != sorted(set(z)) or std < MINDESTENS[g]:
                    raise SystemExit(f"{r}/{g}: Zeitachse unbrauchbar ({std:.0f} h)")
                leer = [f for f, a in w[g].items() if not np.isfinite(a).reshape(len(z), -1).any(axis=1).all()]
                if leer:
                    raise SystemExit(f"{r}/{g}: Zeitschritte ganz ohne Werte in {leer}")
    if bisher and os.path.exists(os.path.join(bisher, "stand.json")):
        a, n = (json.load(open(os.path.join(p, "stand.json")))["modelle"] for p in (bisher, neu))
        zurueck = [m for m in n if m in a and zeit(n[m]) < zeit(a[m])]
        if zurueck:
            raise SystemExit(f"Lauf aelter als der veroeffentlichte: {zurueck}")
    for r in reviere if bisher else []:
        try:
            alt = json.load(open(os.path.join(bisher, r + ".json")))
        except (OSError, ValueError):
            continue
        for n in ("wetter", "strom"):
            q, z = (os.path.join(p, r, os.path.basename(alt[n]["datei"])) for p in (bisher, neu))
            if os.path.exists(q) and not os.path.exists(z):
                shutil.copyfile(q, z)
    print("Abnahme bestanden:", ", ".join(reviere))


if __name__ == "__main__":
    pruefe(*sys.argv[1:3])
