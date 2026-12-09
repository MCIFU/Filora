"""Nota de las 6 webs (FilmAffinity, IMDb, Letterboxd, SensaCine, Metacritic y TMDb) de muchas películas por su id de IMDb.

Para las carátulas de «Por ver» (Colección): el catálogo de JustWatch solo trae la nota de IMDb. Aquí se buscan
los ids de las otras webs en Wikidata (por lotes, P480/P6127/P1265; si falta Letterboxd, su redirección por IMDb)
y se leen sus notas (tools/webs.py notas). Se guarda en disco una semana (data/cache/notasweb.json), así cada
película se consulta una vez aunque la veas en muchos sitios.
"""
import json
import threading
import time
import urllib.parse
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import imdb_notas
import webs
import wmcache

ROOT = Path(__file__).resolve().parent.parent
FICHERO = ROOT / "data" / "cache" / "notasweb.json"
DIAS = 7
VERSION = 2  # 2: con Metacritic y TMDb (lo guardado antes se vuelve a pedir)
_cerrojo = threading.Lock()
_mem = None


def _vale(e, ahora):
    """Lo guardado sirve si es de esta versión, de menos de una semana (6 horas si alguna web con ficha no
    respondió: FilmAffinity limita peticiones y no hay que quedarse una semana sin su nota) y, si ahora hay
    clave de TMDb, se pidió con ella."""
    dura = 0.25 if e.get("inc") else DIAS
    return e.get("v") == VERSION and ahora - e["t"] < dura * 86400 and (e.get("k") or not webs.hay_tmdb())


def _incompleta(n):
    """¿Alguna web de la que se conoce la ficha se quedó sin nota? (solo las que no son de «sin estrenar»)"""
    i = n.get("ids") or {}
    return any(i.get(c) and not n.get(w) and not (w == "mc" and n.get("mcTbd")) for c, w in (("fa", "fa"), ("lb", "lb"), ("ac", "sc"), ("mc", "mc")))


def _mc(tt, titulo=None, anio=None):
    """(ficha de Metacritic o None, ¿falló?): si Metacritic no respondió, la copia dura 6 horas, no 7 días."""
    try:
        return webs.mc_buscar(tt, titulo, anio), False
    except Exception:
        return None, True


def _cache():
    global _mem
    if _mem is None:
        try:
            _mem = json.loads(FICHERO.read_text(encoding="utf-8"))
        except Exception:
            _mem = {}
    return _mem


def _guardar():
    try:
        FICHERO.parent.mkdir(parents=True, exist_ok=True)
        tmp = FICHERO.with_suffix(".tmp")
        tmp.write_text(json.dumps(_mem, ensure_ascii=False), encoding="utf-8")
        tmp.replace(FICHERO)
    except Exception:
        pass


def _ids_wikidata(tts):
    """{tt: {fa, lb, ac}} de Wikidata en una consulta."""
    q = ('SELECT ?i ?fa ?lb ?ac ?mc ?tm WHERE { VALUES ?i { %s } ?f wdt:P345 ?i . OPTIONAL { ?f wdt:P480 ?fa } '
         'OPTIONAL { ?f wdt:P6127 ?lb } OPTIONAL { ?f wdt:P1265 ?ac } OPTIONAL { ?f wdt:P1712 ?mc } OPTIONAL { ?f wdt:P4947 ?tm } }') % " ".join(f'"{t}"' for t in tts)
    code, data, _ = wmcache.leer("https://query.wikidata.org/sparql?format=json&query=" + urllib.parse.quote(q))
    out = {}
    if code == 200:
        for b in json.loads(data.decode("utf-8")).get("results", {}).get("bindings", []):
            x = out.setdefault(b["i"]["value"], {})
            for k in ("fa", "lb", "ac", "mc", "tm"):
                if k in b and not x.get(k):
                    x[k] = b[k]["value"]
    return out


def notas_de(tts):
    """{tt: {imdb, fa, lb, sc, ids}} (lo que haya) para hasta 24 ids de IMDb."""
    tts = [t for t in dict.fromkeys(tts) if isinstance(t, str) and t.startswith("tt") and t[2:].isdigit()][:24]
    ahora = time.time()
    with _cerrojo:
        C = _cache()
        hechas = {t: C[t]["n"] for t in tts if t in C and _vale(C[t], ahora)}
    faltan = [t for t in tts if t not in hechas]
    if faltan:
        try:
            ids = _ids_wikidata(faltan)
        except Exception:
            ids = {}

        def una(tt):
            i = ids.get(tt, {})
            if not i.get("lb"):
                i["lb"] = webs.lb_por_imdb(tt)
            if not i.get("tm"):
                i["tm"] = webs.tm_por_imdb(tt)
            mcf = False
            if not i.get("mc"):
                i["mc"], mcf = _mc(tt)
            n = webs.notas(i.get("fa"), i.get("lb"), i.get("ac"), i.get("mc"), i.get("tm")) if any(i.values()) else {}
            r = imdb_notas.nota(tt)
            if r:
                n = {**n, "imdb": {"v": r[0], "n": r[1]}}
            return tt, {**n, "ids": {k: v for k, v in i.items() if v}, **({"_mcf": True} if mcf else {})}

        with ThreadPoolExecutor(max_workers=4) as ex:
            nuevas = dict(ex.map(una, faltan))
        with _cerrojo:
            C = _cache()
            for tt, n in nuevas.items():
                C[tt] = {"t": ahora, "n": n, "v": VERSION, "k": webs.hay_tmdb(), "inc": n.pop("_mcf", False) or _incompleta(n)}
            if len(C) > 20000:  # que no crezca sin fin
                for k in sorted(C, key=lambda k: C[k]["t"])[:5000]:
                    C.pop(k, None)
            _guardar()
        hechas.update(nuevas)
    return hechas


# ---------------------------------------------------------------- por id de FilmAffinity (Cartelera y Estrenos)
def _por_fa_wikidata(fas):
    """{fa: {tt, lb, ac}} de Wikidata en una consulta (P480 = id de FilmAffinity)."""
    q = ('SELECT ?fa ?tt ?lb ?ac ?mc ?tm WHERE { VALUES ?fa { %s } ?f wdt:P480 ?fa . OPTIONAL { ?f wdt:P345 ?tt } '
         'OPTIONAL { ?f wdt:P6127 ?lb } OPTIONAL { ?f wdt:P1265 ?ac } OPTIONAL { ?f wdt:P1712 ?mc } OPTIONAL { ?f wdt:P4947 ?tm } }') % " ".join(f'"{f}"' for f in fas)
    code, data, _ = wmcache.leer("https://query.wikidata.org/sparql?format=json&query=" + urllib.parse.quote(q))
    out = {}
    if code == 200:
        for b in json.loads(data.decode("utf-8")).get("results", {}).get("bindings", []):
            x = out.setdefault(b["fa"]["value"], {})
            for k in ("tt", "lb", "ac", "mc", "tm"):
                if k in b and not x.get(k):
                    x[k] = b[k]["value"]
    return out


def notas_fa(pelis):
    """{"fa:<id>": {imdb, fa, lb, sc, ids}} para hasta 24 películas [{fa, t, o, y}] de la cartelera o los estrenos.

    Los ids de las otras webs salen de Wikidata por el id de FilmAffinity; si no está (estrenos recientes),
    el de IMDb por su buscador (título original o español y año) y SensaCine por el suyo."""
    pelis = [p for p in pelis if isinstance(p, dict) and str(p.get("fa", "")).isdigit()][:24]
    ahora = time.time()
    with _cerrojo:
        C = _cache()
        hechas = {f"fa:{p['fa']}": C[f"fa:{p['fa']}"]["n"] for p in pelis
                  if f"fa:{p['fa']}" in C and _vale(C[f"fa:{p['fa']}"], ahora)}
    faltan = [p for p in pelis if f"fa:{p['fa']}" not in hechas]
    if faltan:
        try:
            wd = _por_fa_wikidata([str(p["fa"]) for p in faltan])
        except Exception:
            wd = {}

        def una(p):
            fa = str(p["fa"])
            i = dict(wd.get(fa, {}))
            y = p.get("y")
            if not i.get("tt"):
                for t in [p.get("o"), p.get("t")]:
                    if t:
                        i["tt"] = (webs.poster_imdb(titulo=t, anio=y) or {}).get("imdb")
                        if i["tt"]:
                            break
            if not i.get("lb") and i.get("tt"):
                i["lb"] = webs.lb_por_imdb(i["tt"])
            if not i.get("ac") and p.get("t"):
                i["ac"] = webs.sc_buscar(p["t"], y)
            if not i.get("tm") and i.get("tt"):
                i["tm"] = webs.tm_por_imdb(i["tt"])
            mcf = False
            if not i.get("mc") and i.get("tt"):
                i["mc"], mcf = _mc(i["tt"], p.get("o"), y)
            n = webs.notas(fa, i.get("lb"), i.get("ac"), i.get("mc"), i.get("tm"))
            r = imdb_notas.nota(i["tt"]) if i.get("tt") else None
            if r:
                n = {**n, "imdb": {"v": r[0], "n": r[1]}}
            if set(n) - {"sinopsis"} == {"sc"} and n["sc"].get("prensa") is None:
                n = {}  # solo «usuarios» de SensaCine y nada más: son ganas de verla (sin estrenar), no una nota
            ids = {"imdb": i.get("tt"), "fa": fa, "lb": i.get("lb"), "ac": i.get("ac"), "mc": i.get("mc"), "tm": i.get("tm")}
            return f"fa:{fa}", {**n, "ids": {k: v for k, v in ids.items() if v}, **({"_mcf": True} if mcf else {})}

        with ThreadPoolExecutor(max_workers=4) as ex:
            nuevas = dict(ex.map(una, faltan))
        with _cerrojo:
            C = _cache()
            for k, n in nuevas.items():
                C[k] = {"t": ahora, "n": n, "v": VERSION, "k": webs.hay_tmdb(), "inc": n.pop("_mcf", False) or _incompleta(n)}
            _guardar()
        hechas.update(nuevas)
    return hechas


def sin_sinopsis(r):
    """Las carátulas no necesitan la sinopsis (la copia sí la guarda para la ficha)."""
    return {k: {c: v for c, v in n.items() if c != "sinopsis"} for k, n in r.items()}


def precargar(tts=(), fas=(), pausa=1.0):
    """Deja en la copia las notas de muchas películas (pendientes, cartelera, estrenos) para que
    la ficha y las carátulas las tengan al momento. Lo ya guardado y al día no se vuelve a pedir."""
    hechas = 0
    tts = [t for t in dict.fromkeys(tts) if t]
    for i in range(0, len(tts), 24):
        hechas += len(notas_de(tts[i:i + 24]))
        time.sleep(pausa)
    fas = list({str(p.get("fa")): p for p in fas if p.get("fa")}.values())
    for i in range(0, len(fas), 24):
        hechas += len(notas_fa(fas[i:i + 24]))
        time.sleep(pausa)
    return hechas
