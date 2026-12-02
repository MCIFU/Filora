"""Pone título a las películas y personas de data/premios que se quedaron con su código de Wikidata («Q134773»).

Pasa cuando en Wikidata falta la etiqueta en español e inglés: se usa la de cualquier idioma «mul», el título de
su artículo en Wikipedia (es, si no en) o la primera etiqueta que tenga. Se ejecuta tras premios.py y
premios_wiki.py (workflow premios.yml).
    python tools/premios_titulos.py
"""
import glob
import json
import re
import time
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
UA = {"User-Agent": "Filora/1.0 (uso personal; titulos de premios)"}
QID = re.compile(r"^Q\d+$")
PAREN = re.compile(r"\s*\((?:película|film|pel[íi]cula de \d{4}|\d{4} film|serie de televisión|TV series)\)$", re.I)


def entidad(q):
    for i in range(3):
        try:
            req = urllib.request.Request(f"https://www.wikidata.org/wiki/Special:EntityData/{q}.json", headers=UA)
            with urllib.request.urlopen(req, timeout=30) as r:
                d = json.loads(r.read().decode("utf-8"))
            return d["entities"].get(q) or next(iter(d["entities"].values()))
        except Exception:
            time.sleep(2 * (i + 1))
    return None


def titulo(e):
    if not e:
        return None
    lab, sl = e.get("labels", {}), e.get("sitelinks", {})
    for k in ("es", "en", "mul"):
        if k in lab:
            return lab[k]["value"]
    for k in ("eswiki", "enwiki"):
        if k in sl:
            return PAREN.sub("", sl[k]["title"])
    return next(iter(lab.values()))["value"] if lab else None


def main():
    archivos = {f: json.loads(Path(f).read_text(encoding="utf-8")) for f in sorted(glob.glob(str(ROOT / "data" / "premios" / "*.json")))}
    huecos = []  # (dict, clave del texto, Q)
    for d in archivos.values():
        for ed in d["ediciones"].values():
            for lista in ed.values():
                for e in lista:
                    if QID.match(e.get("n") or "") and e.get("q"):
                        huecos.append((e, "n", e["q"]))
                    o = e.get("o") or {}
                    if QID.match(o.get("t") or "") and o.get("q"):
                        huecos.append((o, "t", o["q"]))
    qs = sorted({q for _, _, q in huecos})
    nombres = {}
    for q in qs:
        t = titulo(entidad(q))
        if t and not QID.match(t):
            nombres[q] = t
        time.sleep(0.3)
    hechos = 0
    for x, k, q in huecos:
        if q in nombres:
            x[k] = nombres[q]
            hechos += 1
    for f, d in archivos.items():
        Path(f).write_text(json.dumps(d, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    print(f"{len(qs)} códigos sin título; {len(nombres)} resueltos ({hechos} apariciones): " + ", ".join(f"{q} = {t}" for q, t in nombres.items()))


if __name__ == "__main__":
    main()
