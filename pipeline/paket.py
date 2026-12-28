"""Paketformat: JSON-Beschreibung plus eine gzip-Datei.

Je Groesse: int16 little endian, Reihenfolge Zeit, Breite (Sued->Nord), Laenge (West->Ost).
Kodierung: Differenz zum vorigen Zeitschritt (modulo 2^16), dann erst alle unteren, dann alle oberen Bytes.
Fehlender Wert: -32768. Wert = Zahl * faktor.
"""
import gzip
import hashlib
import json
import os

import numpy as np

FEHLT = -32768


def kodiere(a, faktor):
    z = np.where(np.isfinite(a), np.round(np.nan_to_num(a) / faktor), FEHLT)
    gueltig = z[np.isfinite(a)]
    if gueltig.size and np.abs(gueltig).max() > 32767:
        raise ValueError("Wert passt nicht in 16 Bit")
    z = z.astype(np.int16).view(np.uint16)
    d = z.copy()
    d[1:] = z[1:] - z[:-1]
    b = d.astype("<u2").tobytes()
    return b[0::2] + b[1::2]


def dekodiere(b, form, faktor):
    n = int(np.prod(form))
    roh = np.empty(2 * n, np.uint8)
    roh[0::2] = np.frombuffer(b[:n], np.uint8)
    roh[1::2] = np.frombuffer(b[n:2 * n], np.uint8)
    d = roh.view("<u2").reshape(form)
    z = np.add.accumulate(d, axis=0, dtype=np.uint16).view(np.int16)
    return np.where(z == FEHLT, np.nan, z * faktor)


def schreibe(ordner, name, kopf, gruppen):
    """gruppen: {name: {"zeiten": [...], "meta": {...}, "felder": {feld: (array, faktor, einheit)}}}"""
    os.makedirs(ordner, exist_ok=True)
    daten, pos = bytearray(), 0
    kopf = dict(kopf, format=1, fehlt=FEHLT, gruppen={})
    for g, inh in gruppen.items():
        eintrag = dict(inh["meta"], zeiten=inh["zeiten"], felder={})
        for f, (a, faktor, einheit) in inh["felder"].items():
            if a.shape[0] != len(inh["zeiten"]):
                raise ValueError(f"{g}/{f}: Zeitachse passt nicht")
            if not np.isfinite(a).any():
                raise ValueError(f"{g}/{f}: keine gueltigen Werte")
            b = kodiere(a, faktor)
            eintrag["felder"][f] = {"ab": pos, "bytes": len(b), "faktor": faktor, "einheit": einheit}
            daten += b
            pos += len(b)
        kopf["gruppen"][g] = eintrag
    gz = gzip.compress(bytes(daten), 9, mtime=0)
    # Der Dateiname traegt die Pruefsumme: alte Beschreibung und neue Daten koennen sich nie mischen.
    datei = f"{name}-{hashlib.sha256(gz).hexdigest()[:10]}.bin.gz"
    with open(os.path.join(ordner, datei), "wb") as fh:
        fh.write(gz)
    kopf["datei"], kopf["gepackt"] = datei, len(gz)
    ziel = os.path.join(ordner, name + ".json")
    with open(ziel + ".neu", "w") as fh:
        json.dump(kopf, fh, ensure_ascii=False, separators=(",", ":"))
    os.replace(ziel + ".neu", ziel)
    return len(gz)


def lies(ordner, name):
    kopf = json.load(open(os.path.join(ordner, name + ".json")))
    roh = gzip.open(os.path.join(ordner, kopf["datei"])).read()
    aus = {}
    for g, e in kopf["gruppen"].items():
        form = (len(e["zeiten"]), kopf["gitter"][g]["ny"], kopf["gitter"][g]["nx"])
        aus[g] = {f: dekodiere(roh[x["ab"]:x["ab"] + x["bytes"]], form, x["faktor"]) for f, x in e["felder"].items()}
    return kopf, aus
