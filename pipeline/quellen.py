"""Lesen der .om-Dateien aus dem offenen Speicher von Open-Meteo (oder einem Testordner)."""
import datetime as dt
import json
import time
from concurrent.futures import ThreadPoolExecutor

import fsspec
import numpy as np
from omfiles import OmFileReader

UTC = dt.timezone.utc


def zeit(s):
    return dt.datetime.strptime(s, "%Y-%m-%dT%H:%MZ").replace(tzinfo=UTC)


def text(t):
    return t.strftime("%Y-%m-%dT%H:%MZ")


class Bloecke(fsspec.AbstractFileSystem):
    """Fasst die vielen 4-kB-Zugriffe des Lesepakets je Datei zu Bloecken zusammen (sonst rund 370 Abrufe je Datei)."""
    cachable = False

    def __init__(self, fs, pfad, block=1 << 18):
        super().__init__()
        self.innen, self.pfad, self.block, self.lager, self.abrufe = fs, pfad, block, {}, 0
        self.groesse = fs.info(pfad)["size"]

    def info(self, path, **kw):
        return {"name": path, "size": self.groesse, "type": "file"}

    def cat_file(self, path, start=None, end=None, **kw):
        start, end = start or 0, self.groesse if end is None else min(end, self.groesse)
        if start < 0:
            start += self.groesse
        b0, b1 = start // self.block, max(start, end - 1) // self.block
        i = b0
        while i <= b1:                       # fehlende Bloecke am Stueck holen
            if i in self.lager:
                i += 1
                continue
            j = i
            while j < b1 and j + 1 not in self.lager:
                j += 1
            roh = self.innen.cat_file(self.pfad, start=i * self.block, end=min((j + 1) * self.block, self.groesse))
            self.abrufe += 1
            for k in range(i, j + 1):
                self.lager[k] = roh[(k - i) * self.block:(k - i + 1) * self.block]
            i = j + 1
        ganz = b"".join(self.lager[k] for k in range(b0, b1 + 1))
        return ganz[start - b0 * self.block:end - b0 * self.block]


class Speicher:
    def __init__(self, wurzel="s3://openmeteo/data_spatial", parallel=24):
        self.wurzel, self.parallel = wurzel.rstrip("/"), parallel
        self.fern = wurzel.startswith("s3://")
        self.fs = fsspec.filesystem("s3", anon=True, client_kwargs={"region_name": "us-west-2"},
                                       config_kwargs={"max_pool_connections": 48, "connect_timeout": 15, "read_timeout": 30}) if self.fern else fsspec.filesystem("file")

    def latest(self, modell):
        with self.fs.open(f"{self.wurzel}/{modell}/latest.json") as f:
            j = json.loads(f.read())
        if not j.get("completed"):
            raise RuntimeError(f"{modell}: Lauf nicht vollstaendig")
        return dt.datetime.fromisoformat(j["reference_time"].replace("Z", "+00:00")), [zeit(z) for z in j["valid_times"]]

    def laufpfad(self, modell, lauf):
        return f"{self.wurzel}/{modell}/{lauf:%Y/%m/%d/%H%M}Z"

    def zeiten(self, modell, lauf):
        self.fs.invalidate_cache()
        n = [p.rsplit("/", 1)[-1][:-3] for p in self.fs.ls(self.laufpfad(modell, lauf), detail=False) if p.endswith(".om")]
        return sorted(dt.datetime.strptime(x, "%Y-%m-%dT%H%M").replace(tzinfo=UTC) for x in n)

    def plan(self, modell, ab, bis):
        """Neuester Lauf; reicht er nicht bis `bis`, der Rest aus dem letzten langen Lauf (0 oder 12 UTC)."""
        lauf, zeiten = self.latest(modell)
        p = [(lauf, z) for z in zeiten if ab <= z <= bis]
        if modell.startswith("ecmwf") and lauf.hour in (6, 18) and zeiten[-1] < bis:
            lang = lauf - dt.timedelta(hours=6)
            try:
                p += [(lang, z) for z in self.zeiten(modell, lang) if zeiten[-1] < z <= bis]
            except FileNotFoundError:
                print(f"  {modell}: langer Lauf {text(lang)} fehlt, Zeitraum bleibt kurz")
        return p

    def lies(self, modell, plan, variablen, gitter):
        """gitter: {revier: Gitter}. Ergebnis {revier: {variable: roh[zeit, ...]}} im Ausschnitt des Modells."""
        def eine(auftrag):
            lauf, z = auftrag
            pfad = f"{self.laufpfad(modell, lauf)}/{z:%Y-%m-%dT%H%M}.om"
            for versuch in range(3):
                try:
                    fs = Bloecke(self.fs, pfad)
                    with OmFileReader.from_fsspec(fs, pfad) as wurzel:
                        aus = {}
                        for v in variablen:
                            kind = wurzel.get_child_by_name(v)
                            for r, g in gitter.items():
                                if tuple(kind.shape) != tuple(g.form):
                                    raise ValueError(f"{modell}/{v}: Gitter {kind.shape} statt {g.form}")
                                aus[r, v] = np.asarray(kind.read_array(g.schnitt), np.float32)
                        return aus
                except ValueError:
                    raise
                except Exception:
                    if versuch == 2:
                        raise
                    time.sleep(2 * (versuch + 1))
        with ThreadPoolExecutor(self.parallel) as ex:
            teile = list(ex.map(eine, plan))
        return {r: {v: np.stack([t[r, v] for t in teile]) for v in variablen} for r in gitter}
