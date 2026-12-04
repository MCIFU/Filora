"""Ficha del ICAA (tools/icaa.py) leída de una copia recortada de la de «Modelo 77» (tests/icaa_modelo77.html)."""
import sys
from pathlib import Path

RAIZ = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(RAIZ / "tools"))
import icaa  # noqa: E402

HTML = (RAIZ / "tests" / "icaa_modelo77.html").read_text(encoding="utf-8")
icaa._get = lambda *a, **k: HTML

d = icaa.detalle(156620)
assert d["titulo"] == "Modelo 77", d["titulo"]
assert d["anio"] == 2022 and d["estreno"] == "2022-09-23"
assert d["espectadores"] == 394866 and abs(d["recaudacion"] - 2143472.67) < 0.01
assert [(x["n"], x["pct"]) for x in d["productoras"]] == [("Telefonica Audiovisual Digital", 60.0), ("Atipica Films", 40.0)], d["productoras"]
assert d["productoras"][1]["web"] == "http://www.atipicafilms.com"
assert [(x["n"], x["rol"]) for x in d["distribuidoras"]] == [("The Walt Disney Company Iberia", "España"), ("Film Factory Entertainment", "Ventas internacionales")]
assert d["ayudas"] == [{"n": "Producción de largometrajes · general", "importe": 1400000}], d["ayudas"]
assert d["rodaje"]["inicio"] == "2021-08-02" and d["rodaje"]["fin"] == "2021-12-22"
assert [(x["l"], x["dias"]) for x in d["rodaje"]["lugares"]] == [("Barcelona · Cárcel modelo", 22), ("Sevilla · Varios", 32)], d["rodaje"]["lugares"]
# nombres y países legibles
assert icaa.limpio("ATIPICA FILMS, S.L. (01J4335)") == "Atipica Films"
assert icaa.limpio("WARNER BROS ENTERTAINMENT ESPAÑA, S.L.") == "Warner Bros Entertainment España"
assert icaa.pais("UK - United Kingdom of Great Britain and Northern Ireland") == "United Kingdom"
assert icaa._numero("2,143,472.67 €") == 2143472.67 and icaa._fecha("9/23/2022") == "2022-09-23"
# resumen que se guarda en la colección (server.py)
sys.path.insert(0, str(RAIZ))
import server  # noqa: E402
r = server.resumen_icaa(d)
assert r["dist"] == ["The Walt Disney Company Iberia"] and r["esp"] == 394866 and r["prod"][0] == ["Telefonica Audiovisual Digital", 60.0]
print("icaa: ok")
