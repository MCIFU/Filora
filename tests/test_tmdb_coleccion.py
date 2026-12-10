"""Al poner la clave de TMDb, su nota llega a toda la colección (server.completar_tmdb), aunque las películas
no tuvieran su id de TMDb (se busca por el de IMDb). Sin red: TMDb se simula."""
import json
import os
import sys
import tempfile
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
TMP = tempfile.TemporaryDirectory()
os.environ["FILORA_DATOS"] = TMP.name
sys.path.insert(0, str(ROOT))
sys.path.insert(0, str(ROOT / "tools"))
import server  # noqa: E402
import webs  # noqa: E402


class TmdbColeccion(unittest.TestCase):
    def setUp(self):
        self.antes = (webs.hay_tmdb, webs.tm_por_imdb, webs.tmdb_peli, server.time.sleep)
        webs.hay_tmdb = lambda: True
        webs.tm_por_imdb = lambda imdb: {"tt6751668": "496243", "tt0000002": "999"}.get(imdb)
        webs.tmdb_peli = lambda tm=None, imdb=None: {"496243": {"id": "496243", "v": 8.49, "n": 21887}, "999": {"id": "999", "v": None, "n": None}}.get(str(tm))
        server.time.sleep = lambda s: None
        db = {"peliculas": [
            {"id": "a", "titulo": "Parásitos", "ids": {"imdb": "tt6751668"}, "notasWeb": {"fa": [7.9, 70000], "t": "2026-12-01"}},
            {"id": "b", "titulo": "Sin votos en TMDb", "ids": {"imdb": "tt0000002"}},
            {"id": "c", "titulo": "Ya la tiene", "ids": {"imdb": "tt1", "tmdb": "1"}, "notasWeb": {"tm": [7.0, 100], "t": "2026-12-01"}},
            {"id": "d", "titulo": "Sin ids"},
        ], "pendientes": []}
        (Path(TMP.name) / "db.json").write_text(json.dumps(db), encoding="utf-8")

    def tearDown(self):
        webs.hay_tmdb, webs.tm_por_imdb, webs.tmdb_peli, server.time.sleep = self.antes

    def test_rellena_id_y_nota(self):
        self.assertEqual(server.completar_tmdb(), 2)
        P = {p["id"]: p for p in server.load_db()["peliculas"]}
        self.assertEqual(P["a"]["ids"]["tmdb"], "496243")
        self.assertEqual(P["a"]["notasWeb"]["tm"], [8.49, 21887])
        self.assertEqual(P["a"]["notasWeb"]["fa"], [7.9, 70000], "las otras webs no se tocan")
        self.assertIn("tmSin", P["b"]["notasWeb"], "sin votos: se apunta para no volver a preguntar")
        self.assertEqual(P["c"]["notasWeb"]["tm"], [7.0, 100])
        self.assertNotIn("notasWeb", P["d"])
        self.assertEqual(server.completar_tmdb(), 0, "la segunda vez no hay nada que pedir")

    def test_sin_clave_no_hace_nada(self):
        webs.hay_tmdb = lambda: False
        self.assertEqual(server.completar_tmdb(), 0)

    def test_tmdb_sin_votos_no_es_hueco(self):
        server.completar_tmdb()
        b = next(p for p in server.load_db()["peliculas"] if p["id"] == "b")
        b["ids"]["tmdb"] = "999"
        b["notasWeb"]["t"] = server.date.today().isoformat()
        self.assertFalse(server._necesita_notas_web(b), "no se vuelven a leer todas las webs solo por TMDb")


if __name__ == "__main__":
    unittest.main()


class RepartoTmdb(unittest.TestCase):
    """Reparto con personajes (GET /api/reparto): API oficial de TMDb, por orden de créditos y sin «(voice)»."""
    def setUp(self):
        self.antes = (webs.hay_tmdb, webs.tm_por_imdb, webs._api_tmdb)
        webs.hay_tmdb = lambda: True
        webs.tm_por_imdb = lambda imdb, serie=False: "80278" if imdb == "tt1649419" else None
        self.rutas = []

        def api(ruta, **p):
            self.rutas.append(ruta)
            return {"cast": [{"name": "Tom Holland", "character": "Lucas Bennett", "order": 2, "profile_path": "/t.jpg"},
                             {"name": "Naomi Watts", "character": "Maria Bennett", "order": 0},
                             {"name": "Ewan McGregor", "character": "Henry Bennett (voice)", "order": 1}]}
        webs._api_tmdb = api
        webs._cache.clear()

    def tearDown(self):
        webs.hay_tmdb, webs.tm_por_imdb, webs._api_tmdb = self.antes

    def test_orden_y_personajes(self):
        r = webs.reparto_tmdb("tt1649419")
        self.assertEqual([x["n"] for x in r], ["Naomi Watts", "Ewan McGregor", "Tom Holland"])
        self.assertEqual(r[1]["p"], "Henry Bennett")
        self.assertEqual(r[2]["f"], "https://image.tmdb.org/t/p/w185/t.jpg")
        self.assertEqual(self.rutas, ["/movie/80278/credits"])

    def test_sin_clave_y_sin_id(self):
        self.assertEqual(webs.reparto_tmdb("tt0000000"), [])
        webs.hay_tmdb = lambda: False
        self.assertIsNone(webs.reparto_tmdb("tt1649419"))
