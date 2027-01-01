"""Schneidet die OSM-Landflaechen je Revier aus und vereinfacht sie in zwei Stufen.

Quelle: osmdata.openstreetmap.de, land-polygons-split-4326 (ODbL, (c) OpenStreetMap-Mitwirkende).
Ausgabe: {"fein": [...], "grob": [...]}; je Ring ganze Zahlen in 1e-4 Grad: lon0, lat0, dlon, dlat, ...
"""
import json
import os
import sys

import geopandas as gpd
import numpy as np
import shapely
from shapely import get_parts
from shapely.geometry import Polygon, box

HIER = os.path.dirname(os.path.abspath(__file__))
RAND = 0.8
# Toleranz in m, kleinste Insel in km2. Westliche Ostsee und Kanaren wie in der ersten Fassung, Uebersichten groeber.
STUFEN = {"fein": (90, 0.02), "grob": (500, 1)}
GENAU = {"fein": (55, 0.004), "grob": (450, 0.6)}
UEBERSICHT = {"fein": (500, 1), "grob": (1500, 6)}


def ringe(geom, tol, mind, k):
    aus = []
    for p in get_parts(geom.simplify(tol / 111000, preserve_topology=True)):
        if p.geom_type != "Polygon":
            continue
        for i, r in enumerate([p.exterior, *p.interiors]):
            if Polygon(r).area * k * 111.2 ** 2 < mind:
                continue
            q = np.round(np.asarray(r.coords)[:, :2] * 1e4).astype(int)
            q = q[np.r_[True, np.any(np.diff(q, axis=0) != 0, axis=1)]]
            if len(q) > 3:
                aus.append(np.vstack([q[:1], np.diff(q, axis=0)]).ravel().tolist())
    return aus


def main(shp, ziel):
    os.makedirs(ziel, exist_ok=True)
    for r, d in json.load(open(os.path.join(HIER, "..", "pipeline", "reviere.json"))).items():
        genau = r in ("kanaren", "w-ostsee")
        stufen, RAND_ = (GENAU, 1.5) if genau else (UEBERSICHT, 1.5) if "schritt" in d else (STUFEN, RAND)
        b = (d["west"] - RAND_, d["sued"] - RAND_, d["ost"] + RAND_, d["nord"] + RAND_)
        if os.path.exists(os.path.join(HIER, "..", "docs", "land", r + ".json")):
            continue                        # schon in docs/land; zum Neubauen die Datei dort loeschen
        k = np.cos(np.radians((d["sued"] + d["nord"]) / 2))
        tol, mind = stufen["fein"]
        g = []
        # Streifenweise lesen und vorab vereinfachen, sonst reicht der Speicher fuer die Schaeren nicht.
        for w in np.arange(b[0], b[2], 2):
            q = gpd.read_file(shp, bbox=(w, b[1], min(w + 2, b[2]), b[3]), columns=[]).geometry.values
            q = q.simplify(tol / 4 / 111000)
            # Die Quelle ist in Kacheln zerlegt: leicht ueberlappen lassen, damit keine Naehte bleiben
            q = shapely.buffer(q[shapely.area(q) * k * 111.2 ** 2 > mind / 10], tol / 8 / 111000, join_style="mitre")
            g.append(shapely.union_all(shapely.intersection(q, box(w, b[1], min(w + 2, b[2]) + 1e-6, b[3]))))
        land = shapely.union_all(g)
        out = {s: ringe(land, t, m, k) for s, (t, m) in stufen.items()}
        p = os.path.join(ziel, r + ".json")
        json.dump(out, open(p, "w"), separators=(",", ":"))
        print(r, {s: (len(v), sum(map(len, v)) // 2) for s, v in out.items()}, f"{os.path.getsize(p) / 1e6:.2f} MB", flush=True)


if __name__ == "__main__":
    main(*sys.argv[1:])
