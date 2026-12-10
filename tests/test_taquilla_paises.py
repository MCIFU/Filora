"""Taquilla por países (Box Office Mojo): taquilla.consultar lee la tabla de países de la página de la película,
aplicar la guarda en taquilla.paises y server.taquilla_al_dia vuelve a pedir las que aún no la tienen. Sin red."""
import io
import json
import os
import sys
import tempfile
import unittest
from datetime import date
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
TMP = tempfile.TemporaryDirectory()
os.environ["FILORA_DATOS"] = TMP.name
sys.path.insert(0, str(ROOT))
sys.path.insert(0, str(ROOT / "tools"))
import server  # noqa: E402
import taquilla  # noqa: E402

PAGINA = """<html><body><span>Domestic Opening</span><span>$141,067,634</span> <div>All Releases Domestic (33%) <span>$293,144,686</span>
International (67%) $595,731,065 Worldwide <b>$888,875,751</b> Budget $120,000,000</div>
<table><tr><th>Domestic</th><th># Releases</th><th>Lifetime Gross</th><th>Rank</th></tr><tr><td>Domestic</td><td>1</td><td>$293,144,686</td><td>9</td></tr></table>
<table><tr><th>EMEA</th><th># Releases</th><th>Lifetime Gross</th><th>Rank</th></tr>
<tr><td><a href="/x">Spain</a></td><td>1</td><td>$12,345,678</td><td>40</td></tr><tr><td>United Kingdom</td><td>2</td><td>$30,000,000</td><td>12</td></tr>
<tr><td>France</td><td>1</td><td>–</td><td>–</td></tr></table></body></html>"""


class Respuesta(io.BytesIO):
    def __enter__(self):
        return self

    def __exit__(self, *a):
        return False


class TaquillaPaises(unittest.TestCase):
    def setUp(self):
        self.antes = (taquilla.urllib.request.urlopen, server.time.sleep)
        self.pedidas = []
        def abrir(req, timeout=None):
            self.pedidas.append(req.full_url)
            return Respuesta(PAGINA.encode())
        taquilla.urllib.request.urlopen = abrir
        server.time.sleep = lambda s: None

    def tearDown(self):
        taquilla.urllib.request.urlopen, server.time.sleep = self.antes

    def test_consultar_lee_paises(self):
        d = taquilla.consultar("tt0001")
        self.assertEqual(d["mundial"], 888875751)
        self.assertEqual(d["paises"], {"Spain": 12345678, "United Kingdom": 30000000})

    def test_aplicar_guarda_paises_y_sin_ficha_no_repite(self):
        p = {"titulo": "X"}
        taquilla.aplicar(p, taquilla.consultar("tt0001"))
        self.assertEqual(p["taquilla"]["paises"]["Spain"], 12345678)
        q = {"titulo": "Sin ficha"}
        taquilla.aplicar(q, None)
        self.assertEqual(q["taquilla"]["paises"], {})

    def test_al_dia_pide_las_que_no_tienen_paises(self):
        hoy = date.today().isoformat()
        (Path(TMP.name) / "db.json").write_text(json.dumps({"series": [], "pendientes": [], "peliculas": [
            {"id": "a", "titulo": "Vieja sin países", "anio": 2001, "ids": {"imdb": "tt0001"}, "taquilla": {"mundial": 5, "consultado": hoy}},
            {"id": "b", "titulo": "Vieja con países", "anio": 2001, "ids": {"imdb": "tt0002"}, "taquilla": {"mundial": 5, "paises": {}, "consultado": hoy}},
        ]}), encoding="utf-8")
        server.taquilla_al_dia()
        self.assertEqual(len(self.pedidas), 1)
        self.assertIn("tt0001", self.pedidas[0])
        a = next(p for p in server.load_db()["peliculas"] if p["id"] == "a")
        self.assertEqual(a["taquilla"]["paises"]["United Kingdom"], 30000000)


if __name__ == "__main__":
    unittest.main()
