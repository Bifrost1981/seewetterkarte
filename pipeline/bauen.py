"""Baut je Revier zwei Pakete: `wetter` (Wind, Boeen, Druck, Welle, Duenung, Wassertemperatur) und `strom`.

Richtungen im Paket: Wind, Welle und Duenung = woher. Strom als u/v = wohin.
"""
import argparse
import datetime as dt
import json
import os
import resource
import sys
import time
import traceback

import numpy as np

import paket
import strom
from gitter import GaussGitter, RegelGitter, achsen, meteofrance, richtung_zu_uv, uv_zu_richtung
from quellen import UTC, Speicher, text

HIER = os.path.dirname(os.path.abspath(__file__))
KN = 1.943844


# Plausible Spannen im Paket; ausserhalb wird abgebrochen statt Unsinn gezeigt.
GRENZEN = {"u": (-150, 150), "v": (-150, 150), "boeen": (0, 200), "druck": (-120, 90), "hoehe": (0, 25), "periode": (0, 35),
           "richtung": (0, 360), "wasser": (-3, 40)}


def spannen(r, gruppe, felder):
    """Spanne und Wasseranteil je Groesse ausgeben und pruefen."""
    schlecht = []
    for f, (a, _, einheit) in felder.items():
        lo, hi = np.nanmin(a), np.nanmax(a)
        g = (-8, 8) if gruppe == "strom" else GRENZEN[f]
        ok = g[0] <= lo and hi <= g[1]
        print(f"    {r} {gruppe}/{f}: {lo:.2f} bis {hi:.2f} {einheit}, {np.isfinite(a).mean():.0%} belegt{'' if ok else '  UNPLAUSIBEL'}")
        schlecht += [] if ok else [f]
    return [f"{r}/{gruppe}/{x}" for x in schlecht]


def laeufe(plan):
    """Zusammengesetzte Zeitachse offenlegen: ab welchem Zeitpunkt welcher Lauf gilt."""
    aus = []
    for lauf, z in plan:
        if not aus or aus[-1]["lauf"] != text(lauf):
            aus.append({"lauf": text(lauf), "ab": text(z)})
    return aus


def richtungen(g, roh, wohin):
    """Richtungen ueber Einheitsvektoren umrechnen; `wohin` dreht auf die Konvention `woher`."""
    u, v = richtung_zu_uv(roh)
    if wohin:
        u, v = -u, -v
    return uv_zu_richtung(*(np.stack([g.rechne_knapp(x) for x in k]) for k in (u, v)))


def wetter(sp, reviere, ab, stunden):
    bis = ab + dt.timedelta(hours=stunden)
    ziel = {r: achsen(d, d.get("schritt", 0.1)) for r, d in reviere.items()}
    gauss = {r: GaussGitter(*z) for r, z in ziel.items()}
    mf = {r: meteofrance(*z) for r, z in ziel.items()}
    auftraege = [
        # Druck liegt in den Dateien in Pa, Wind und Boeen in m/s
        ("wind", "ecmwf_ifs", gauss, ["wind_u_component_10m", "wind_v_component_10m", "wind_gusts_10m", "pressure_msl"]),
        ("welle", "ecmwf_wam", gauss, ["wave_height", "wave_peak_period", "wave_direction"]),
        ("duenung", "meteofrance_wave", mf, ["swell_wave_height", "swell_wave_period", "swell_wave_direction"]),
        ("temperatur", "meteofrance_sea_surface_temperature", mf, ["sea_surface_temperature"]),
    ]
    gruppen = {r: {} for r in reviere}
    anteil = sum(len(g.noetig) for g in gauss.values()) / sum(g.bis - g.von for g in gauss.values())
    print(f"  {len(reviere)} Reviere, {anteil:.1%} der gelesenen Gauss-Punkte werden behalten", flush=True)
    for name, modell, gitter, variablen in auftraege:
        t0 = time.time()
        plan = sp.plan(modell, ab, bis)
        if len(plan) < 2:
            raise RuntimeError(f"{modell}: keine Zeitschritte ab {text(ab)}")
        roh = sp.lies(modell, plan, variablen, gitter)
        for r, g in gitter.items():
            f = lambda v: np.stack([g.rechne_knapp(x) for x in roh[r][v]])
            if name == "wind":
                felder = {"u": (f(variablen[0]) * KN, 0.1, "kn"), "v": (f(variablen[1]) * KN, 0.1, "kn"),
                          "boeen": (f(variablen[2]) * KN, 0.1, "kn"), "druck": (f(variablen[3]) / 100 - 1000, 0.1, "hPa ueber 1000")}
            elif name == "temperatur":
                felder = {"wasser": (f(variablen[0]), 0.1, "Grad C")}
            else:
                felder = {"hoehe": (f(variablen[0]), 0.05, "m"), "periode": (f(variablen[1]), 0.1, "s"),
                          "richtung": (richtungen(g, roh[r][variablen[2]], wohin=modell == "meteofrance_wave"), 1, "Grad, woher")}
            if len(felder) == 3:        # Hoehe, Periode und Richtung gelten nur gemeinsam
                da = np.all([np.isfinite(a) for a, _, _ in felder.values()], axis=0)
                felder = {k: (np.where(da, a, np.nan), q, e) for k, (a, q, e) in felder.items()}
            gruppen[r][name] = {"zeiten": [text(z) for _, z in plan], "felder": felder,
                                "meta": {"modell": modell, "laeufe": laeufe(plan)}}
        print(f"  {modell}: {len(plan)} Zeitschritte bis {text(plan[-1][1])}, {time.time() - t0:.0f} s", flush=True)
    return gruppen, ziel


def strompaket(sp, r, d, ab, stunden):
    bis = ab + dt.timedelta(hours=stunden)
    grund = "kein Copernicus-Zugang hinterlegt"
    if not d["strom"]:
        grund = "kein regionales Copernicus-Modell"
    elif strom.zugang():
        try:
            z = achsen(d, d.get("stromschritt", 0.05))
            ds, zeiten, u, v = strom.verbinde([lambda p=p: strom.hole(p, d, ab, bis) for p in d["strom"]], *z)
            return z, {"zeiten": zeiten, "meta": {"modell": ds[0], "ergaenzt": ds[1:], "quelle": "Copernicus Marine"},
                       "felder": {"u": (u * KN, 0.05, "kn"), "v": (v * KN, 0.05, "kn")}}
        except Exception as e:
            grund = f"Copernicus nicht erreichbar ({type(e).__name__})"
            traceback.print_exc()
    print(f"  {r}: {grund}, nutze Meteo-France SMOC (8 km)")
    modell, z = "meteofrance_currents", achsen(d, d.get("schritt", 0.1))
    g = meteofrance(*z)
    plan = sp.plan(modell, ab, bis)
    roh = sp.lies(modell, plan, ["ocean_u_current", "ocean_v_current"], {r: g})[r]
    # Dateiwerte in m/s; pruefen.py gleicht das mit der Punktabfrage ab.
    return z, {"zeiten": [text(t) for _, t in plan], "meta": {"modell": modell, "laeufe": laeufe(plan), "ersatz": grund},
               "felder": {k: (np.stack([g.rechne_knapp(x) for x in roh[f"ocean_{k}_current"]]) * KN, 0.05, "kn") for k in "uv"}}


def buendel(ziel, r):
    """Beide Beschreibungen in einer Datei: Die App sieht so nie Wetter und Strom aus verschiedenen Laeufen gemischt."""
    teile = {n: json.load(open(os.path.join(ziel, r, n + ".json"))) for n in ("wetter", "strom")}
    with open(os.path.join(ziel, r + ".json"), "w") as f:
        json.dump(teile, f, ensure_ascii=False, separators=(",", ":"))


def main():
    p = argparse.ArgumentParser()
    p.add_argument("--quelle", default="s3://openmeteo/data_spatial")
    p.add_argument("--ziel", default="daten")
    p.add_argument("--stunden", type=int, default=240)
    p.add_argument("--stromstunden", type=int, default=240)
    p.add_argument("--reviere", help="nur fuer Tests, z. B. kanaren,w-ostsee")
    p.add_argument("--jetzt", help="nur fuer Tests, z. B. 2026-12-28T09:00Z")
    a = p.parse_args()
    reviere = json.load(open(os.path.join(HIER, "reviere.json")))
    if a.reviere:
        reviere = {r: reviere[r] for r in a.reviere.split(",")}
    jetzt = dt.datetime.strptime(a.jetzt, "%Y-%m-%dT%H:%MZ").replace(tzinfo=UTC) if a.jetzt else dt.datetime.now(UTC)
    ab = jetzt.replace(minute=0, second=0, microsecond=0) - dt.timedelta(hours=3)
    sp, bericht, t0 = Speicher(a.quelle), [], time.time()
    gruppen, ziel = wetter(sp, reviere, ab, a.stunden)
    schlecht = [x for r in gruppen for g, e in gruppen[r].items() for x in spannen(r, g, e["felder"])]
    if schlecht:
        raise SystemExit("unplausibel: " + ", ".join(schlecht))

    def gitter(z):
        return {"sued": round(float(z[0][0]), 4), "west": round(float(z[1][0]), 4), "schritt": round(float(z[0][1] - z[0][0]), 4), "ny": len(z[0]), "nx": len(z[1])}
    for r, d in reviere.items():
        kopf = {"revier": r, "name": d["name"], "zeitzone": d["zeitzone"], "erzeugt": text(jetzt)}
        n = paket.schreibe(os.path.join(a.ziel, r), "wetter", dict(kopf, gitter={g: gitter(ziel[r]) for g in gruppen[r]}), gruppen[r])
        z, g = strompaket(sp, r, d, ab, a.stromstunden)
        if spannen(r, "strom", g["felder"]):
            raise SystemExit("Strom unplausibel")
        m = paket.schreibe(os.path.join(a.ziel, r), "strom", dict(kopf, gitter={"strom": gitter(z)}), {"strom": g})
        buendel(a.ziel, r)
        print(f"  {r} fertig nach {time.time() - t0:.0f} s, Speicher hoechstens {resource.getrusage(resource.RUSAGE_SELF).ru_maxrss / 1e6:.1f} GB", flush=True)
        bericht.append((r, n, m, g["meta"]["modell"], len(g["zeiten"])))
    e = gruppen[next(iter(gruppen))]
    with open(os.path.join(a.ziel, "stand.json"), "w") as f:
        json.dump({"erzeugt": text(jetzt), "modelle": {x["meta"]["modell"]: x["meta"]["laeufe"][0]["lauf"] for x in e.values()}}, f)
    print("\n| Revier | Wetter | Strom | Strommodell | Stromschritte |\n| --- | --- | --- | --- | --- |")
    for r, n, m, mo, s in bericht:
        print(f"| {r} | {n / 1e6:.2f} MB | {m / 1e6:.2f} MB | {mo} | {s} |")
    print(f"\nLaufzeit {time.time() - t0:.0f} s")


if __name__ == "__main__":
    sys.exit(main())
