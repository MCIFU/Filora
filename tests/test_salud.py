"""Estado de Filora (tools/salud.py) sin red: rachas de fallos, 429 = aviso, registro pasivo e informe."""
import json
import sys
import tempfile
import unittest
import urllib.error
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "tools"))
import salud  # noqa: E402


def http(code):
    return urllib.error.HTTPError("https://x", code, "x", {}, None)


class Salud(unittest.TestCase):
    def setUp(self):
        self.dir = tempfile.TemporaryDirectory()
        self.raiz = Path(self.dir.name)
        (self.raiz / "data").mkdir()
        self.ruta = self.raiz / "local" / "salud.json"
        salud._pasivo.clear()
        self.orig = {k: getattr(salud, k) for k in ("c_imdb", "c_filmaffinity", "c_wikidata")}

    def tearDown(self):
        for k, v in self.orig.items():
            setattr(salud, k, v)
        self.dir.cleanup()

    def comprobar(self, **fns):
        for k, fn in fns.items():
            setattr(salud, "c_" + k, fn)
        return salud.comprobar(self.raiz, {}, {}, {}, "https://web", self.ruta, solo=list(fns))

    def test_rachas_y_recuperacion(self):
        def roto():
            raise http(403)
        self.comprobar(filmaffinity=roto, imdb=lambda: ("ok", "bien"))
        d = self.comprobar(filmaffinity=roto, imdb=lambda: ("ok", "bien"))
        fa = d["fuentes"]["filmaffinity"]
        self.assertEqual((fa["estado"], fa["seguidos"]), ("fallo", 2))
        self.assertIn("403", fa["error"])
        desde = fa["desde"]
        d = self.comprobar(filmaffinity=lambda: ("ok", "Nota 7,9"))
        fa = d["fuentes"]["filmaffinity"]
        self.assertEqual((fa["estado"], fa["seguidos"], fa["desde"]), ("ok", 0, None))
        self.assertTrue(desde)
        self.assertEqual([e for _, e in fa["hist"]], ["fallo", "fallo", "ok"])

    def test_429_es_aviso(self):
        def frena():
            raise http(429)
        d = self.comprobar(wikidata=frena)
        self.assertEqual(d["fuentes"]["wikidata"]["estado"], "aviso")
        self.assertIn("frena", d["fuentes"]["wikidata"]["error"])

    def test_pasivo_rebaja_un_ok(self):
        self.comprobar(filmaffinity=lambda: ("ok", "Nota 7,9"))
        for _ in range(6):
            salud.anotar("filmaffinity", "vacio", "la página no trae la nota (¿ha cambiado?)")
        r = salud.resumen(self.ruta)
        fa = next(f for f in r["fuentes"] if f["id"] == "filmaffinity")
        self.assertEqual(fa["estado"], "aviso")
        self.assertEqual(fa["pasivo"]["vacio"], 6)
        self.assertIn("ha cambiado", fa["detalle"])
        self.assertEqual([f["id"] for f in r["fuentes"]], [f[0] for f in salud.FUENTES], "todas, en orden")

    def test_informe_y_locales(self):
        (self.raiz / "data" / "cartelera.json").write_text(json.dumps({"actualizado": "2000-01-01T08:00", "cines": [{}]}), encoding="utf-8")
        e, d = salud.c_cartelera(self.raiz, {})
        self.assertEqual(e, "fallo")
        self.assertEqual(salud.c_excel({"excel_error": "Permission denied"})[0], "fallo")
        self.assertEqual(salud.c_github({})[0], "off")
        self.assertEqual(salud.c_actualizacion({})[0], "aviso")
        self.assertEqual(salud.relanzar_robot(self.raiz, {}, self.ruta), None, "sin clave no relanza nada")
        self.comprobar(imdb=lambda: ("ok", "Encuentra «Parasite»"))
        txt = salud.informe(salud.resumen(self.ruta), "abc 2026-12-08")
        self.assertIn("[OK] IMDb · buscador: Encuentra «Parasite»", txt)
        self.assertIn("abc 2026-12-08", txt)
        self.assertEqual(salud._n(1211898), "1.211.898")
        self.assertEqual(salud._n(7.9, 1), "7,9")


if __name__ == "__main__":
    unittest.main()
