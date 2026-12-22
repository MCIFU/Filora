"""Velocidad del PC: pasarela de Wikimedia con copia en disco (tools/wmcache.py), notas de IMDb por lotes
(/api/imdbnotas) y archivos con ETag (304 si no han cambiado). Sin red: Wikimedia simulada."""
import json
import os
import socket
import subprocess
import sys
import tempfile
import time
import unittest
import urllib.error
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "tools"))
import wmcache  # noqa: E402


class WmCache(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.antes = (wmcache.CACHE, wmcache._descargar)
        wmcache.CACHE = Path(self.tmp.name)
        self.llamadas = 0

    def tearDown(self):
        wmcache.CACHE, wmcache._descargar = self.antes
        self.tmp.cleanup()

    def test_solo_direcciones_de_lectura(self):
        self.assertTrue(wmcache.url_permitida("https://www.wikidata.org/w/api.php?action=wbgetentities&ids=Q1"))
        self.assertTrue(wmcache.url_permitida("https://query.wikidata.org/sparql?query=x"))
        self.assertTrue(wmcache.url_permitida("https://es.wikipedia.org/w/api.php?action=query&titles=X"))
        self.assertIsNone(wmcache.url_permitida("https://www.wikidata.org/w/api.php?action=wbeditentity"))
        self.assertIsNone(wmcache.url_permitida("https://ejemplo.com/w/api.php?action=query"))
        self.assertIsNone(wmcache.url_permitida("http://www.wikidata.org/w/api.php?action=query"))
        self.assertEqual(wmcache.leer("https://ejemplo.com/")[0], 400)

    def test_segunda_vez_del_disco_y_copia_si_falla(self):
        def bajar(url):
            self.llamadas += 1
            return b'{"entities":{"Q1":{}}}'
        wmcache._descargar = bajar
        u = "https://www.wikidata.org/w/api.php?action=wbgetentities&ids=Q1&format=json"
        self.assertEqual(wmcache.leer(u)[2], "red")
        code, data, origen = wmcache.leer(u)
        self.assertEqual((code, origen, self.llamadas), (200, "disco", 1))
        self.assertIn(b"Q1", data)
        # caducada y Wikimedia caído: se sirve la copia
        f = next(wmcache.CACHE.glob("*.json"))
        viejo = time.time() - 30 * 86400
        os.utime(f, (viejo, viejo))

        def falla(url):
            raise urllib.error.URLError("sin red")
        wmcache._descargar = falla
        self.assertEqual(wmcache.leer(u)[:3:2], (200, "copia"))
        # sin copia: 502
        self.assertEqual(wmcache.leer(u.replace("Q1", "Q2"))[0], 502)

    def test_no_guarda_errores(self):
        wmcache._descargar = lambda url: b'{"error":{"code":"maxlag"}}'
        wmcache.leer("https://www.wikidata.org/w/api.php?action=query&list=search")
        self.assertEqual(list(wmcache.CACHE.glob("*.json")), [])


def puerto_libre():
    s = socket.socket()
    s.bind(("127.0.0.1", 0))
    p = s.getsockname()[1]
    s.close()
    return p


class Servidor(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.tmp = tempfile.TemporaryDirectory()
        cls.port = puerto_libre()
        env = {**os.environ, "FILORA_DATOS": cls.tmp.name, "PORT": str(cls.port)}
        cls.proc = subprocess.Popen([sys.executable, str(ROOT / "server.py"), "--no-browser"], cwd=ROOT, env=env, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        for _ in range(100):
            try:
                urllib.request.urlopen(f"http://127.0.0.1:{cls.port}/index.html", timeout=1)
                break
            except Exception:
                time.sleep(0.1)

    @classmethod
    def tearDownClass(cls):
        cls.proc.terminate()
        cls.proc.wait(5)
        cls.tmp.cleanup()

    def url(self, p):
        return f"http://127.0.0.1:{self.port}{p}"

    def test_etag_y_304(self):
        r = urllib.request.urlopen(self.url("/app.js"))
        etag = r.headers["ETag"]
        self.assertTrue(etag)
        self.assertEqual(r.headers["Cache-Control"], "no-cache")
        req = urllib.request.Request(self.url("/app.js"), headers={"If-None-Match": etag})
        with self.assertRaises(urllib.error.HTTPError) as e:
            urllib.request.urlopen(req)
        self.assertEqual(e.exception.code, 304)

    def _envia(self, metodo, ruta, cuerpo):
        datos = cuerpo if isinstance(cuerpo, bytes) else json.dumps(cuerpo).encode()
        try:
            r = urllib.request.urlopen(urllib.request.Request(self.url(ruta), data=datos, method=metodo))
            return r.status, json.loads(r.read())
        except urllib.error.HTTPError as e:
            return e.code, json.loads(e.read())

    def _db(self):
        return json.loads(urllib.request.urlopen(self.url("/api/db")).read())

    def test_lo_mal_formado_no_se_guarda(self):
        antes = len(self._db()["peliculas"])
        for malo in ({}, [], {"titulo": " "}, {"titulo": None, "nota": 5}, {"titulo": "X", "nota": "abc"}, {"titulo": "X", "nota": 99}, b"{mal", b"\xff\xfe"):
            self.assertEqual(self._envia("POST", "/api/peliculas", malo)[0], 400, malo)
        self.assertEqual(len(self._db()["peliculas"]), antes)
        cod, p = self._envia("POST", "/api/pendientes", {"titulo": "Una buena"})
        self.assertEqual(cod, 201)
        self.assertEqual(self._envia("PUT", f"/api/pendientes/{p['id']}", {"titulo": ""})[0], 400)
        self.assertEqual(self._envia("PUT", f"/api/pendientes/{p['id']}", {"nota": None, "anio": 2020})[0], 200)
        self.assertEqual(self._envia("POST", "/api/sync", {"peliculas": [None, {"id": "zz"}]}), (200, {"ok": True, "guardadas": 0}))
        cod, pf = self._envia("PUT", "/api/preferencias", {"cines": [None, "x", {"id": 402, "nombre": "Yelmo"}]})
        self.assertEqual((cod, [c["id"] for c in pf["cines"]]), (200, [402]))

    def test_imdbnotas_por_lotes(self):
        d = json.loads(urllib.request.urlopen(self.url("/api/imdbnotas?ids=tt0000001,malo,tt9999999999")).read())
        self.assertIsInstance(d, dict)
        self.assertNotIn("malo", d)

    def test_wm_rechaza_lo_que_no_es_wikimedia(self):
        with self.assertRaises(urllib.error.HTTPError) as e:
            urllib.request.urlopen(self.url("/api/wm?u=" + urllib.request.quote("https://ejemplo.com/x")))
        self.assertEqual(e.exception.code, 400)


if __name__ == "__main__":
    unittest.main()
