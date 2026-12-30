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
