import json
import os
import re
import sys

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "werkzeug"))
import fassung  # noqa: E402


def test_fassung_eingetragen():
    """Ohne neue Fassung bekaeme niemand die geaenderte App: nach Aenderungen `python werkzeug/fassung.py` aufrufen."""
    v, namen = fassung.stand()
    sw, app = (open(os.path.join(fassung.DOCS, n)).read() for n in ("sw.js", "app.js"))
    assert f"const FASSUNG = '{v}'" in sw and f"const FASSUNG='{v}'" in app
    assert re.findall(r"'([^']+)'", re.search(r"const DATEIEN = \[(.*?)\]", sw).group(1)) == namen
    assert fassung.kuesten() in open(os.path.join(fassung.DOCS, "reviere.js")).read()


def test_reviere_gleich():
    """App und Datenseite muessen dieselben Reviere mit denselben Grenzen kennen."""
    js = open(os.path.join(fassung.DOCS, "reviere.js")).read()
    app = {m[1]: (m[2], m[3], json.loads(m[4])) for m in re.finditer(r"^ '([\w-]+)':\{name:\"([^\"]+)\".*?tz:'([^']+)',mb:\d+,grenze:(\[[^\]]+\])", js, re.M)}
    soll = {r: (d["name"], d["zeitzone"], [d[k] for k in ("sued", "nord", "west", "ost")]) for r, d in json.load(open(os.path.join(fassung.DOCS, "..", "pipeline", "reviere.json"))).items()}
    assert app == soll and all(os.path.exists(os.path.join(fassung.DOCS, "land", r + ".json")) for r in soll)
