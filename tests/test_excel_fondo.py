"""El Excel se rehace por detrás cuando la app está abierta: guardar no espera, varios cambios seguidos son un solo
Excel (con lo último), y al descargarlo o cerrar no se pierde nada. Sin tocar Filora.xlsx: todo en una carpeta temporal."""
import os
import sys
import tempfile
import time
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
TMP = tempfile.TemporaryDirectory()
os.environ["FILORA_DATOS"] = TMP.name
sys.path.insert(0, str(ROOT))
sys.path.insert(0, str(ROOT / "tools"))
import server  # noqa: E402


def base(*titulos):
    return {"peliculas": [{"id": t, "titulo": t, "nota": 7} for t in titulos], "series": [], "pendientes": []}


class ExcelPorDetras(unittest.TestCase):
    def setUp(self):
        self.antes = (server.excel.export, server.excel.XLSX_PATH, server.EXCEL_FONDO, server.backup)
        self.hechos = []
        server.excel.XLSX_PATH = Path(TMP.name) / "prueba.xlsx"

        def export(db, est):
            time.sleep(0.2)
            self.hechos.append([p["titulo"] for p in db["peliculas"]])
            server.excel.XLSX_PATH.write_text("x")
        server.excel.export = export
        server.backup = lambda: None

    def tearDown(self):
        server.excel.export, server.excel.XLSX_PATH, server.EXCEL_FONDO, server.backup = self.antes

    def test_seguido_en_la_terminal(self):
        server.EXCEL_FONDO = False
        server.save_db(base("A"))
        self.assertEqual(self.hechos, [["A"]], "pelis.py: al volver, el Excel ya está hecho")

    def test_por_detras_en_la_app(self):
        server.EXCEL_FONDO = True
        t = time.time()
        for L in (["A"], ["A", "B"], ["A", "B", "C"]):
            server.save_db(base(*L))
        self.assertLess(time.time() - t, 0.2, "guardar no espera al Excel")
        self.assertEqual(self.hechos, [])
        self.assertEqual(len(server.load_db()["peliculas"]), 3, "db.json sí está guardado al momento")
        time.sleep(2.2)
        self.assertEqual(self.hechos, [["A", "B", "C"]], "tres cambios seguidos, un solo Excel con lo último")
        self.assertFalse(server.EXCEL_PENDIENTE.is_set())

    def test_al_cerrar_o_descargar(self):
        server.EXCEL_FONDO = True
        server.save_db(base("Última"))
        server.excel_al_dia()
        self.assertEqual(self.hechos, [["Última"]])
        time.sleep(1.8)
        self.assertEqual(len(self.hechos), 1, "el temporizador ya no tiene nada que hacer")


if __name__ == "__main__":
    unittest.main()
