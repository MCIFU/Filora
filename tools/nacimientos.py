"""Fechas de nacimiento y muerte de las personas de los 9 premios de Filora (para los récords de edad).

    python tools/nacimientos.py   -> app/data/nacimientos.json  {"Q…": ["AAAA-MM-DD", "AAAA-MM-DD" o ""]}

Solo fechas con el día (precisión de Wikidata 11): con el año solo, la edad podría fallar en uno.
Lo hace premios.yml cada mes; la web lo lee en vez de preguntar a Wikidata miles de veces.
Las que ya estaban no se vuelven a pedir salvo con --todo.
"""
import json
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "app" / "data" / "nacimientos.json"
UA = "Filora/1.0 (https://github.com/MCIFU/Filora; edades en los premios)"
LOTE = 300


def personas():
    qs = set()
    for f in sorted((ROOT / "data" / "premios").glob("*.json")):
        d = json.loads(f.read_text(encoding="utf-8"))
        for cats in (d.get("ediciones") or {}).values():
            for L in cats.values():
                for e in L:
                    if e.get("h") and str(e.get("q", "")).startswith("Q"):
                        qs.add(e["q"])
    return sorted(qs, key=lambda q: int(q[1:]))


def consulta(L):
    q = ("SELECT ?p ?b ?m WHERE { VALUES ?p { %s } ?p p:P569/psv:P569 ?v . ?v wikibase:timeValue ?b ; "
         "wikibase:timePrecision ?pr . FILTER(?pr >= 11) OPTIONAL { ?p wdt:P570 ?m } }") % " ".join("wd:" + x for x in L)
    url = "https://query.wikidata.org/sparql?format=json&query=" + urllib.parse.quote(q)
    for intento in range(6):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers={"User-Agent": UA}), timeout=120) as r:
                return json.loads(r.read().decode("utf-8"))["results"]["bindings"]
        except urllib.error.HTTPError as e:
            espera = e.headers.get("Retry-After") or ""
            espera = min(90, int(espera)) if espera.isdigit() else 15 * (intento + 1)
            print(f"    {e.code}, espero {espera} s", flush=True)
            time.sleep(espera)
        except Exception as e:
            print("    reintento", e, flush=True)
            time.sleep(10 * (intento + 1))
    return None


def main():
    for s in (sys.stdout, sys.stderr):
        try:
            s.reconfigure(encoding="utf-8", errors="replace")
        except Exception:
            pass
    previo = {} if "--todo" in sys.argv or not OUT.exists() else json.loads(OUT.read_text(encoding="utf-8"))
    todas = personas()
    faltan = [q for q in todas if q not in previo]
    print(f"{len(todas)} personas, faltan {len(faltan)}", flush=True)
    out = dict(previo)
    for i in range(0, len(faltan), LOTE):
        L = faltan[i:i + LOTE]
        F = consulta(L)
        if F is None:
            print("  lote sin respuesta: queda para la próxima vez")
            continue
        for q in L:
            out[q] = 0
        for b in F:
            out[b["p"]["value"].rsplit("/", 1)[-1]] = [b["b"]["value"][:10], b["m"]["value"][:10] if "m" in b else ""]
        print(f"  {min(i + LOTE, len(faltan))}/{len(faltan)}", flush=True)
        OUT.parent.mkdir(parents=True, exist_ok=True)
        OUT.write_text(json.dumps(out, separators=(",", ":"), sort_keys=True), encoding="utf-8")
        time.sleep(1)
    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text(json.dumps(out, separators=(",", ":"), sort_keys=True), encoding="utf-8")
    print(f"{sum(1 for v in out.values() if v)} con fecha de {len(out)}")


if __name__ == "__main__":
    main()
