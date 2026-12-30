"""Traegt Dateiliste und Fassung in docs/sw.js und docs/app.js ein. Nach jeder Aenderung in docs/ aufrufen; ein Test prueft es."""
import hashlib
import os
import re

DOCS = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "docs")
AUSSEN = {"sw.js", ".nojekyll", "fonts/LICENSE.txt"}


def neutral(name, b):
    return re.sub(rb"(const FASSUNG ?= ?)'[^']*'", rb"\1'0'", b) if name == "app.js" else b


def stand():
    namen = sorted(os.path.relpath(os.path.join(o, f), DOCS).replace(os.sep, "/") for o, _, fs in os.walk(DOCS) for f in fs)
    namen = [n for n in namen if n not in AUSSEN]
    h = hashlib.sha256()
    for n in namen:
        h.update(n.encode() + b"\0" + neutral(n, open(os.path.join(DOCS, n), "rb").read()))
    sw = open(os.path.join(DOCS, "sw.js")).read()
    h.update(re.sub(r"(const FASSUNG = )'[^']*'|(const DATEIEN = ).*?;", r"\1\2", sw).encode())
    return h.hexdigest()[:8], namen


def main():
    v, namen = stand()
    p = os.path.join(DOCS, "sw.js"); s = open(p).read()
    s = re.sub(r"const FASSUNG = '[^']*'", f"const FASSUNG = '{v}'", s)
    s = re.sub(r"const DATEIEN = \[.*?\];", "const DATEIEN = [" + ", ".join(f"'{n}'" for n in namen) + "];", s)
    open(p, "w").write(s)
    p = os.path.join(DOCS, "app.js"); s = open(p).read()
    open(p, "w").write(re.sub(r"const FASSUNG='[^']*'", f"const FASSUNG='{v}'", s))
    print(v, len(namen), "Dateien")


if __name__ == "__main__":
    main()
