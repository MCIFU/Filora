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


class Episodios(unittest.TestCase):
    """tools/imdb_episodios.py cruza los datos oficiales de IMDb (episodios × notas) y server.episodios_serie
    les pone título en español con la API de TMDb."""
    def setUp(self):
        import gzip
        import imdb_episodios
        self.E = imdb_episodios
        self.antes = (self.E.OUT, webs.hay_tmdb, webs.tm_por_imdb, webs._api_tmdb, self.E.asegurar)
        self.E.OUT = Path(TMP.name) / "episodios"
        gz = lambda t: gzip.compress(t.encode())
        epis = "tconst\tparentTconst\tseasonNumber\tepisodeNumber\n" + "\n".join([
            "tt0959621\ttt0903747\t1\t1", "tt1054724\ttt0903747\t1\t2", "tt2301451\ttt0903747\t5\t14",
            "tt0000009\ttt0903747\t0\t1",       # especial: fuera
            "tt0000010\ttt0903747\t\\N\t\\N",  # sin temporada: fuera
            "tt0000011\ttt0903747\t2\t1",       # sin nota: fuera
            "tt0000012\ttt0000047\t1\t1"]) + "\n"
        notas = "tconst\taverageRating\tnumVotes\n" + "\n".join([
            "tt0959621\t9.0\t88440", "tt1054724\t8.6\t65728", "tt2301451\t10.0\t260000", "tt0000009\t7.0\t500",
            "tt0000010\t7.0\t500", "tt0000012\t6.0\t30", "tt0111161\t9.3\t3000000"]) + "\n"
        self.assertEqual(self.E.construir(gz(epis), gz(notas)), 5)
        self.E.asegurar = lambda fondo=True: None
        webs.hay_tmdb = lambda: True
        webs.tm_por_imdb = lambda imdb, serie=False: "tv:1396"
        self.temporadas = []

        def api(ruta, **params):
            self.temporadas.append(ruta)
            n = int(ruta.rsplit("/", 1)[-1])
            return {"episodes": [{"episode_number": 1, "name": "Piloto", "air_date": "2008-01-20"}, {"episode_number": 2, "name": "Episodio 2"}]} if n == 1 else \
                {"episodes": [{"episode_number": 14, "name": "Ozymandias", "air_date": "2013-09-15"}]}
        webs._api_tmdb = api

    def tearDown(self):
        self.E.OUT, webs.hay_tmdb, webs.tm_por_imdb, webs._api_tmdb, self.E.asegurar = self.antes
        self.E._trozos.clear()

    def test_indice(self):
        L = self.E.de_serie("tt0903747")
        self.assertEqual([x[:2] for x in L], [[1, 1], [1, 2], [5, 14]], "sin especiales ni episodios sin temporada o sin nota")
        self.assertEqual(L[2], [5, 14, 10.0, 260000, "tt2301451"])
        self.assertEqual(self.E.de_serie("tt0000047"), [[1, 1, 6.0, 30, "tt0000012"]])
        self.assertEqual(self.E.de_serie("tt7777777"), [])

    def test_endpoint_con_titulos(self):
        d = server.episodios_serie("tt0903747")
        self.assertEqual(d["tm"], "tv:1396")
        self.assertEqual([t["n"] for t in d["temporadas"]], [1, 5])
        e11, e12 = d["temporadas"][0]["eps"]
        self.assertEqual((e11["t"], e11["f"], e11["v"], e11["n"]), ("Piloto", "2008-01-20", 9.0, 88440))
        self.assertNotIn("t", e12, "«Episodio 2» no es un título")
        self.assertEqual(d["temporadas"][1]["eps"][0]["t"], "Ozymandias")
        self.assertEqual(sorted(self.temporadas), ["/tv/1396/season/1", "/tv/1396/season/5"])

    def test_sin_indice_todavia(self):
        self.E.OUT = Path(TMP.name) / "no-existe"
        self.E._trozos.clear()
        self.assertTrue(server.episodios_serie("tt0903747")["preparando"])


class SeriesPendientes(unittest.TestCase):
    """Dónde ver cada pendiente: una serie se pide a JustWatch como serie (SHOW), una película como película."""
    def setUp(self):
        self.antes = (webs.plataformas, server.time.sleep)
        self.pedidas = []
        webs.plataformas = lambda t, a=None, serie=False: self.pedidas.append((t, a, serie)) or [{"plataforma": "Movistar Plus+" if serie else "Netflix", "tipo": "suscripcion"}]
        server.time.sleep = lambda s: None
        server.save_db({"peliculas": [], "series": [], "pendientes": [
            {"id": "w1", "titulo": "Dune", "anio": 2021},
            {"id": "w2", "titulo": "Breaking Bad", "anio": 2008, "anios": "2008–2013", "serie": True, "tipo": "Serie"}]})

    def tearDown(self):
        webs.plataformas, server.time.sleep = self.antes

    def test_serie_como_serie(self):
        server.plataformas_pendientes(1)
        self.assertIn(("Breaking Bad", 2008, True), self.pedidas)
        self.assertIn(("Dune", 2021, False), self.pedidas)
        w = {x["id"]: x for x in server.load_db()["pendientes"]}
        self.assertEqual(w["w2"]["plataformas"]["l"][0]["plataforma"], "Movistar Plus+")
        self.assertEqual(w["w1"]["plataformas"]["l"][0]["plataforma"], "Netflix")


if __name__ == "__main__":
    unittest.main()
