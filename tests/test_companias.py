"""Compañías en el PC (tools/companias.py, GET /api/compania): por partes, consulta repetida si Wikidata tarda
y copia en disco que se sirve aunque haya caducado. Sin red: Wikidata simulada."""
import json
import sys
import tempfile
import threading
import time
import unittest
import urllib.parse
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "tools"))
import companias  # noqa: E402

ent = lambda q: {"value": "http://www.wikidata.org/entity/" + q}
v = lambda x: {"value": str(x)}


class Falso:
    """wmcache.leer simulado: responde según la consulta; lento_resto retrasa los lotes que no son el primero."""

    def __init__(self, n=130, lento_resto=0.0, lenta_una_vez=None):
        self.n, self.lento_resto, self.lenta = n, lento_resto, lenta_una_vez
        self.consultas = []
        self.cerrojo = threading.Lock()

    def __call__(self, url):
        q = urllib.parse.parse_qs(urllib.parse.urlsplit(url).query)["query"][0]
        with self.cerrojo:
            self.consultas.append(q)
            lenta = self.lenta and self.lenta in q and not q.endswith("#2")
            if lenta:
                self.lenta = None  # solo la primera vez
        if lenta:
            time.sleep(3)
        if "wikibase:sitelinks" in q:
            B = [{"f": ent(f"Q{5000 + i}"), "rol": v("p" if i % 2 else "d"), "sl": v(200 - i)} for i in range(self.n)]
        elif "GROUP_CONCAT(DISTINCT ?dd" in q:
            ids = [x for x in q.split() if x.startswith("wd:Q")]
            if "wd:Q5000" not in ids and self.lento_resto:
                time.sleep(self.lento_resto)
            B = [{"f": ent(x[3:]), "tes": v("Película " + x[3:]), "anio": v(2001), "imdb": v("tt1"), "dirs": v("Q60=J. A. Bayona")} for x in ids]
        elif "schema:description" in q:
            B = [{"a": v("Apaches Entertainment"), "d1": v("productora"), "w1": v("Apaches Entertainment")}]
        elif "VALUES ?p" in q:
            B = [{"p": ent("P571"), "v": v("2002-01-01T00:00:00Z")}, {"p": ent("P154"), "v": v("http://commons.wikimedia.org/wiki/Special:FilePath/Apaches%20logo.png")}]
        elif "wdt:P1411" in q:
            B = [{"f": ent("Q5000"), "pr": ent("Q901"), "g": v(1)}]
        elif "VALUES ?x" in q:
            B = [{"x": ent("Q901"), "a": v("Premio Goya a la mejor dirección")}]
        else:
            B = []
        return 200, json.dumps({"results": {"bindings": B}}).encode(), "red"


class Companias(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.antes = (companias.CACHE, companias.wmcache.leer, companias.HEDGE)
        companias.CACHE = Path(self.tmp.name)

    def tearDown(self):
        for _ in range(100):  # que terminen los trabajos por detrás antes de quitar la carpeta
            if not companias._jobs:
                break
            time.sleep(0.05)
        companias.CACHE, companias.wmcache.leer, companias.HEDGE = self.antes
        self.tmp.cleanup()

    def test_por_partes_y_copia(self):
        companias.wmcache.leer = Falso(lento_resto=1.5)
        t = time.time()
        top = companias.parte("Q700", "top")
        rapido = time.time() - t
        self.assertEqual(len(top["ok"]["L"]), 60, "las 60 más conocidas primero")
        self.assertTrue(top["ok"]["parcial"])
        self.assertEqual((top["ok"]["total"], top["ok"]["prod"], top["ok"]["dist"]), (130, 65, 65))
        self.assertLess(rapido, 1.4, "no espera al resto")
        todo = companias.parte("Q700", "filmo")["ok"]
        self.assertEqual(len(todo["L"]), 130)
        self.assertEqual(todo["L"][0], {"q": "Q5000", "t": "Película Q5000", "anio": 2001, "i": "tt1", "sl": 200, "roles": ["d"], "dirs": [{"q": "Q60", "n": "J. A. Bayona"}], "w": None})
        I = companias.parte("Q700", "datos")["ok"]
        self.assertEqual(I["nombre"], "Apaches Entertainment")
        self.assertEqual(I["logo"], "https://commons.wikimedia.org/wiki/Special:FilePath/Apaches%20logo.png?width=500")
        pr = companias.parte("Q700", "premios")["ok"]
        self.assertEqual(pr["filas"], [["Q5000", "Q901", 1]])
        self.assertEqual(pr["nombres"]["Q901"][0], "Premio Goya a la mejor dirección")
        for _ in range(50):  # se guarda al terminar las tres partes
            if (companias.CACHE / "Q700.json").exists():
                break
            time.sleep(0.05)
        # la segunda vez, del disco y sin preguntar a Wikidata
        companias.wmcache.leer = falso = Falso()
        r = companias.parte("Q700", "top")
        self.assertTrue(r["copia"])
        self.assertEqual(len(r["ok"]["L"]), 130)
        self.assertEqual(falso.consultas, [])
        # caducada: se sirve igual y se renueva por detrás
        d = json.loads((companias.CACHE / "Q700.json").read_text("utf-8"))
        d["t"] -= 8 * 86400
        (companias.CACHE / "Q700.json").write_text(json.dumps(d), "utf-8")
        r = companias.parte("Q700", "filmo")
        self.assertTrue(r["copia"])
        for _ in range(60):
            if companias.fresca("Q700"):
                break
            time.sleep(0.05)
        self.assertTrue(companias.fresca("Q700"), "renovada por detrás")
        self.assertTrue(falso.consultas)

    def test_consulta_lenta_se_repite(self):
        companias.HEDGE = 0.3
        companias.wmcache.leer = falso = Falso(n=10, lenta_una_vez="wikibase:sitelinks")
        t = time.time()
        r = companias.parte("Q701", "top")
        self.assertEqual(len(r["ok"]["L"]), 10)
        self.assertLess(time.time() - t, 2.5, "gana la repetida")
        self.assertTrue(any(q.endswith("#2") for q in falso.consultas))

    def test_directorio(self):
        L = companias.del_directorio()
        self.assertIn("Q16248298", L)  # A24
        self.assertGreater(len(L), 50)
        self.assertEqual(companias.parte("nada", "datos"), {"error": "petición no válida"})


if __name__ == "__main__":
    unittest.main(verbosity=2)
