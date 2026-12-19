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


# formato nuevo de Box Office Mojo (dic-2026): cifras con «(all releases)» y «Budget:», una sola tabla de países
# con columna Region y la apertura solo en la página del estreno original
PAGINA_NUEVA = """<html><body><div>Worldwide (all releases) <span>$263,155,519</span> Domestic ( 20.5% ) $53,847,897
International ( 79.5% ) $209,296,765 Budget: $11,400,000</div><div>Domestic Distributor: Neon See more on IMDbPro</div>
<table><tr><th>Release Group</th><th>Rollout</th><th>Areas</th><th>Domestic</th><th>International</th><th>Worldwide</th></tr>
<tr><td><a href="/releasegroup/gr111/?ref_=x">Original Release</a></td><td>May 30, 2019-Sep 9, 2021</td><td>37 areas</td><td>$53,369,749</td><td>$204,785,214</td><td>$258,154,963</td></tr>
<tr><td><a href="/releasegroup/gr222/?ref_=x">Original Release</a></td><td>Feb 24, 2020</td><td>APAC</td><td>–</td><td>$3,984,586</td><td>$3,995,443</td></tr></table>
<table><tr><th>Area</th><th>Region</th><th># Releases</th><th>Lifetime Gross</th><th>% of Worldwide</th><th>All-Time Rank</th></tr>
<tr><td>Domestic</td><td>Domestic</td><td>2</td><td>$53,847,897</td><td>20.5%</td><td>#1823</td></tr>
<tr><td>South Korea</td><td>APAC Asia Pacific</td><td>2</td><td>$71,447,351</td><td>27.2%</td><td>#30</td></tr>
<tr><td>Spain</td><td>EMEA Europe</td><td>1</td><td>$8,613,320</td><td>3.3%</td><td>#400</td></tr></table></body></html>"""
GRUPO_NUEVO = """<html><body>Opening Weekend (domestic) $393,216 3 theaters
<table><tr><th>Area</th><th>Region</th><th>Release Date</th><th>Opening Weekend</th><th>Gross</th><th>%</th></tr>
<tr><td><a href="/release/rl333/">Domestic</a></td><td>Domestic</td><td>Fri Oct 11, 2019</td><td>$393,216</td><td>$53,369,749</td><td>20.7%</td></tr></table></body></html>"""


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


class TaquillaFormatoNuevo(unittest.TestCase):
    def setUp(self):
        self.antes = taquilla.urllib.request.urlopen
        def abrir(req, timeout=None):
            u = req.full_url
            return Respuesta((GRUPO_NUEVO if "/releasegroup/gr111/" in u else "<html></html>" if "/release" in u else PAGINA_NUEVA).encode())
        taquilla.urllib.request.urlopen = abrir

    def tearDown(self):
        taquilla.urllib.request.urlopen = self.antes

    def test_consultar(self):
        d = taquilla.consultar("tt6751668")
        self.assertEqual((d["mundial"], d["domestica"], d["internacional"], d["presupuesto"], d["apertura"]),
                         (263155519, 53847897, 209296765, 11400000, 393216))
        self.assertEqual(d["paises"], {"South Korea": 71447351, "Spain": 8613320})

    def test_detalle(self):
        d = taquilla.detalle("tt6751668")
        self.assertEqual(d["distribuidora"], "Neon")
        self.assertEqual(d["apertura"], 393216)
        self.assertEqual(d["mercados"][0], {"p": "Domestic", "fecha": "2019-10-11", "apertura": 393216, "total": 53369749})
        self.assertEqual([p["region"] for p in d["paises"]][:2], ["APAC", "Domestic"])


if __name__ == "__main__":
    unittest.main()
