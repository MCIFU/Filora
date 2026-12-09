"""Nota de cada episodio de cada serie, desde los datos oficiales de IMDb (datasets.imdbws.com, uso personal
y no comercial), para el gráfico de episodios de la ficha de una serie (como SeriesGraph, que usa los mismos).

    python tools/imdb_episodios.py   ->  data/cache/episodios/00.json … 99.json

title.episode.tsv.gz dice de qué serie, temporada y número es cada episodio y title.ratings.tsv.gz su nota y
votos. Se cruzan una vez por semana y se guarda, repartido por las dos últimas cifras del id de la serie
(tt0903747 -> 47.json), {serie: [[temporada, episodio, nota, votos, id], …]} solo de los episodios con nota.
Los títulos de los episodios (en español) llegan aparte, de la API de TMDb, si hay clave (server.py).
"""
import gzip
import io
import json
import sys
import threading
import time
import urllib.request
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from rutas import DATA  # noqa: E402

OUT = DATA / "cache" / "episodios"
BASE = "https://datasets.imdbws.com/"
SEMANA = 7 * 86400
_lock = threading.Lock()
_trozos = {}
ESTADO = {"preparando": False, "error": None}


def _bajar(nombre):
    with urllib.request.urlopen(urllib.request.Request(BASE + nombre, headers={"User-Agent": "Filora/1.0"}), timeout=180) as r:
        return r.read()


def construir(episodios_gz=None, notas_gz=None):
    """Cruza los dos archivos y escribe los 100 trozos. Devuelve cuántos episodios con nota hay."""
    notas_gz = notas_gz if notas_gz is not None else _bajar("title.ratings.tsv.gz")
    notas = {}
    with gzip.open(io.BytesIO(notas_gz), "rt", encoding="utf-8") as f:
        next(f)
        for linea in f:
            tid, nota, votos = linea.rstrip("\n").split("\t")
            notas[int(tid[2:])] = (float(nota), int(votos))
    del notas_gz
    episodios_gz = episodios_gz if episodios_gz is not None else _bajar("title.episode.tsv.gz")
    trozos = [{} for _ in range(100)]
    n = 0
    with gzip.open(io.BytesIO(episodios_gz), "rt", encoding="utf-8") as f:
        next(f)
        for linea in f:
            tid, padre, temp, ep = linea.rstrip("\n").split("\t")
            r = notas.get(int(tid[2:]))
            if not r or not temp.isdigit() or not ep.isdigit():
                continue
            trozos[int(padre[-2:])].setdefault(padre, []).append([int(temp), int(ep), r[0], r[1], tid])
            n += 1
    OUT.mkdir(parents=True, exist_ok=True)
    for i, t in enumerate(trozos):
        for L in t.values():
            L.sort()
        tmp = OUT / f"{i:02d}.tmp"
        tmp.write_text(json.dumps(t, separators=(",", ":")), encoding="utf-8")
        tmp.replace(OUT / f"{i:02d}.json")
    _trozos.clear()
    return n


def al_dia():
    f = OUT / "00.json"
    return f.exists() and time.time() - f.stat().st_mtime < SEMANA


def asegurar(fondo=True):
    """Rehace el índice si falta o tiene más de una semana (en segundo plano: tarda alrededor de un minuto)."""
    if al_dia() or ESTADO["preparando"]:
        return

    def tarea():
        with _lock:
            if al_dia():
                return
            ESTADO["preparando"] = True
            try:
                n = construir()
                ESTADO["error"] = None
                print(f"  Episodios de IMDb: {n} con nota")
            except Exception as e:
                ESTADO["error"] = str(e)[:200]
                print("  Episodios de IMDb no disponibles:", e)
            finally:
                ESTADO["preparando"] = False
    if fondo:
        threading.Thread(target=tarea, daemon=True).start()
    else:
        tarea()


def de_serie(tt):
    """[[temporada, episodio, nota, votos, id], …] de una serie (sin los especiales, temporada 0), o None si
    aún no hay índice."""
    if not tt or not str(tt).startswith("tt"):
        return []
    k = str(tt)[-2:]
    if k not in _trozos:
        f = OUT / f"{k}.json"
        if not f.exists():
            return None
        _trozos[k] = json.loads(f.read_text(encoding="utf-8"))
        if len(_trozos) > 12:  # cada trozo ocupa unos MB en memoria
            _trozos.pop(next(iter(_trozos)))
    return [x for x in _trozos[k].get(str(tt), []) if x[0] > 0]


if __name__ == "__main__":
    try:
        sys.stdout.reconfigure(encoding="utf-8", errors="replace")
    except Exception:
        pass
    print(construir(), "episodios con nota")
