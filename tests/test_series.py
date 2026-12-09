"""Tus series, como las películas: server.completar_series busca su id de IMDb, sus fichas en las webs
(Wikidata por el id de IMDb y, si no, las propias webs) y sus notas, para la nota final. Sin red: todo simulado."""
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

WD = {"results": {"bindings": [{"allocine": {"value": "3517"}, "tmdb": {"value": "1396"}}]}}


class Series(unittest.TestCase):
    def setUp(self):
        self.antes = (webs.buscar_imdb, webs.hay_tmdb, webs.tm_por_imdb, webs.mc_buscar, webs.fa_buscar, webs.notas,
                      server.wmcache.leer, server.imdb_notas.nota, server.time.sleep)
        self.pedidas = []
        webs.buscar_imdb = lambda q, todo=False: {"series": [
            {"imdb": "tt0903747", "titulo": "Breaking Bad", "anios": "2008–2013", "poster": "https://m.media-amazon.com/bb.jpg"},
            {"imdb": "tt9999999", "titulo": "Breaking Bad", "anios": "2030–"}] if "breaking" in q.lower() else []}
        webs.hay_tmdb = lambda: True
        webs.tm_por_imdb = lambda imdb, serie=False: None  # Wikidata ya lo da
        webs.mc_buscar = lambda imdb=None, titulo=None, anio=None, tipo="movie": "tv/breaking-bad" if tipo == "tv" else None
        webs.fa_buscar = lambda t, a=None: "190150"

        def notas(fa=None, lb=None, ac=None, mc=None, tm=None):
            self.pedidas.append((fa, lb, ac, mc, tm))
            return {"fa": {"v": 8.8, "n": 108455}, "sc": {"usuarios": 4.7}, "mc": {"v": 87, "n": 98}, "tm": {"v": 8.9, "n": 15000}, "sinopsis": "Un profesor de química…"}
        webs.notas = notas
        server.wmcache.leer = lambda url: (200, json.dumps(WD).encode(), {})
        server.imdb_notas.nota = lambda tt: [9.5, 2400000] if tt == "tt0903747" else None
        server.time.sleep = lambda s: None
        db = {"peliculas": [], "pendientes": [], "series": [
            {"id": "s1", "titulo": "Breaking Bad", "anios": "2008–2013", "tipo": "Serie", "nota": 9.5},
            {"id": "s2", "titulo": "Serie que IMDb no conoce", "anios": "2019", "nota": 6},
            {"id": "s3", "titulo": "Ya al día", "ids": {"imdb": "tt1"}, "notasWeb": {"t": server.date.today().isoformat(), "fa": [7, 10]}},
        ]}
        (Path(TMP.name) / "db.json").write_text(json.dumps(db), encoding="utf-8")

    def tearDown(self):
        (webs.buscar_imdb, webs.hay_tmdb, webs.tm_por_imdb, webs.mc_buscar, webs.fa_buscar, webs.notas,
         server.wmcache.leer, server.imdb_notas.nota, server.time.sleep) = self.antes

    def test_completa_ids_y_notas(self):
        self.assertEqual(server.completar_series(), 2)
        S = {s["id"]: s for s in server.load_db()["series"]}
        bb = S["s1"]
        self.assertEqual(bb["ids"], {"imdb": "tt0903747", "allocine": "s3517", "tmdb": "tv:1396", "metacritic": "tv/breaking-bad", "filmaffinity": "190150"})
        self.assertEqual(self.pedidas[0], ("190150", None, "s3517", "tv/breaking-bad", "tv:1396"), "sin Letterboxd: no tiene series")
        self.assertEqual(bb["notasWeb"]["fa"], [8.8, 108455])
        self.assertEqual(bb["notasWeb"]["mc"], [87, 98])
        self.assertEqual(bb["imdbNota"], [9.5, 2400000])
        self.assertEqual(bb["poster"], "https://m.media-amazon.com/bb.jpg")
        self.assertEqual(bb["sinopsis"], "Un profesor de química…")
        self.assertIn("intentoSerie", S["s2"], "no encontrada: no se repite en 30 días")
        self.assertEqual(S["s3"]["notasWeb"]["fa"], [7, 10], "ya estaba al día")
        self.assertEqual(server.completar_series(), 0, "la segunda vez no hay nada que pedir")

    def test_imdb_notas_tambien_series(self):
        server.imdb_notas.asegurar_datos, antes = (lambda: None), server.imdb_notas.asegurar_datos
        try:
            db = {"peliculas": [], "series": [{"id": "s1", "ids": {"imdb": "tt0903747"}}]}
            self.assertEqual(server.imdb_notas.rellenar(db), 1)
            self.assertEqual(db["series"][0]["imdbNota"], [9.5, 2400000])
        finally:
            server.imdb_notas.asegurar_datos = antes


if __name__ == "__main__":
    unittest.main()
