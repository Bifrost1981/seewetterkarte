"""Ausschneiden und Umrechnen der Modellgitter auf ein regelmaessiges Zielgitter.

Alle Verfahren lassen fehlende Werte (Land) fehlen: Ein Zielpunkt bekommt nur dann einen Wert,
wenn der naechste Modellpunkt gueltig ist. Es wird nie ueber Land gezogen.
"""
import numpy as np


def achsen(r, schritt):
    ny = int(round((r["nord"] - r["sued"]) / schritt)) + 1
    nx = int(round((r["ost"] - r["west"]) / schritt)) + 1
    return r["sued"] + np.arange(ny) * schritt, r["west"] + np.arange(nx) * schritt


def _mische(werte, gew):
    """werte, gew: (..., 4, n). Gewichtetes Mittel der gueltigen Nachbarn."""
    gut = np.isfinite(werte)
    g = np.where(gut, gew, 0.0)
    summe = g.sum(-2)
    with np.errstate(invalid="ignore", divide="ignore"):
        m = np.where(gut, werte, 0.0).__mul__(g).sum(-2) / summe
    naechster = np.argmax(gew, axis=-2)
    nah = np.take_along_axis(gut, np.broadcast_to(naechster[..., None, :], gut.shape[:-2] + (1, gut.shape[-1])), -2)[..., 0, :]
    return np.where(nah & (summe > 0), m, np.nan)


class _Knapp:
    """Behaelt vom gelesenen Ausschnitt nur die benoetigten Punkte. Beim Gauss-Gitter ist der Ausschnitt ein Band
    rund um die Erde; ohne das reicht der Speicher fuer viele Reviere nicht."""

    def _merke(self):
        self.noetig, inv = np.unique(self.idx, return_inverse=True)
        self.kidx = inv.reshape(self.idx.shape)

    def knapp(self, roh):
        return np.asarray(roh, np.float32).ravel()[self.noetig]

    def rechne_knapp(self, k):
        return _mische(np.asarray(k, float)[self.kidx], self.gew).reshape(self.zielform)


class GaussGitter(_Knapp):
    """Reduziertes Gauss-Gitter O1280 (ECMWF IFS und WAM), flach gespeichert von Nord nach Sued."""
    N = 1280
    PUNKTE = 4 * N * (N + 9)
    form = (1, PUNKTE)
    DY = 180.0 / (2 * N + 0.5)

    @classmethod
    def nx(cls, y):
        return 20 + 4 * y if y < cls.N else 20 + 4 * (2 * cls.N - y - 1)

    @classmethod
    def anfang(cls, y):
        if y <= cls.N:
            return 2 * y * y + 18 * y
        z = 2 * cls.N - y
        return cls.PUNKTE - (2 * z * z + 18 * z)

    @classmethod
    def breite(cls, y):
        return (cls.N - y - 1) * cls.DY + cls.DY / 2

    def __init__(self, lat, lon):
        self.zielform = (len(lat), len(lon))
        y0 = max(0, int(np.floor((self.N - 1) - (lat.max() - self.DY / 2) / self.DY)) - 1)
        y1 = min(2 * self.N - 1, int(np.ceil((self.N - 1) - (lat.min() - self.DY / 2) / self.DY)) + 1)
        self.von, self.bis = self.anfang(y0), self.anfang(y1 + 1)
        self.schnitt = (slice(0, 1), slice(self.von, self.bis))
        LA, LO = np.meshgrid(lat, lon, indexing="ij")
        LA, LO = LA.ravel(), LO.ravel()
        fy = (self.N - 1) - (LA - self.DY / 2) / self.DY
        oben = np.floor(fy).astype(int)
        ty = fy - oben
        idx, gew = [], []
        for zeile, wy in ((oben, 1 - ty), (oben + 1, ty)):
            nx = np.where(zeile < self.N, 20 + 4 * zeile, 20 + 4 * (2 * self.N - zeile - 1))
            start = np.array([self.anfang(int(z)) for z in np.unique(zeile)])[np.searchsorted(np.unique(zeile), zeile)]
            fx = (LO % 360.0) / (360.0 / nx)
            x = np.floor(fx).astype(int)
            tx = fx - x
            idx += [start + x % nx, start + (x + 1) % nx]
            gew += [wy * (1 - tx), wy * tx]
        self.idx = np.stack(idx) - self.von
        self.gew = np.stack(gew)
        assert self.idx.min() >= 0 and self.idx.max() < self.bis - self.von
        self._merke()

    def rechne(self, roh):
        return _mische(np.asarray(roh, float).ravel()[self.idx], self.gew).reshape(self.zielform)

    def punkt(self, i):
        """Breite und Laenge des i-ten Werts im Ausschnitt."""
        g = self.von + int(i)
        y = next(y for y in range(int((self.von / 2) ** 0.5) - 20 if self.von < self.PUNKTE / 2 else self.N, 2 * self.N)
                 if self.anfang(y) <= g < self.anfang(y + 1))
        lo = (g - self.anfang(y)) * 360.0 / self.nx(y)
        return self.breite(y), lo - 360 if lo >= 180 else lo


class RegelGitter(_Knapp):
    """Regelmaessiges Gitter, von Sued nach Nord. Beliebig viele fuehrende Achsen in rechne()."""

    def __init__(self, lat, lon, lat0, lon0, dy, dx, ny, nx):
        self.form, self.zielform = (ny, nx), (len(lat), len(lon))
        fy, fx = (lat - lat0) / dy, (lon - lon0) / dx
        y0, y1 = int(np.floor(fy.min())), int(np.floor(fy.max())) + 1
        x0, x1 = int(np.floor(fx.min())), int(np.floor(fx.max())) + 1
        if y0 < 0 or x0 < 0 or y1 >= ny + 1 or x1 >= nx + 1:
            raise ValueError("Revier liegt nicht ganz im Modellgebiet")
        y1, x1 = min(y1, ny - 1), min(x1, nx - 1)
        self.schnitt = (slice(y0, y1 + 1), slice(x0, x1 + 1))
        self.lats, self.lons = lat0 + np.arange(y0, y1 + 1) * dy, lon0 + np.arange(x0, x1 + 1) * dx
        h, b = y1 - y0 + 1, x1 - x0 + 1
        FY, FX = (a.ravel() for a in np.meshgrid(fy - y0, fx - x0, indexing="ij"))
        iy, ix = np.floor(FY).astype(int), np.floor(FX).astype(int)
        ty, tx = FY - iy, FX - ix
        iy2, ix2 = np.minimum(iy + 1, h - 1), np.minimum(ix + 1, b - 1)
        self.idx = np.stack([iy * b + ix, iy * b + ix2, iy2 * b + ix, iy2 * b + ix2])
        self.gew = np.stack([(1 - ty) * (1 - tx), (1 - ty) * tx, ty * (1 - tx), ty * tx])
        self._merke()

    def rechne(self, roh):
        a = np.asarray(roh, float)
        a = a.reshape(a.shape[:-2] + (-1,))
        return _mische(a[..., self.idx], self.gew).reshape(a.shape[:-1] + self.zielform)

    def punkt(self, i):
        b = len(self.lons)
        return float(self.lats[int(i) // b]), float(self.lons[int(i) % b])


def meteofrance(lat, lon):
    """MFWAM, SMOC und Wassertemperatur: 1/12 Grad, Zellmitten um 1/24 Grad versetzt."""
    return RegelGitter(lat, lon, -80 + 1 / 24, -180 + 1 / 24, 1 / 12, 1 / 12, 2041, 4320)


def richtung_zu_uv(grad):
    r = np.radians(grad)
    return np.sin(r), np.cos(r)


def uv_zu_richtung(u, v):
    return np.degrees(np.arctan2(u, v)) % 360
