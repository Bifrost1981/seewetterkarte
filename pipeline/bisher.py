"""Holt die zuletzt verteilten Pakete: zuerst von der Seite selbst (GitHub Pages); der Ablauf faellt sonst auf den alten Zweig daten zurueck. Nur Standardbibliothek.

Aufruf: python pipeline/bisher.py <Adresse der Seite> <Zielordner>
"""
import json
import os
import sys
import urllib.request


def lade(url):
    with urllib.request.urlopen(url, timeout=60) as f:
        return f.read()


def main(basis, ziel):
    basis = basis.rstrip("/") + "/daten/"
    reviere = json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "reviere.json")))
    os.makedirs(ziel, exist_ok=True)
    stand = lade(basis + "stand.json")
    for r in reviere:
        try:
            roh = lade(f"{basis}{r}.json")
            b = json.loads(roh)
            os.makedirs(os.path.join(ziel, r), exist_ok=True)
            for n in ("wetter", "strom"):
                d = os.path.basename(b[n]["datei"])
                open(os.path.join(ziel, r, d), "wb").write(lade(f"{basis}{r}/{d}"))
            open(os.path.join(ziel, r + ".json"), "wb").write(roh)
        except Exception as e:
            print(f"{r}: nicht geholt ({type(e).__name__})", file=sys.stderr)
    open(os.path.join(ziel, "stand.json"), "wb").write(stand)


if __name__ == "__main__":
    main(*sys.argv[1:3])
