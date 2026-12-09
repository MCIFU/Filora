"""Las 6 webs de la nota de las webs (FilmAffinity, IMDb, Letterboxd, SensaCine, Metacritic y TMDb) y la sinopsis
en español. Sin red: las páginas y la API de TMDb se simulan."""
import json
import os
import sys
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "tools"))
import webs  # noqa: E402

FA = ('<html><span itemprop="ratingValue" content="7,9"></span><span itemprop="ratingCount" content="71546"></span>'
      '<dl><dt>Sinopsis</dt><dd class="" itemprop="description">Tanto Gi Taek como su familia están sin trabajo. (FILMAFFINITY)</dd></dl></html>')
LB = '<script>{"aggregateRating":{"ratingValue":4.51,"ratingCount":6103312}}</script>'
SC = '<div>Medios 4,3 <span>x</span> Usuarios 4,3</div>'
MC = ('<script type="application/ld+json">{"@type":"Movie","name":"Parasite","datePublished":"2019-10-11",'
      '"aggregateRating":{"@type":"AggregateRating","name":"Metascore","ratingValue":97,"reviewCount":56}}</script>')
TM = {"id": 496243, "vote_average": 8.489, "vote_count": 21887, "overview": "Una familia pobre se infiltra en la casa de una familia rica."}


class SeisWebs(unittest.TestCase):
    def setUp(self):
        self.antes = (webs._get, os.environ.get("TMDB_KEY"))
        webs._cache.clear()
        self.urls = []

        def falso(url, timeout=10, intentos=2, cabeceras=None):
            self.urls.append(url)
            if "filmaffinity" in url:
                return FA
            if "letterboxd" in url:
                return LB
            if "sensacine" in url:
                return SC
            if "metacritic.com/movie/parasite/" in url:
                return MC
            if "api.themoviedb.org/3/movie/496243" in url:
                assert "language=es-ES" in url
                return json.dumps(TM)
            if "api.themoviedb.org/3/find/tt6751668" in url:
                return json.dumps({"movie_results": [TM]})
            raise OSError("404")
        webs._get = falso

    def tearDown(self):
        webs._get = self.antes[0]
        if self.antes[1] is None:
            os.environ.pop("TMDB_KEY", None)
        else:
            os.environ["TMDB_KEY"] = self.antes[1]
        webs._cache.clear()

    def test_leer_metacritic(self):
        self.assertEqual(webs.leer_mc(MC), {"v": 97, "n": 56})
        self.assertIsNone(webs.leer_mc("<html>sin nota</html>"))

    def test_sinopsis_fa_sin_firma(self):
        self.assertEqual(webs.sinopsis_fa(FA), "Tanto Gi Taek como su familia están sin trabajo.")

    def test_seis_webs_con_clave(self):
        os.environ["TMDB_KEY"] = "a" * 32
        n = webs.notas("520465", "parasite-2019", "255238", "movie/parasite", "496243")
        self.assertEqual(n["fa"], {"v": 7.9, "n": 71546})
        self.assertEqual(n["lb"]["v"], 4.51)
        self.assertEqual(n["sc"], {"prensa": 4.3, "usuarios": 4.3})
        self.assertEqual(n["mc"], {"v": 97, "n": 56})
        self.assertEqual(n["tm"], {"v": 8.49, "n": 21887})
        self.assertEqual(n["sinopsis"], "Tanto Gi Taek como su familia están sin trabajo.", "primero la de FilmAffinity")
        self.assertTrue(any("api_key=" + "a" * 32 in u for u in self.urls), "clave corta: api_key")

    def test_token_largo_va_en_cabecera(self):
        os.environ["TMDB_KEY"] = "e" * 200
        cab = {}
        orig = webs._get

        def mira(url, timeout=10, intentos=2, cabeceras=None):
            if "themoviedb" in url:
                cab.update(cabeceras or {})
                self.assertNotIn("api_key", url)
            return orig(url, timeout, intentos, cabeceras)
        webs._get = mira
        self.assertEqual(webs.tmdb_peli("496243")["v"], 8.49)
        self.assertEqual(cab.get("Authorization"), "Bearer " + "e" * 200)

    def test_sin_clave_tmdb_no_se_pide(self):
        orig = webs._clave_tmdb
        webs._clave_tmdb = lambda: None
        try:
            n = webs.notas(None, None, None, None, "496243")
        finally:
            webs._clave_tmdb = orig
        self.assertNotIn("tm", n)
        self.assertFalse(any("themoviedb" in u for u in self.urls))

    def test_sinopsis_de_tmdb_si_fa_no_la_tiene(self):
        os.environ["TMDB_KEY"] = "a" * 32
        n = webs.notas(None, None, None, None, "496243")
        self.assertEqual(n["sinopsis"], TM["overview"])
        self.assertEqual(n["tm"]["n"], 21887)

    def test_id_de_tmdb_por_imdb(self):
        os.environ["TMDB_KEY"] = "a" * 32
        self.assertEqual(webs.tm_por_imdb("tt6751668"), "496243")

    def test_metacritic_por_titulo_en_ingles(self):
        orig = webs.sugerencias_imdb
        webs.sugerencias_imdb = lambda q: [{"id": "tt6751668", "l": "Parasite", "y": 2019}]
        try:
            self.assertEqual(webs.mc_buscar("tt6751668"), "movie/parasite")
        finally:
            webs.sugerencias_imdb = orig

    def test_slug(self):
        self.assertEqual(webs._slug_mc("Dune: Part Two"), "dune-part-two")
        self.assertEqual(webs._slug_mc("Amélie & Nino's"), "amelie-and-ninos")
        self.assertEqual(webs._slug_mc("Juror #2"), "juror-2")


class FilmAffinityLimita(unittest.TestCase):
    def setUp(self):
        self.antes = (webs._get, webs.time.sleep)
        webs.time.sleep = lambda s: None
        webs._cache.clear()

    def tearDown(self):
        webs._get, webs.time.sleep = self.antes

    def test_429_se_reintenta(self):
        import urllib.error
        llamadas = []

        def falso(url, timeout=10, intentos=2, cabeceras=None):
            llamadas.append(url)
            if len(llamadas) == 1:
                raise urllib.error.HTTPError(url, 429, "Too Many Requests", {}, None)
            return FA
        webs._get = falso
        n = webs.notas_externas(fa="384284")
        self.assertEqual(n["fa"]["v"], 7.9, "tras el 429 espera y la lee")
        self.assertEqual(len(llamadas), 2)

    def test_copia_incompleta_dura_poco(self):
        import notasweb
        import time
        inc = {"fa": None, "ids": {"fa": "384284"}, "lb": {"v": 4.5, "n": 10}}
        self.assertTrue(notasweb._incompleta(inc))
        self.assertFalse(notasweb._incompleta({"fa": {"v": 7.9}, "ids": {"fa": "384284"}}))
        ahora = time.time()
        e = {"v": notasweb.VERSION, "t": ahora - 7 * 3600, "k": True, "inc": True}
        self.assertFalse(notasweb._vale(e, ahora), "sin FilmAffinity: se vuelve a pedir a las 6 horas")
        self.assertTrue(notasweb._vale({**e, "inc": False}, ahora), "completa: dura una semana")


class MetacriticBusca(unittest.TestCase):
    """Metacritic sin nota: direcciones con «---», títulos distintos en EE. UU. (buscador), fichas sin
    Metascore todavía y Metacritic que no responde (no se da la búsqueda por hecha)."""
    def setUp(self):
        import urllib.error
        self.antes = (webs._get, webs.time.sleep, webs.sugerencias_imdb)
        webs.time.sleep = lambda s: None
        webs._cache.clear()
        self.paginas, self.caido, self.urls = {}, False, []

        def falso(url, timeout=10, intentos=2, cabeceras=None):
            self.urls.append(url)
            if self.caido:
                raise urllib.error.URLError("sin conexión")
            for k, v in self.paginas.items():
                if k in url:
                    return v
            raise urllib.error.HTTPError(url, 404, "Not Found", {}, None)
        webs._get = falso

    def tearDown(self):
        webs._get, webs.time.sleep, webs.sugerencias_imdb = self.antes
        webs._cache.clear()

    def ficha(self, anio, nota=None):
        r = f',"aggregateRating":{{"ratingValue":{nota},"reviewCount":20}}' if nota else ""
        return f'<script type="application/ld+json">{{"@type":"Movie","datePublished":"{anio}-05-25"{r}}}</script>'

    def test_guiones_triples(self):
        webs.sugerencias_imdb = lambda q: [{"id": "tt0076759", "l": "Star Wars: Episode IV - A New Hope", "y": 1977}]
        self.paginas["/movie/star-wars-episode-iv---a-new-hope/"] = self.ficha(1977, 90)
        self.assertEqual(webs.mc_buscar("tt0076759"), "movie/star-wars-episode-iv---a-new-hope")
        self.assertEqual(webs._slug_mc("Star Wars: Episode IV - A New Hope", True), "star-wars-episode-iv---a-new-hope")

    def test_buscador_si_el_titulo_no_coincide(self):
        webs.sugerencias_imdb = lambda q: [{"id": "tt1160419", "l": "Dune", "y": 2021}]
        self.paginas["/movie/dune/"] = self.ficha(1984, 41)  # la de Lynch: otro año
        item = '<div class="search-item" data-testid="search-item"><a href="/movie/{s}/"><p>{t}</p> <span>movie</span> <span>{f}</span></a></div>'
        self.paginas["/search/Dune/"] = "<html>" + "".join(item.format(s=s, t=t, f=f) for s, t, f in (
            ("dune", "Dune", "Dec 14, 1984"), ("dune-part-one", "Dune: Part One", "Oct 22, 2021"), ("dune-part-two", "Dune: Part Two", "Mar 1, 2024"))) + "</html>"
        self.assertEqual(webs.mc_resultados("Dune")[1], ("dune-part-one", "Dune: Part One", "2021"))
        self.assertEqual(webs.mc_buscar("tt1160419"), "movie/dune-part-one")

    def test_no_la_tiene(self):
        webs.sugerencias_imdb = lambda q: [{"id": "tt1", "l": "Segundo premio", "y": 2024}]
        self.paginas["/search/"] = "<html>sin resultados</html>"
        self.assertIsNone(webs.mc_buscar("tt1"))

    def test_no_responde_no_cuenta_como_buscada(self):
        webs.sugerencias_imdb = lambda q: [{"id": "tt1", "l": "Parasite", "y": 2019}]
        self.caido = True
        with self.assertRaises(webs.McNoResponde):
            webs.mc_buscar("tt1")
        r = webs.ids_notas(None, 2019, "tt1", {"letterboxd": True, "tmdb": True, "allocine": True, "filmaffinity": True})
        self.assertTrue(r.get("_reintentar"))
        self.assertNotIn("metacritic", r)
        self.assertFalse([k for k in webs._cache if k.startswith("ids|")], "no se guarda: mañana se busca otra vez")

    def test_ficha_sin_metascore(self):
        self.paginas["/movie/peli-nueva/"] = self.ficha(2026)
        n = webs.notas(mc="movie/peli-nueva")
        self.assertNotIn("mc", n)
        self.assertTrue(n.get("mcTbd"), "tiene ficha pero aún sin Metascore")
        import notasweb
        self.assertFalse(notasweb._incompleta({**n, "ids": {"mc": "movie/peli-nueva"}}), "no es un hueco: no se repite cada 6 horas")
        self.assertTrue(notasweb._incompleta({"ids": {"mc": "movie/peli-nueva"}}), "si no respondió, sí")


class Series(unittest.TestCase):
    """Series: SensaCine «s…» (/series/serie-…), Metacritic «tv/…», TMDb «tv:…» (/tv/…), JustWatch SHOW."""
    def setUp(self):
        self.antes = (webs._get, webs._get_fa, os.environ.get("TMDB_KEY"))
        webs._cache.clear()
        self.urls = []

        def falso(url, timeout=10, intentos=2, cabeceras=None):
            self.urls.append(url)
            if "sensacine.com/series/serie-3517/" in url:
                return '<div>Usuarios 4,7</div>'
            if "metacritic.com/tv/breaking-bad/" in url:
                return '<script type="application/ld+json">{"aggregateRating":{"ratingValue":87,"reviewCount":98}}</script>'
            if "api.themoviedb.org/3/tv/1396" in url:
                return json.dumps({"id": 1396, "vote_average": 8.9, "vote_count": 15000, "overview": "Un profesor de química."})
            if "api.themoviedb.org/3/find/tt0903747" in url:
                return json.dumps({"movie_results": [], "tv_results": [{"id": 1396, "vote_average": 8.9, "vote_count": 15000}]})
            raise OSError("404")
        webs._get = falso
        webs._get_fa = lambda url: FA
        os.environ["TMDB_KEY"] = "a" * 32

    def tearDown(self):
        webs._get, webs._get_fa = self.antes[0], self.antes[1]
        if self.antes[2] is None:
            os.environ.pop("TMDB_KEY", None)
        else:
            os.environ["TMDB_KEY"] = self.antes[2]
        webs._cache.clear()

    def test_ids(self):
        self.assertEqual(webs._ok_tm("tv:1396"), "tv:1396")
        self.assertEqual(webs._ok_mc("tv/breaking-bad"), "tv/breaking-bad")
        self.assertIsNone(webs._ok_mc("game/zelda"))

    def test_notas_de_una_serie(self):
        n = webs.notas_externas(fa="489970", ac="s3517", mc="tv/breaking-bad", tm="tv:1396")
        self.assertEqual(n["sc"]["usuarios"], 4.7)
        self.assertEqual(n["mc"], {"v": 87, "n": 98})
        self.assertEqual(n["tm"]["v"], 8.9)
        self.assertEqual(n["fa"]["v"], 7.9)
        self.assertFalse([u for u in self.urls if "/peliculas/" in u or "/movie/" in u], "nada de direcciones de películas")

    def test_tmdb_de_serie_por_imdb(self):
        self.assertEqual(webs.tm_por_imdb("tt0903747", True), "tv:1396")
        self.assertIsNone(webs.tm_por_imdb("tt0903747"), "como película no existe")


if __name__ == "__main__":
    unittest.main(verbosity=1)
