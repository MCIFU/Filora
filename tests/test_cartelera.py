"""Pruebas del robot de la cartelera sin red: lectura de la ficha de FilmAffinity (nota, crítica y premios)."""
import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "tools"))
import cartelera  # noqa: E402

FICHA = """<dl><dt>Título original</dt><dd>La bola negra</dd><dt>Dirección</dt><dd class="directors"><span itemprop="name">Los Javis</span></dd>
<dt>País</dt><dd><img alt="España">España</dd><dt>Sinopsis</dt><dd>Tres hombres en tres épocas. (FILMAFFINITY)</dd>
<dt>Género</dt><dd><a href="moviegenre.php?genre=DR">Drama</a></dd></dl>
<div id="movie-rat-avg" itemprop="ratingValue" content="7.8">7,8</div><span itemprop="ratingCount" content="27346">27.346</span>
<dt>Premios</dt>
<dd class="award">
<div  class="margin-bottom"><a href="x">2026</a>: Festival de Cannes: Mejor dirección. 2 nominaciones</div>
<div  class="margin-bottom"><a href="x">2026</a>: Festival de San Sebastián: Premio del Público. </div>
</dd>
<i title="tendencia de la crítica: positiva"></i><i title="tendencia de la crítica: positiva"></i><i title="tendencia de la crítica: negativa"></i>
<meta property="og:image" content="https://pics.example/cartel.jpg">"""


class Ficha(unittest.TestCase):
    def test_reputacion(self):
        r = cartelera.reputacion_fa(FICHA)
        self.assertEqual(r["nota"], [7.8, 27346])
        self.assertEqual(r["crit"], [2, 0, 1])
        self.assertEqual(r["premios"][0], "2026: Festival de Cannes: Mejor dirección. 2 nominaciones")

    def test_ficha_completa(self):
        viejo = cartelera.get
        cartelera.get = lambda url, retries=3: FICHA
        try:
            d = cartelera.ficha_fa("161036")
        finally:
            cartelera.get = viejo
        self.assertEqual(d["original"], "La bola negra")
        self.assertEqual(d["generos"], ["Drama"])
        self.assertEqual(d["poster"], "https://pics.example/cartel.jpg")
        self.assertEqual(d["nota"], [7.8, 27346])
        self.assertEqual(cartelera.reputacion(d)["faCrit"], [2, 0, 1])


if __name__ == "__main__":
    unittest.main()
