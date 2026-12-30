"""Stroemung von Copernicus Marine. Die Zugangsdaten stehen nur in Umgebungsvariablen (GitHub-Secrets)."""
import os
import re
import traceback

import numpy as np


def zugang():
    return bool(os.environ.get("COPERNICUSMARINE_SERVICE_USERNAME") and os.environ.get("COPERNICUSMARINE_SERVICE_PASSWORD"))


def waehle(kennungen):
    """Stuendlicher Datensatz mit Gesamtstrom: kein detided, keine Tiefen-, Tages- oder Viertelstundendaten."""
    k = [d for d in kennungen if "PT1H" in d and "anfc" in d and "detided" not in d and "-3D" not in d]
    k.sort(key=lambda d: ("cur" not in d, "-2D" not in d, len(d), d))
    if not k:
        raise RuntimeError("kein passender stuendlicher Stromdatensatz: " + ", ".join(kennungen))
    return k[0]


def hole(produkt, r, ab, bis):
    import copernicusmarine as cm
    kat = cm.describe(product_id=produkt)
    kennungen = [d.dataset_id for p in kat.products for d in p.datasets]
    ds_id = waehle(kennungen)
    rand = 0.1
    ds = cm.open_dataset(dataset_id=ds_id, variables=["uo", "vo"], start_datetime=ab.replace(tzinfo=None), end_datetime=bis.replace(tzinfo=None),
                         minimum_latitude=r["sued"] - rand, maximum_latitude=r["nord"] + rand,
                         minimum_longitude=r["west"] - rand, maximum_longitude=r["ost"] + rand)
    if "depth" in ds.dims:
        ds = ds.isel(depth=int(np.argmin(np.abs(ds["depth"].values))))
    ds = ds.sortby("latitude").sortby("longitude").transpose("time", "latitude", "longitude")
    zeiten = [np.datetime_as_string(t, unit="m") + "Z" for t in ds["time"].values]
    return ds_id, zeiten, ds["latitude"].values.astype(float), ds["longitude"].values.astype(float), ds["uo"].values, ds["vo"].values


def verbinde(quellen, zlat, zlon):
    """Mehrere Modelle auf ein Zielgitter: Das erste gilt, wo es Wasser hat, die naechsten fuellen den Rest (Nord-/Ostsee)."""
    namen, zeiten, U, V = [], None, None, None
    for i, q in enumerate(quellen):
        try:
            n, z, la, lo, u, v = q()
        except Exception:
            if not i:
                raise
            traceback.print_exc()            # ohne das zweite Modell bleibt dessen Teil leer statt falsch
            continue
        u, v = mittle(la, lo, u, zlat, zlon), mittle(la, lo, v, zlat, zlon)
        namen.append(n)
        if zeiten is None:
            zeiten, U, V = z, u, v
            continue
        gem = [t for t in zeiten if t in set(z)]
        a, b = [zeiten.index(t) for t in gem], [z.index(t) for t in gem]
        fehlt = np.isnan(U[a])
        U, V, zeiten = np.where(fehlt, u[b], U[a]), np.where(fehlt, v[b], V[a]), gem
    return namen, zeiten, U, V


def mittle(lat, lon, feld, zlat, zlon):
    """Flaechenmittel auf ein groeberes Gitter. Weniger als halb Wasser: fehlt."""
    dy, dx = zlat[1] - zlat[0], zlon[1] - zlon[0]
    iy = np.floor((lat - zlat[0]) / dy + 0.5).astype(int)
    ix = np.floor((lon - zlon[0]) / dx + 0.5).astype(int)
    oy, ox = (iy >= 0) & (iy < len(zlat)), (ix >= 0) & (ix < len(zlon))
    ziel = (iy[oy][:, None] * len(zlon) + ix[ox][None, :]).ravel()
    n = len(zlat) * len(zlon)
    alle = np.bincount(ziel, minlength=n)
    aus = np.full((feld.shape[0], n), np.nan)
    for t in range(feld.shape[0]):
        w = feld[t][np.ix_(oy, ox)].ravel()
        gut = np.isfinite(w)
        zahl = np.bincount(ziel[gut], minlength=n)
        s = np.bincount(ziel[gut], w[gut], minlength=n)
        ok = (zahl > 0) & (2 * zahl >= alle)
        aus[t, ok] = s[ok] / zahl[ok]
    return aus.reshape(feld.shape[0], len(zlat), len(zlon))
