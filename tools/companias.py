"""Compañías (productoras y distribuidoras) para la web del PC: GET /api/compania?q=Q…&parte=datos|top|filmo|premios.

Hace en Python, en paralelo y con copia en disco (data/cache/companias/<Q>.json), lo mismo que app/companias.js
hace en el navegador: la ficha de la compañía, sus películas (las COMP_MAX más conocidas, con año, IMDb,
título y dirección) y los premios de sus películas. Así la página sale al momento si ya se había abierto
(o si la actualización diaria la dejó preparada) y, si no, llega por partes: primero la ficha y las 60 más
conocidas, luego el resto.

- Una consulta a Wikidata que tarda más de HEDGE segundos se repite (otra dirección) y gana la primera que
  responde: WDQS a veces se queda 30-40 s con una consulta que normalmente tarda 2.
- Copia caducada (más de DIAS): se sirve igual y se renueva por detrás.
"""
import json
import re
import threading
import time
import urllib.parse
from concurrent.futures import FIRST_COMPLETED, ThreadPoolExecutor, wait
from pathlib import Path

import wmcache

ROOT = Path(__file__).resolve().parent.parent
CACHE = ROOT / "data" / "cache" / "companias"
DIAS = 7
COMP_MAX = 1500
TOP = 60
LOTE = 150
HEDGE = 7.0
VERSION = 1
WD_FILM = ["Q11424", "Q202866", "Q24869", "Q229390", "Q506240", "Q17517379", "Q93204", "Q20650540", "Q226730",
           "Q1261214", "Q336144", "Q110956863", "Q24862", "Q18011172"]  # = WD_FILM de app/busqueda.js
SPARQL = "https://query.wikidata.org/sparql?format=json&query="

_pool = ThreadPoolExecutor(8, thread_name_prefix="compania")
_jobs = {}
_cerrojo = threading.Lock()


def _q_valida(q):
    return bool(re.fullmatch(r"Q\d{1,10}", q or ""))


def _leer_una(consulta):
    code, data, _ = wmcache.leer(SPARQL + urllib.parse.quote(consulta))
    if code != 200:
        raise OSError("Wikidata no responde")
    return json.loads(data)["results"]["bindings"]


def sparql(consulta, hedge=None):
    """Filas de una consulta SPARQL; si tarda, la misma con otra dirección (un comentario) y gana la primera."""
    hedge = HEDGE if hedge is None else hedge
    ex = ThreadPoolExecutor(2)
    try:
        fs = [ex.submit(_leer_una, consulta)]
        hecho, _ = wait(fs, timeout=hedge)
        if not hecho:
            fs.append(ex.submit(_leer_una, consulta + "\n#2"))
        fallo = None
        pendientes = set(fs)
        while pendientes:
            hecho, pendientes = wait(pendientes, return_when=FIRST_COMPLETED)
            for f in hecho:
                try:
                    return f.result()
                except Exception as e:  # la otra aún puede llegar
                    fallo = e
        raise fallo or OSError("Wikidata no responde")
    finally:
        ex.shutdown(wait=False)  # la lenta termina sola (y queda en la copia de wmcache)


def _val(b, k):
    return (b.get(k) or {}).get("value")


def _q(uri):
    return str(uri or "").rsplit("/", 1)[-1]


def _foto_commons(f, w=300):
    return f"https://commons.wikimedia.org/wiki/Special:FilePath/{urllib.parse.quote(f, safe='')}?width={w}"


# ---------------------------------------------------------------- la ficha (= datosCompania de app/companias.js)
def datos(q):
    lab = lambda v: (f'OPTIONAL {{ {v} rdfs:label ?es FILTER(LANG(?es) = "es") }} OPTIONAL {{ {v} rdfs:label ?en FILTER(LANG(?en) = "en") }} '
                     f'OPTIONAL {{ {v} rdfs:label ?mu FILTER(LANG(?mu) = "mul") }}')
    c1 = (f"SELECT ?p ?v (SAMPLE(?es) AS ?a) (SAMPLE(?en) AS ?b) (SAMPLE(?mu) AS ?c) WHERE {{ VALUES ?p {{ wdt:P571 wdt:P576 wdt:P112 wdt:P159 wdt:P17 wdt:P749 "
          f"wdt:P127 wdt:P355 wdt:P31 wdt:P154 wdt:P856 }} wd:{q} ?p ?v . {lab('?v')} }} GROUP BY ?p ?v")
    c2 = (f"SELECT (SAMPLE(?es) AS ?a) (SAMPLE(?en) AS ?b) (SAMPLE(?mu) AS ?c) (SAMPLE(?des) AS ?d1) (SAMPLE(?den) AS ?d2) (SAMPLE(?wes) AS ?w1) (SAMPLE(?wen) AS ?w2) WHERE {{ "
          f"{lab('wd:' + q)} OPTIONAL {{ wd:{q} schema:description ?des FILTER(LANG(?des) = \"es\") }} OPTIONAL {{ wd:{q} schema:description ?den FILTER(LANG(?den) = \"en\") }} "
          f"OPTIONAL {{ ?x1 schema:about wd:{q} ; schema:isPartOf <https://es.wikipedia.org/> ; schema:name ?wes }} "
          f"OPTIONAL {{ ?x2 schema:about wd:{q} ; schema:isPartOf <https://en.wikipedia.org/> ; schema:name ?wen }} }}")
    c3 = f"SELECT ?v (SAMPLE(?es) AS ?a) (SAMPLE(?en) AS ?b) (SAMPLE(?mu) AS ?c) WHERE {{ ?v wdt:P749 wd:{q} . {lab('?v')} }} GROUP BY ?v LIMIT 80"
    f1, f2, f3 = _pool.submit(sparql, c1), _pool.submit(sparql, c2), _pool.submit(sparql, c3)
    props, yo = f1.result(), f2.result()
    try:
        hijas = f3.result()
    except Exception:
        hijas = []
    Y = yo[0] if yo else {}
    nombre = _val(Y, "a") or _val(Y, "b") or _val(Y, "c")
    if not nombre and not props:
        return None
    P = lambda pid: [f for f in props if _val(f, "p").endswith("/" + pid)]
    n_ = lambda f: _val(f, "a") or _val(f, "b") or _val(f, "c")
    ents = lambda pid: [{"q": _q(_val(f, "v")), "n": n_(f)} for f in P(pid) if n_(f) and _q_valida(_q(_val(f, "v")))]
    fecha = lambda pid: (sorted(_val(f, "v") for f in P(pid)) or [None])[0]
    matriz = ents("P749")
    filiales, vistos = [], set()
    for x in ents("P355") + [{"q": _q(_val(f, "v")), "n": n_(f)} for f in hijas]:
        if x["n"] and x["q"] not in vistos:
            vistos.add(x["q"])
            filiales.append(x)
    logo = P("P154")
    web = P("P856")
    return {
        "q": q, "nombre": nombre or q, "desc": _val(Y, "d1") or _val(Y, "d2") or "",
        "alias": [x for x in (_val(Y, "a"), _val(Y, "b")) if x],
        "tipo": [x["n"] for x in ents("P31")][:2],
        "fundada": fecha("P571"), "cierre": fecha("P576"),
        "fundadores": ents("P112"), "sede": [x["n"] for x in ents("P159")], "pais": [x["n"] for x in ents("P17")],
        "matriz": matriz, "duenos": [x for x in ents("P127") if not any(y["q"] == x["q"] for y in matriz)],
        "filiales": sorted(filiales, key=lambda x: x["n"].lower()),
        "logo": _foto_commons(urllib.parse.unquote(_val(logo[0], "v").rsplit("/", 1)[-1]), 500) if logo else None,
        "web": _val(web[0], "v") if web else None,
        "wikiEs": _val(Y, "w1"), "wikiEn": _val(Y, "w2"),
    }


# ---------------------------------------------------------------- sus películas (= filmografiaCompania)
def lista(q):
    tipos = " ".join("wd:" + x for x in WD_FILM)
    filas = sparql(f'SELECT ?f ?rol (SAMPLE(?s) AS ?sl) WHERE {{ VALUES (?prop ?rol) {{ (wdt:P272 "p") (wdt:P750 "d") }} ?f ?prop wd:{q} . '
                   f'?f wdt:P31 ?t . VALUES ?t {{ {tipos} }} OPTIONAL {{ ?f wikibase:sitelinks ?s }} }} GROUP BY ?f ?rol', hedge=HEDGE * 1.7)
    M = {}
    for b in filas:
        f = _q(_val(b, "f"))
        x = M.setdefault(f, {"q": f, "roles": [], "sl": int(_val(b, "sl") or 0)})
        if _val(b, "rol") not in x["roles"]:
            x["roles"].append(_val(b, "rol"))
    return sorted(M.values(), key=lambda x: -x["sl"])


def detalles(T):
    filas = sparql(
        f'SELECT ?f (MIN(?a) AS ?anio) (SAMPLE(?i) AS ?imdb) (SAMPLE(?es) AS ?tes) (SAMPLE(?en) AS ?ten) (SAMPLE(?mu) AS ?tmu) (SAMPLE(?wn) AS ?w) '
        f'(GROUP_CONCAT(DISTINCT ?dd; separator="|") AS ?dirs) WHERE {{ VALUES ?f {{ {" ".join("wd:" + x["q"] for x in T)} }} '
        f'OPTIONAL {{ ?f wdt:P577 ?d BIND(YEAR(?d) AS ?a) }} OPTIONAL {{ ?f wdt:P345 ?i }} '
        f'OPTIONAL {{ ?f rdfs:label ?es FILTER(LANG(?es) = "es") }} OPTIONAL {{ ?f rdfs:label ?en FILTER(LANG(?en) = "en") }} OPTIONAL {{ ?f rdfs:label ?mu FILTER(LANG(?mu) = "mul") }} '
        f'OPTIONAL {{ ?wa schema:about ?f ; schema:isPartOf <https://en.wikipedia.org/> ; schema:name ?wn }} '
        f'OPTIONAL {{ ?f wdt:P57 ?di . ?di rdfs:label ?dn FILTER(LANG(?dn) = "en") BIND(CONCAT(STRAFTER(STR(?di), "entity/"), "=", ?dn) AS ?dd) }} }} GROUP BY ?f')
    D = {_q(_val(b, "f")): b for b in filas}
    out = []
    for x in T:
        b = D.get(x["q"], {})
        w = _val(b, "w")
        t = _val(b, "tes") or _val(b, "ten") or _val(b, "tmu") or re.sub(r"\s*\((?:\d{4} )?film\)$", "", w or "", flags=re.I)
        if not t:
            continue
        dirs = []
        for s in (_val(b, "dirs") or "").split("|"):
            if "=" in s:
                dq, n = s.split("=", 1)
                dirs.append({"q": dq, "n": n})
        anio = _val(b, "anio")
        out.append({"q": x["q"], "t": t, "anio": int(float(anio)) if anio else None, "i": _val(b, "imdb"), "sl": x["sl"], "roles": x["roles"], "dirs": dirs[:3], "w": w})
    return out


def resumen_lista(todas):
    return {"total": len(todas), "prod": sum("p" in x["roles"] for x in todas), "dist": sum("d" in x["roles"] for x in todas)}


# ---------------------------------------------------------------- premios de sus películas (filas en bruto; app/companias.js los clasifica)
def premios(q):
    filas = sparql(f"SELECT ?f ?pr ?g WHERE {{ {{ ?f wdt:P272 wd:{q} }} UNION {{ ?f wdt:P750 wd:{q} }} "
                   f"{{ ?f wdt:P166 ?pr BIND(1 AS ?g) }} UNION {{ ?f wdt:P1411 ?pr BIND(0 AS ?g) }} }}")
    F = [[_q(_val(b, "f")), _q(_val(b, "pr")), 1 if _val(b, "g") == "1" else 0] for b in filas]
    ids = sorted({x[1] for x in F})
    nombres = {}
    lotes = [ids[i:i + 250] for i in range(0, len(ids), 250)]

    def uno(L):
        return sparql(f'SELECT ?x (SAMPLE(?es) AS ?a) (SAMPLE(?en) AS ?b) WHERE {{ VALUES ?x {{ {" ".join("wd:" + x for x in L)} }} '
                      f'OPTIONAL {{ ?x rdfs:label ?es FILTER(LANG(?es) = "es") }} OPTIONAL {{ ?x rdfs:label ?en FILTER(LANG(?en) = "en") }} }} GROUP BY ?x')
    for fs in [_pool.submit(uno, L) for L in lotes]:
        try:
            for b in fs.result():
                nombres[_q(_val(b, "x"))] = [_val(b, "a") or "", _val(b, "b") or ""]
        except Exception:
            pass
    return {"filas": F, "nombres": nombres}


# ---------------------------------------------------------------- trabajos: se piden por partes y se guardan juntos
class _Trabajo:
    def __init__(self, q):
        self.q = q
        self.r = {}
        self.ev = {k: threading.Event() for k in ("datos", "top", "filmo", "premios")}
        self.error = {}

    def _parte(self, k, fn):
        try:
            self.r[k] = fn()
        except Exception as e:
            self.error[k] = str(e)
        finally:
            self.ev[k].set()

    def _filmo(self):
        try:
            todas = lista(self.q)
            base = resumen_lista(todas)
            L = todas[:COMP_MAX]
            primeras = detalles(L[:TOP]) if L else []
            self.r["top"] = {**base, "L": primeras, "parcial": len(L) > TOP}
            self.ev["top"].set()
            resto = [L[i:i + LOTE] for i in range(TOP, len(L), LOTE)]
            trozos = list(_pool.map(lambda T: _seguro(detalles, T), resto))
            self.r["filmo"] = {**base, "L": primeras + [x for t in trozos for x in t]}
        except Exception as e:
            self.error["filmo"] = self.error.setdefault("top", str(e))
        finally:
            self.ev["top"].set()
            self.ev["filmo"].set()

    def correr(self):
        hilos = [threading.Thread(target=self._parte, args=("datos", lambda: datos(self.q)), daemon=True),
                 threading.Thread(target=self._parte, args=("premios", lambda: premios(self.q)), daemon=True),
                 threading.Thread(target=self._filmo, daemon=True)]
        for h in hilos:
            h.start()
        for h in hilos:
            h.join()
        if all(k in self.r for k in ("datos", "filmo", "premios")) and self.r["datos"]:
            _guardar_seguro(self.q, {"v": VERSION, "t": time.time(), "datos": self.r["datos"], "filmo": self.r["filmo"], "premios": self.r["premios"]})
        with _cerrojo:
            _jobs.pop(self.q, None)


def _seguro(fn, *a):
    try:
        return fn(*a)
    except Exception:
        return []


def _archivo(q):
    return CACHE / f"{q}.json"


def _leer(q):
    try:
        d = json.loads(_archivo(q).read_text("utf-8"))
        return d if d.get("v") == VERSION else None
    except (OSError, ValueError):
        return None


def _guardar(q, d):
    CACHE.mkdir(parents=True, exist_ok=True)
    tmp = _archivo(q).with_suffix(".tmp")
    tmp.write_text(json.dumps(d, ensure_ascii=False, separators=(",", ":")), "utf-8")
    tmp.replace(_archivo(q))


def _guardar_seguro(q, d):
    try:
        _guardar(q, d)
    except OSError as e:
        print(f"  Compañías: no se ha podido guardar {q}: {e}")


def _trabajo(q):
    with _cerrojo:
        j = _jobs.get(q)
        if j:
            return j
        j = _jobs[q] = _Trabajo(q)
    threading.Thread(target=j.correr, daemon=True).start()
    return j


def fresca(q):
    d = _leer(q)
    return bool(d) and time.time() - d.get("t", 0) < DIAS * 86400


def parte(q, k, espera=90):
    """La parte k ('datos', 'top', 'filmo', 'premios') de la compañía q. {"ok":…, "copia":bool} o {"error":…}."""
    if not _q_valida(q) or k not in ("datos", "top", "filmo", "premios"):
        return {"error": "petición no válida"}
    d = _leer(q)
    if d:
        if time.time() - d.get("t", 0) > DIAS * 86400:
            _trabajo(q)  # caducada: se sirve y se renueva por detrás
        return {"ok": d["filmo" if k == "top" else k], "copia": True, "t": d.get("t")}
    j = _trabajo(q)
    j.ev[k].wait(espera)
    if k in j.r:
        return {"ok": j.r[k]}
    return {"error": j.error.get(k) or "Wikidata tarda demasiado"}


def preparar(qs, limite=15):
    """Deja en disco las que falten o hayan caducado (la actualización diaria, con las del directorio)."""
    hechas = 0
    for q in qs:
        if hechas >= limite:
            break
        if not _q_valida(q) or fresca(q):
            continue
        j = _trabajo(q)
        for e in j.ev.values():
            e.wait(300)
        hechas += 1
        time.sleep(2)
    return hechas


def del_directorio():
    """Las compañías del directorio (COMP_GRUPOS de app/companias.js), en su orden."""
    try:
        txt = (ROOT / "app" / "companias.js").read_text("utf-8")
    except OSError:
        return []
    ini = txt.find("const COMP_GRUPOS")
    fin = txt.find("];\n", ini)
    return list(dict.fromkeys(re.findall(r'\["(Q\d+)", "', txt[ini:fin])))
