"""Kunstdaten mit bekannter Loesung in echten .om-Dateien, gleiche Ordnerstruktur wie der Speicher."""
import datetime as dt
import json
import os
import subprocess
import sys

import numpy as np
import pytest

HIER = os.path.dirname(os.path.abspath(__file__))
PIPE = os.path.join(HIER, "..", "pipeline")
sys.path.insert(0, PIPE)
import paket  # noqa: E402
import strom  # noqa: E402
from gitter import GaussGitter as G, RegelGitter, meteofrance, uv_zu_richtung  # noqa: E402
from omfiles import OmFileWriter  # noqa: E402
from omfiles.grids.gaussian import GaussianGrid  # noqa: E402

UTC = dt.timezone.utc
T0 = dt.datetime(2026, 12, 28, 6, tzinfo=UTC)
KN = 1.943844


def u_(la, lo, h): return 6 * np.sin(np.radians(la * 4)) + 0.02 * h
def v_(la, lo, h): return -5 * np.cos(np.radians(lo * 5)) + 1
def hs_(la, lo, h): return 1.5 + 0.02 * la + 0.005 * h
def woher_(la, lo): return (350 + 1.5 * (lo % 20)) % 360          # laeuft durch Nord
def land(la, lo): return ((la - 28.3) ** 2 + (lo + 16.6) ** 2 < 0.16) | ((la - 55.5) ** 2 + (lo - 11.7) ** 2 < 0.25)


def gausspunkte():
    la, lo = [], []
    for y in range(2 * G.N):
        n = G.nx(y)
        la.append(np.full(n, G.breite(y))); lo.append(np.arange(n) * 360.0 / n)
    lo = np.concatenate(lo)
    return np.concatenate(la), np.where(lo >= 180, lo - 360, lo)


def schreibe(pfad, felder, chunks):
    os.makedirs(os.path.dirname(pfad), exist_ok=True)
    w = OmFileWriter(pfad)
    kinder = [w.write_array(a.astype(np.float32), chunks, scale_factor=100.0, name=n) for n, a in felder.items()]
    w.close(w.write_group("", kinder) if hasattr(w, "write_group") else w.write_scalar(0, "", kinder))


@pytest.fixture(scope="session")
def ergebnis(tmp_path_factory):
    wurzel = str(tmp_path_factory.mktemp("om"))
    GLA, GLO = gausspunkte()
    RLA, RLO = np.meshgrid(-80 + 1 / 24 + np.arange(2041) / 12, -180 + 1 / 24 + np.arange(4320) / 12, indexing="ij")
    kurz, lang = [0, 1, 2, 3, 6], [0, 6, 9, 12, 15, 18]

    def lauf(modell, start, stunden, fkt, chunks, latest=True):
        for h in stunden:
            z = start + dt.timedelta(hours=h)
            schreibe(f"{wurzel}/{modell}/{start:%Y/%m/%d/%H%M}Z/{z:%Y-%m-%dT%H%M}.om", fkt((z - T0).total_seconds() / 3600), chunks)
        if latest:
            json.dump({"completed": True, "reference_time": f"{start:%Y-%m-%dT%H:%M:%SZ}",
                       "valid_times": [f"{start + dt.timedelta(hours=h):%Y-%m-%dT%H:%MZ}" for h in stunden]}, open(f"{wurzel}/{modell}/latest.json", "w"))

    e = lambda a: a[None, :]
    see = lambda a, la, lo: np.where(land(la, lo), np.nan, a)
    ifs = lambda h: {"wind_u_component_10m": e(u_(GLA, GLO, h)), "wind_v_component_10m": e(v_(GLA, GLO, h)),
                     "wind_gusts_10m": e(12 + 0 * GLA), "pressure_msl": e(101300 + 10 * GLA)}
    wam = lambda h: {"wave_height": e(see(hs_(GLA, GLO, h), GLA, GLO)), "wave_peak_period": e(see(8 + 0 * GLA, GLA, GLO)),
                     "wave_direction": e(see(woher_(GLA, GLO), GLA, GLO))}
    # MFWAM speichert die Richtung, in die die Duenung laeuft
    mfw = lambda h: {"swell_wave_height": see(hs_(RLA, RLO, h), RLA, RLO), "swell_wave_period": see(11 + 0 * RLA, RLA, RLO),
                     "swell_wave_direction": see((woher_(RLA, RLO) + 180) % 360, RLA, RLO)}
    sst = lambda h: {"sea_surface_temperature": see(RLA / 2, RLA, RLO)}
    cur = lambda h: {"ocean_u_current": see(0.5 + 0 * RLA, RLA, RLO), "ocean_v_current": see(-0.25 + 0 * RLA, RLA, RLO)}
    for m, f in (("ecmwf_ifs", ifs), ("ecmwf_wam", wam)):
        lauf(m, T0, kurz, f, [1, 4096])
        lauf(m, T0 - dt.timedelta(hours=6), lang, f, [1, 4096], latest=False)
    lauf("meteofrance_wave", T0, [0, 3, 6], mfw, [32, 32])
    lauf("meteofrance_sea_surface_temperature", T0, [0, 6], sst, [32, 32])
    lauf("meteofrance_currents", T0, [0, 1, 2], cur, [32, 32])
    ziel = str(tmp_path_factory.mktemp("daten"))
    env = {k: v for k, v in os.environ.items() if not k.startswith("COPERNICUS")}
    p = subprocess.run([sys.executable, os.path.join(PIPE, "bauen.py"), "--quelle", wurzel, "--ziel", ziel, "--jetzt", "2026-12-28T09:00Z",
                        "--reviere", "kanaren,w-ostsee,skagerrak", "--stunden", "15", "--stromstunden", "12"], capture_output=True, text=True, env=env)
    assert p.returncode == 0, p.stdout + p.stderr
    return ziel


def test_gaussgitter_wie_anbieter():
    g = GaussianGrid('Reduced Gaussian Grid O1280', (1, G.PUNKTE))
    for i in (0, 19, 20, 5_000_00, G.PUNKTE // 2 - 1, G.PUNKTE // 2, 4_000_000, G.PUNKTE - 1):
        y, x, n = g._get_pos(i)
        la, lo = g._get_coordinates_from_gridpoint(i)
        assert G.anfang(y) + x == i and G.nx(y) == n and abs(G.breite(y) - la) < 1e-9


@pytest.mark.parametrize("r", ["kanaren", "w-ostsee"])
def test_werte_lage_richtung(ergebnis, r):
    kopf, w = paket.lies(f"{ergebnis}/{r}", "wetter")
    g = kopf["gitter"]["wind"]
    LA, LO = np.meshgrid(g["sued"] + np.arange(g["ny"]) * g["schritt"], g["west"] + np.arange(g["nx"]) * g["schritt"], indexing="ij")
    for t, z in enumerate(kopf["gruppen"]["wind"]["zeiten"]):
        h = (dt.datetime.strptime(z, "%Y-%m-%dT%H:%MZ").replace(tzinfo=UTC) - T0).total_seconds() / 3600
        assert np.abs(w["wind"]["u"][t] - u_(LA, LO, h) * KN).max() < 0.08
        assert np.abs(w["wind"]["v"][t] - v_(LA, LO, h) * KN).max() < 0.08
        d = np.abs(w["welle"]["hoehe"][t] - hs_(LA, LO, h))
        assert np.nanmax(d) < 0.04
    soll = woher_(LA, LO)
    for name in ("welle", "duenung"):                       # beide muessen nach der Umrechnung "woher" sein
        d = np.abs((w[name]["richtung"][0] - soll + 180) % 360 - 180)
        assert np.nanmax(np.where(land(LA, LO), np.nan, d)) < 2, name
    assert np.nanmax(np.abs(w["temperatur"]["wasser"][0] - LA / 2)) < 0.08


def test_land_bleibt_leer(ergebnis):
    for r, la, lo in (("kanaren", 28.3, -16.6), ("w-ostsee", 55.5, 11.7)):
        kopf, w = paket.lies(f"{ergebnis}/{r}", "wetter")
        g = kopf["gitter"]["welle"]
        i, j = round((la - g["sued"]) / g["schritt"]), round((lo - g["west"]) / g["schritt"])
        assert np.isnan(w["welle"]["hoehe"][:, i, j]).all() and np.isfinite(w["wind"]["u"][:, i, j]).all()
        assert 0.02 < 1 - np.isfinite(w["duenung"]["hoehe"]).mean() < 0.25 or r == "kanaren"


def test_naht_zwischen_laeufen(ergebnis):
    kopf, _ = paket.lies(f"{ergebnis}/kanaren", "wetter")
    e = kopf["gruppen"]["wind"]
    assert e["zeiten"] == sorted(set(e["zeiten"])) and e["zeiten"][0] == "2026-12-28T06:00Z"
    assert e["laeufe"] == [{"lauf": "2026-12-28T06:00Z", "ab": "2026-12-28T06:00Z"}, {"lauf": "2026-12-28T00:00Z", "ab": "2026-12-28T15:00Z"}]


def test_strom_setzt_nach(ergebnis):
    kopf, w = paket.lies(f"{ergebnis}/w-ostsee", "strom")
    s = w["strom"]
    assert kopf["gruppen"]["strom"]["ersatz"].startswith("kein Copernicus")
    assert abs(np.nanmedian(uv_zu_richtung(s["u"], s["v"])) - 116.6) < 1.5      # 0,5 nach Ost, 0,25 nach Sued
    assert abs(np.nanmedian(np.hypot(s["u"], s["v"])) - 0.559 * KN) < 0.05


def test_richtung_vier_quadranten():
    for u, v, soll in ((1, 1, 45), (1, -1, 135), (-1, -1, 225), (-1, 1, 315)):
        assert abs(uv_zu_richtung(u, v) - soll) < 1e-9


def test_paket_rundreise(tmp_path):
    a = np.random.default_rng(0).normal(0, 20, (5, 4, 3)); a[2, 1, 1] = np.nan; a[:, 0, 0] = np.nan
    z = [f"2026-01-01T0{i}:00Z" for i in range(5)]
    paket.schreibe(str(tmp_path), "x", {"gitter": {"g": {"ny": 4, "nx": 3}}}, {"g": {"zeiten": z, "meta": {}, "felder": {"a": (a, 0.1, "")}}})
    b = paket.lies(str(tmp_path), "x")[1]["g"]["a"]
    assert (np.isnan(a) == np.isnan(b)).all() and np.nanmax(np.abs(a - b)) <= 0.0501


def test_strom_mittelung_und_auswahl():
    la, lo = np.arange(0, 1, 0.0125), np.arange(0, 1, 0.0125)
    f = np.ones((1, len(la), len(lo))); f[:, :, lo < 0.5] = np.nan
    m = strom.mittle(la, lo, f, np.arange(0.1, 0.9, 0.05), np.arange(0.1, 0.9, 0.05))
    assert np.isnan(m[0, 5, 0]) and m[0, 5, -1] == 1
    assert strom.waehle(["cmems_mod_ibi_phy_anfc_0.027deg-2D_PT15M-i", "cmems_mod_ibi_phy_anfc_0.027deg-3D_PT1H-m", "cmems_mod_ibi_phy_anfc_0.027deg-2D_PT1H-m",
                         "cmems_mod_ibi_phy-cur_anfc_detided-0.027deg_P1D-m"]) == "cmems_mod_ibi_phy_anfc_0.027deg-2D_PT1H-m"


def test_revier_ausserhalb_bricht_ab():
    with pytest.raises(ValueError):
        RegelGitter(np.arange(20, 25, 0.1), np.arange(0, 5, 0.1), 30, -10, 0.1, 0.1, 100, 300)


@pytest.mark.parametrize("verdreht", [False, True])
def test_vergleich_meldet_verdrehte_richtung(ergebnis, monkeypatch, verdreht):
    """Nachgebaute Punktabfrage aus der bekannten Loesung; einmal mit absichtlich verdrehter Duenung."""
    import pruefen

    def hole(url, latitude, longitude, models, **q):
        aus = []
        for la, lo in zip(map(float, latitude.split(",")), map(float, longitude.split(","))):
            zeiten = [T0 + dt.timedelta(hours=h) for h in range(13)]
            st = [(z - T0).total_seconds() / 3600 for z in zeiten]
            u, v = np.array([u_(la, lo, h) for h in st]), np.array([v_(la, lo, h) for h in st])
            alle = {"wind_speed_10m": np.hypot(u, v) * KN, "wind_direction_10m": uv_zu_richtung(-u, -v), "wind_gusts_10m": np.full(13, 12 * KN),
                    "pressure_msl": np.full(13, 1013 + 0.1 * la), "wave_height": [hs_(la, lo, h) for h in st], "wave_direction": np.full(13, woher_(la, lo)),
                    "wave_peak_period": np.full(13, 8), "swell_wave_height": [hs_(la, lo, h) for h in st], "swell_wave_period": np.full(13, 11),
                    "swell_wave_direction": np.full(13, (woher_(la, lo) + 180 * verdreht) % 360), "sea_surface_temperature": np.full(13, la / 2),
                    "ocean_current_velocity": np.full(13, np.hypot(.5, .25) * 3.6), "ocean_current_direction": np.full(13, 116.57)}
            aus.append({"hourly": {"time": [f"{z:%Y-%m-%dT%H:%M}" for z in zeiten], **{k: list(alle[k]) for k in q["hourly"].split(",")}}})
        return aus
    monkeypatch.setattr(pruefen, "hole", hole)
    zeilen, schlecht = pruefen.vergleiche(f"{ergebnis}/w-ostsee", "w-ostsee")
    assert schlecht == (1 if verdreht else 0), "\n".join(zeilen)
    assert len(zeilen) == 12


def test_buendel_und_stand(ergebnis):
    b = json.load(open(f"{ergebnis}/kanaren.json"))
    assert set(b) == {"wetter", "strom"} and all(os.path.exists(f"{ergebnis}/kanaren/{b[n]['datei']}") for n in b)
    assert json.load(open(f"{ergebnis}/stand.json"))["modelle"]["ecmwf_ifs"] == "2026-12-28T06:00Z"


def test_abnahme(ergebnis, tmp_path, monkeypatch):
    import shutil
    import abnahme
    neu = str(tmp_path / "neu"); shutil.copytree(ergebnis, neu)
    with pytest.raises(SystemExit, match="Zeitachse"):          # Testdaten reichen nur 12 h
        abnahme.pruefe(neu)
    monkeypatch.setattr(abnahme, "MINDESTENS", dict.fromkeys(abnahme.MINDESTENS, 1))
    alt = str(tmp_path / "alt"); shutil.copytree(ergebnis, alt)
    b = json.load(open(f"{alt}/kanaren.json")); alte = b["wetter"]["datei"]; b["wetter"]["datei"] = "wetter-alt.bin.gz"
    os.rename(f"{alt}/kanaren/{alte}", f"{alt}/kanaren/wetter-alt.bin.gz"); json.dump(b, open(f"{alt}/kanaren.json", "w"))
    abnahme.pruefe(neu, alt)
    assert os.path.exists(f"{neu}/kanaren/wetter-alt.bin.gz")   # vorige Datei bleibt eine Runde erreichbar
    s = json.load(open(f"{alt}/stand.json")); s["modelle"]["ecmwf_ifs"] = "2026-12-28T12:00Z"; json.dump(s, open(f"{alt}/stand.json", "w"))
    with pytest.raises(SystemExit, match="aelter"):
        abnahme.pruefe(neu, alt)


def test_wann_gebaut_wird():
    import neu
    t = lambda h: dt.datetime(2026, 12, 30, tzinfo=UTC) + dt.timedelta(hours=h)
    s = {"erzeugt": "2026-12-30T08:00Z", "modelle": {"ecmwf_ifs": "2026-12-30T00:00Z", "ecmwf_wam": "2026-12-30T00:00Z", "meteofrance_wave": "2026-12-30T00:00Z"}}
    e = lambda i, w, m, j: neu.entscheide(s, {"ecmwf_ifs": i and t(i - 1), "ecmwf_wam": w and t(w - 1), "meteofrance_wave": m and t(m - 1)}, t(j))[0]
    assert neu.entscheide(None, {}, t(0))[0]
    l = dict.fromkeys(neu.MODELLE, t(6))
    assert not neu.entscheide(s, l, t(12), 10)[0] and neu.entscheide(s, l, t(19), 10)[0]
    assert not e(1, 1, 1, 20)            # nichts Neues
    assert e(7, 7, 1, 9)                 # beide ECMWF-Teile neu
    assert not e(7, 1, 1, 9)             # Welle fehlt noch
    assert e(7, 1, 1, 15)                # zu lange gewartet
    assert not e(None, None, 1, 20)      # Quelle weg oder Lauf unvollstaendig


def test_zwei_strommodelle():
    z = ["a", "b", "c"]; la = np.arange(0, 1.001, 0.02); lo = np.arange(0, 1.001, 0.02); f = np.ones((3, len(la), len(lo)))
    west = f.copy(); west[:, :, lo > 0.5] = np.nan
    ziel = np.arange(0.1, 0.95, 0.1), np.arange(0.1, 0.95, 0.1)
    n, t, u, v = strom.verbinde([lambda: ("A", z, la, lo, west, west * 2), lambda: ("B", ["b", "c", "d"], la, lo, f * 7, f * 8)], *ziel)
    assert n == ["A", "B"] and t == ["b", "c"] and np.allclose(u[0, :, 0], 1) and np.allclose(u[0, :, -1], 7) and np.allclose(v[0, :, -1], 8)
    def weg(): raise OSError("weg")
    n, t, u, v = strom.verbinde([lambda: ("A", z, la, lo, west, west), weg], *ziel)
    assert n == ["A"] and t == z and np.isnan(u[0, 0, -1])
    with pytest.raises(OSError):
        strom.verbinde([weg], *ziel)
    k = [f"cmems_mod_nws_phy-{x}_anfc_1.5km-2D_PT1H-i" for x in ("bottomt", "ssh", "mld", "cur")] + ["cmems_mod_nws_phy-cur_anfc_1.5km-3D_PT1H-i", "cmems_mod_nws_phy-cur_anfc_1.5km-2D_PT15M-i"]
    assert strom.waehle(k) == "cmems_mod_nws_phy-cur_anfc_1.5km-2D_PT1H-i"


def test_reviere_decken_nord_und_ostsee_ab():
    """Jeder Seepunkt der Uebersichten liegt auch in einem Detailrevier."""
    R = json.load(open(os.path.join(PIPE, "reviere.json")))
    detail = [d for d in R.values() if "schritt" not in d]
    see = [(54.3, 7.5), (56.5, 6.0), (55, 2.5), (57.6, 1), (60, 2.5), (59.4, 4), (57.9, 9.5), (52.8, 3.5), (51, 1.5), (59, -3), (61, 4.5), (56.8, 11.5),
           (55.4, 11), (54.75, 13.8), (55.2, 18.5), (57, 19), (58.8, 20), (57.7, 23.5), (59.8, 25), (60.1, 19.4), (61.8, 19.5), (64.5, 23), (60, 29.5), (65.6, 24.5), (57.6, 4.6), (63.3, 20.5),
           (50.2, -1), (49.5, -5), (51.3, -6.5), (53.5, -5), (56.5, -7.5), (47, -4), (44.5, -3), (43.5, -9.5), (41, -9.5), (37, -9.5), (35.95, -5.6), (33, -9), (30.2, -12), (32.6, -16.5), (30.2, -16), (38.5, -28.5),
           (36, -4), (40, 1.5), (42.5, 4.5), (43.5, 8.5), (37.5, 3), (38, 9.5), (40, 12), (35.5, 14), (34.5, 11.5), (45, 13), (41.5, 18), (37, 18), (39.5, 25), (40.7, 28),
           (36, 27), (35.9, 24), (36, 30), (34.3, 33), (32, 30), (36.3, 35.5)]
    for la, lo in see:
        assert any(d["sued"] <= la <= d["nord"] and d["west"] <= lo <= d["ost"] for d in detail), (la, lo)


def test_knapp_gleich_ganz():
    from gitter import GaussGitter, achsen, meteofrance
    rng = np.random.default_rng(1); z = achsen(dict(sued=50, nord=52, west=-3, ost=3), 0.1)
    for g, form in ((GaussGitter(*z), None), (meteofrance(*z), 2)):
        n = g.bis - g.von if form is None else (len(g.lats), len(g.lons))
        roh = rng.normal(size=n).astype(np.float32); roh[rng.random(size=n) < 0.2] = np.nan
        assert np.array_equal(g.rechne(roh), g.rechne_knapp(g.knapp(roh)), equal_nan=True)
