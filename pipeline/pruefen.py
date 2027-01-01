"""Vergleicht die Pakete mit der Punktabfrage von Open-Meteo: je Revier mindestens 20 Seepunkte.

Verglichen wird das Paket am Zielpunkt mit der API am selben Ort (naechster Modellpunkt). Zwischen den
Modellpunkten rechnet das Paket Zwischenwerte, daher sind kleine Abweichungen normal.
"""
import json
import sys
import time
import urllib.error
import urllib.parse
import urllib.request

import numpy as np

import paket
from gitter import uv_zu_richtung

WETTER, MEER = "https://api.open-meteo.com/v1/forecast", "https://marine-api.open-meteo.com/v1/marine"
N = 24


def hole(url, **q):
    for versuch in range(4):
        try:
            with urllib.request.urlopen(url + "?" + urllib.parse.urlencode(q, safe=","), timeout=60) as f:
                j = json.load(f)
            return j if isinstance(j, list) else [j]
        except urllib.error.HTTPError as e:
            if e.code != 429 or versuch == 3:
                raise RuntimeError(f"HTTP {e.code}: {e.read()[:300]!r}")
            time.sleep(65)
        except (urllib.error.URLError, TimeoutError, ConnectionError):      # abgerissene Verbindung
            if versuch == 3:
                raise
            time.sleep(15)


def drehung(a, b):
    return np.abs((a - b + 180) % 360 - 180)


def copernicus(r, kopf, w):
    """Paket gegen die Originalwerte (Uebersichten gegen deren Flaechenmittel): zufaellige Wasserpunkte des Copernicus-Gitters, jede dritte Stunde."""
    import copernicusmarine as cm
    e, g = kopf["gruppen"]["strom"], kopf["gitter"]["strom"]
    z = [np.datetime64(t[:-1]) for t in e["zeiten"]]
    nord, ost = g["sued"] + (g["ny"] - 1) * g["schritt"], g["west"] + (g["nx"] - 1) * g["schritt"]
    ds = cm.open_dataset(dataset_id=e["modell"], variables=["uo", "vo"], minimum_latitude=g["sued"], maximum_latitude=nord,
                         minimum_longitude=g["west"], maximum_longitude=ost, start_datetime=str(z[0]), end_datetime=str(z[-1]))
    if "depth" in ds.dims:
        ds = ds.isel(depth=int(np.argmin(np.abs(ds["depth"].values))))
    ds = ds.isel(time=slice(None, None, 3)).load()
    U, V = (ds[k].transpose("time", "latitude", "longitude").values * 1.943844 for k in ("uo", "vo"))
    iy, ix = np.nonzero(np.isfinite(U).all(0))
    k = np.random.default_rng(3).choice(len(iy), min(200, len(iy)), replace=False)
    iy, ix = iy[k], ix[k]
    j = np.round((ds["latitude"].values[iy] - g["sued"]) / g["schritt"]).astype(int)
    i = np.round((ds["longitude"].values[ix] - g["west"]) / g["schritt"]).astype(int)
    t = [z.index(np.datetime64(x, "m")) for x in ds["time"].values]
    u, v = w["u"][t][:, j, i], w["v"][t][:, j, i]
    uo, vo = U[:, iy, ix], V[:, iy, ix]
    if g["schritt"] > 0.1:                  # Uebersicht: Das Paket enthaelt Flaechenmittel, also mit dem Mittel derselben Flaeche vergleichen
        la, lo, s = ds["latitude"].values, ds["longitude"].values, g["schritt"]
        for n, (a, b) in enumerate(zip(j, i)):
            y, x = np.abs(la - g["sued"] - a * s) < s / 2, np.abs(lo - g["west"] - b * s) < s / 2
            uo[:, n], vo[:, n] = (np.nanmean(q[:, y][:, :, x], axis=(1, 2)) for q in (U, V))
    tempo = np.hypot(uo, vo)
    ri = np.where(tempo >= 0.3, drehung(uv_zu_richtung(u, v), uv_zu_richtung(uo, vo)), np.nan)
    aus, schlecht = [], 0
    for titel, d, grenze, einheit in (("Strom (Copernicus-Original)", np.abs(np.hypot(u, v) - tempo), 0.1, "kn"), ("Stromrichtung ab 0,3 kn (Original)", ri, 10, "Grad")):
        d = d[np.isfinite(d)]
        m = np.median(d) if d.size else np.nan
        ok = bool(m <= grenze)
        schlecht += not ok
        aus.append(f"| {r} | {titel} | {d.size} | {m:.2f} {einheit} | {np.percentile(d, 95) if d.size else np.nan:.2f} | {grenze} | {'ja' if ok else '**NEIN**'} |")
    return aus, schlecht


def vergleiche(ordner, r):
    zeilen, schlecht = [], 0
    kopf, werte = paket.lies(ordner, "wetter")
    skopf, swerte = paket.lies(ordner, "strom")
    kopf["gitter"].update(skopf["gitter"]); kopf["gruppen"].update(skopf["gruppen"]); werte.update(swerte)

    def gruppe(name, url, modell, abfrage, faelle, **mehr):
        nonlocal schlecht
        g, e, w = kopf["gitter"][name], kopf["gruppen"][name], werte[name]
        see = np.isfinite(werte["welle"]["hoehe"]).all(0) if name in ("wind", "welle") else np.isfinite(next(iter(w.values()))).all(0)
        # Nur Punkte, deren acht Nachbarn auch im Wasser liegen: Die Punktabfrage kennt an Land keine Werte.
        innen = np.zeros_like(see)
        innen[1:-1, 1:-1] = np.all([see[1 + a:see.shape[0] - 1 + a, 1 + b:see.shape[1] - 1 + b] for a in (-1, 0, 1) for b in (-1, 0, 1)], axis=0)
        iy, ix = np.nonzero(innen)
        wahl = np.random.default_rng(1).choice(len(iy), min(N, len(iy)), replace=False)
        iy, ix = iy[wahl], ix[wahl]
        la, lo = g["sued"] + iy * g["schritt"], g["west"] + ix * g["schritt"]
        antwort = hole(url, latitude=",".join(f"{x:.4f}" for x in la), longitude=",".join(f"{x:.4f}" for x in lo), models=modell,
                       hourly=abfrage, forecast_days=5, timezone="GMT", cell_selection="nearest", **mehr)
        soll = {v: [] for v in abfrage.split(",")}
        ist_idx = []
        for k, ant in enumerate(antwort):
            lage = {z + "Z": i for i, z in enumerate(ant["hourly"]["time"])}
            for t, z in enumerate(e["zeiten"]):
                if z in lage and t % 3 == 0:
                    ist_idx.append((t, iy[k], ix[k]))
                    for v in soll:
                        x = ant["hourly"][v][lage[z]]
                        soll[v].append(np.nan if x is None else x)
        idx = tuple(np.array(ist_idx).T)
        s = {v: np.array(x, float) for v, x in soll.items()}
        W = {f: a[idx] for f, a in w.items()}
        for titel, fkt, grenze, einheit in faelle:
            d = fkt(W, s)
            d = d[np.isfinite(d)]
            if not d.size:
                zeilen.append(f"| {r} | {titel} | 0 | – | – | – | keine Vergleichswerte |"); schlecht += 1
                continue
            m, p = np.median(d), np.percentile(d, 95)
            ok = m <= grenze
            schlecht += not ok
            zeilen.append(f"| {r} | {titel} | {d.size} | {m:.2f} {einheit} | {p:.2f} | {grenze} | {'ja' if ok else '**NEIN**'} |")

    ab5 = lambda d, s, g: np.where(s >= g, d, np.nan)
    gruppe("wind", WETTER, "ecmwf_ifs", "wind_speed_10m,wind_direction_10m,wind_gusts_10m,pressure_msl", [
        ("Wind", lambda w, s: np.abs(np.hypot(w["u"], w["v"]) - s["wind_speed_10m"]), 1, "kn"),
        ("Windrichtung ab 5 kn", lambda w, s: ab5(drehung(uv_zu_richtung(-w["u"], -w["v"]), s["wind_direction_10m"]), s["wind_speed_10m"], 5), 10, "Grad"),
        ("Boeen", lambda w, s: np.abs(w["boeen"] - s["wind_gusts_10m"]), 1.5, "kn"),
        ("Luftdruck", lambda w, s: np.abs(w["druck"] + 1000 - s["pressure_msl"]), 0.5, "hPa")], wind_speed_unit="kn")
    gruppe("welle", MEER, "ecmwf_wam", "wave_height,wave_direction,wave_peak_period", [
        ("Wellenhoehe", lambda w, s: np.abs(w["hoehe"] - s["wave_height"]), 0.1, "m"),
        ("Wellenrichtung", lambda w, s: ab5(drehung(w["richtung"], s["wave_direction"]), s["wave_height"], 0.3), 10, "Grad"),
        ("Peakperiode", lambda w, s: np.abs(w["periode"] - s["wave_peak_period"]), 0.5, "s")])
    gruppe("duenung", MEER, "meteofrance_wave", "swell_wave_height,swell_wave_direction,swell_wave_period", [
        ("Duenung Hoehe", lambda w, s: np.abs(w["hoehe"] - s["swell_wave_height"]), 0.1, "m"),
        ("Duenung Richtung", lambda w, s: ab5(drehung(w["richtung"], s["swell_wave_direction"]), s["swell_wave_height"], 0.2), 10, "Grad")])
    gruppe("temperatur", MEER, "meteofrance_currents", "sea_surface_temperature", [
        ("Wassertemperatur", lambda w, s: np.abs(w["wasser"] - s["sea_surface_temperature"]), 0.3, "Grad C")])
    if skopf["gruppen"]["strom"]["modell"] != "meteofrance_currents":
        z, n = copernicus(r, skopf, swerte["strom"])
        return zeilen + z, schlecht + n
    gruppe("strom", MEER, "meteofrance_currents", "ocean_current_velocity,ocean_current_direction", [
        ("Strom", lambda w, s: np.abs(np.hypot(w["u"], w["v"]) - s["ocean_current_velocity"] / 1.852), 0.1, "kn"),
        ("Stromrichtung ab 0,3 kn", lambda w, s: ab5(drehung(uv_zu_richtung(w["u"], w["v"]), s["ocean_current_direction"]), s["ocean_current_velocity"] / 1.852, 0.3), 15, "Grad")])
    return zeilen, schlecht


if __name__ == "__main__":
    import os
    wurzel, fehler = (sys.argv[1] if len(sys.argv) > 1 else "daten"), 0
    print("| Revier | Groesse | Werte | Abweichung (Median) | 95 % unter | Grenze Median | bestanden |\n| --- | --- | --- | --- | --- | --- | --- |")
    for r in sorted(d for d in os.listdir(wurzel) if os.path.isdir(os.path.join(wurzel, d))):
        try:
            z, s = vergleiche(os.path.join(wurzel, r), r)
        except Exception as e:
            z, s = [f"| {r} | abgebrochen: {type(e).__name__} {str(e)[:300]} | | | | | **NEIN** |"], 1
        print("\n".join(z)); fehler += s
    print(f"\n{'Alles bestanden' if not fehler else str(fehler) + ' Pruefungen nicht bestanden'}")
    sys.exit(1 if fehler else 0)
