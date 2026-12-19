"""Consultas a otras webs desde el PC, sin pasar por Vercel (mismo criterio que lib/notas.mjs y lib/plataformas.mjs).

- IMDb: buscador público de sugerencias (películas, personas y carteles), sin clave.
- Notas: FilmAffinity, Letterboxd y SensaCine leídas de sus fichas públicas.
- Taquilla: Box Office Mojo (tools/taquilla.py).
- Plataformas en España: JustWatch (GraphQL público, sin clave).

server.py las sirve en /api/imdb, /api/poster, /api/notas, /api/taquilla y /api/plataformas,
con una caché en memoria para no repetir consultas.
"""
import html
import json
import re
import threading
import time
import unicodedata
import urllib.parse
import urllib.error
import urllib.request
from concurrent.futures import ThreadPoolExecutor

import salud
import taquilla

UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140 Safari/537.36"


def _get(url, timeout=10, intentos=2, cabeceras=None):
    for i in range(intentos):
        try:
            req = urllib.request.Request(url, headers={"User-Agent": UA, "Accept-Language": "es-ES,es;q=0.9,en;q=0.8", **(cabeceras or {})})
            with urllib.request.urlopen(req, timeout=timeout) as r:
                return r.read().decode("utf-8", "replace")
        except Exception:
            if i + 1 >= intentos:
                raise
            time.sleep(1.2)


_FA_CERROJO = threading.Semaphore(2)  # FilmAffinity responde 429 si le llegan muchas a la vez
_FA_ULTIMA = [0.0]
_FA_PASO = threading.Lock()


def _get_fa(url):
    """Una página de FilmAffinity, como mucho 2 a la vez y 0,6 s entre peticiones; si responde 429
    (demasiadas), espera y lo intenta otra vez en lugar de dejar la película sin nota."""
    with _FA_CERROJO:
        for i in range(3):
            with _FA_PASO:
                espera = _FA_ULTIMA[0] + 0.6 - time.time()
                if espera > 0:
                    time.sleep(espera)
                _FA_ULTIMA[0] = time.time()
            try:
                return _get(url, timeout=12, intentos=1)
            except urllib.error.HTTPError as e:
                if e.code != 429 or i == 2:
                    raise
                time.sleep(4 * (i + 1))
            except Exception:
                if i == 2:
                    raise
                time.sleep(1.5)


def _num(s):
    return None if s is None else float(str(s).replace(",", "."))


# ---------------------------------------------------------------- caché en memoria
_cache = {}


def cacheado(clave, horas, fn):
    t = _cache.get(clave)
    if t and time.time() - t[0] < horas * 3600:
        return t[1]
    v = fn()
    _cache[clave] = (time.time(), v)
    if len(_cache) > 3000:  # que no crezca sin fin
        for k in sorted(_cache, key=lambda k: _cache[k][0])[:1000]:
            _cache.pop(k, None)
    return v


# ---------------------------------------------------------------- IMDb
def _cartel(url, tam="SX342"):
    return re.sub(r"\._V1_.*\.jpg$", f"._V1_{tam}.jpg", url) if url else None


def sugerencias_imdb(q):
    q = str(q or "").strip().lower()[:80]
    if len(q) < 2:
        return []
    try:
        d = json.loads(_get(f"https://v3.sg.media-imdb.com/suggestion/x/{urllib.parse.quote(q)}.json", timeout=6, intentos=1))
    except Exception:
        return []
    return d.get("d") or []


def _es_peli(x):
    return str(x.get("id", "")).startswith("tt") and (not x.get("qid") or re.search(r"movie|tvMovie|short|video", x["qid"], re.I))


def limpiar_imdb(d):
    return [{"imdb": x["id"], "titulo": x.get("l"), "anio": x.get("y"), "reparto": x.get("s") or "",
             "poster": _cartel((x.get("i") or {}).get("imageUrl"))} for x in d if _es_peli(x)][:8]


OFICIOS = {"Director": "Dirección", "Actor": "Actor", "Actress": "Actriz", "Writer": "Guion", "Producer": "Producción",
           "Composer": "Música", "Cinematographer": "Fotografía", "Editor": "Montaje"}


def personas_imdb(d):
    out = []
    for x in d:
        if not str(x.get("id", "")).startswith("nm"):
            continue
        oficio, *obra = str(x.get("s") or "").split(", ")
        out.append({"imdb": x["id"], "nombre": x.get("l"), "desc": " · ".join(v for v in [OFICIOS.get(oficio, oficio), ", ".join(obra)] if v),
                    "foto": _cartel((x.get("i") or {}).get("imageUrl"), "UX240")})
    return out[:8]


def series_imdb(d):
    """Series y miniseries del buscador de IMDb (para el buscador de Filora)."""
    out = []
    for x in d:
        if not str(x.get("id", "")).startswith("tt") or not re.search(r"tvSeries|tvMiniSeries", str(x.get("qid") or "")):
            continue
        out.append({"imdb": x["id"], "titulo": x.get("l"), "anios": str(x.get("yr") or x.get("y") or "").replace("-", "–"),
                    "tipo": "Miniserie" if "Mini" in x["qid"] else "Serie", "reparto": x.get("s") or "",
                    "poster": _cartel((x.get("i") or {}).get("imageUrl"))})
    return out[:8]


def buscar_imdb(q, todo=False):
    d = cacheado(f"imdb|{str(q).lower()}", 24, lambda: sugerencias_imdb(q))
    return {"pelis": limpiar_imdb(d), "personas": personas_imdb(d), "series": series_imdb(d)} if todo else limpiar_imdb(d)


def poster_imdb(imdb=None, titulo=None, anio=None):
    exacto = imdb if imdb and re.fullmatch(r"tt\d+", imdb) else None
    q = exacto or str(titulo or "").strip().lower()[:80]
    if not q:
        return {}
    d = cacheado(f"imdb|{q}", 24, lambda: sugerencias_imdb(q))
    anio = int(anio) if str(anio or "").isdigit() else None
    pelis = [x for x in d if _es_peli(x) and (x.get("i") or {}).get("imageUrl")]
    m = next((x for x in pelis if x["id"] == exacto), None) if exacto else next((x for x in pelis if not anio or not x.get("y") or abs(x["y"] - anio) <= 1), None)
    return {"poster": _cartel(m["i"]["imageUrl"]), "imdb": m["id"]} if m else {}


# ---------------------------------------------------------------- notas en otras webs
def sinopsis_fa(h):
    """La sinopsis de la ficha de FilmAffinity, sin la firma «(FILMAFFINITY)»."""
    m = re.search(r'itemprop="description"[^>]*>(.*?)</', h, re.S) or re.search(r"<dt>Sinopsis</dt>\s*<dd[^>]*>(.*?)</dd>", h, re.S)
    if not m:
        return None
    import html as _h
    t = _h.unescape(re.sub(r"<[^>]+>", " ", m.group(1)))
    t = re.sub(r"\s+", " ", re.sub(r"\(\s*FILMAFFINITY\s*\)", "", t, flags=re.I)).strip()
    return t or None


def leer_fa(h):
    v = re.search(r'itemprop="ratingValue" content="([\d.,]+)"', h) or re.search(r'id="movie-rat-avg"[^>]*>\s*([\d.,]+)', h)
    n = re.search(r'itemprop="ratingCount" content="(\d+)"', h) or re.search(r'id="movie-count-rat"[^>]*>[^\d]*([\d.]+)', h)
    sin = sinopsis_fa(h)
    if not v:
        return {"sinopsis": sin} if sin else None
    return {"v": _num(v.group(1)), "n": int(n.group(1).replace(".", "")) if n else None, **({"sinopsis": sin} if sin else {})}


def leer_lb(h):
    v = re.search(r'"ratingValue":([\d.]+)', h)
    n = re.search(r'"ratingCount":(\d+)', h)
    return {"v": round(_num(v.group(1)), 2), "n": int(n.group(1)) if n else None} if v else None


def leer_sc(h):
    t = re.sub(r"<style[\s\S]*?</style>|<script[\s\S]*?</script>", " ", h[:400000])
    t = re.sub(r"\s+", " ", re.sub(r"<[^>]+>", " ", t))
    m, u = re.search(r"\bMedios (\d,\d)\b", t), re.search(r"\bUsuarios (\d,\d)\b", t)
    return {"prensa": _num(m.group(1)) if m else None, "usuarios": _num(u.group(1)) if u else None} if m or u else None


def _ld_rating(h):
    """aggregateRating del JSON-LD de la página (Metacritic y TMDb lo traen)."""
    for m in re.finditer(r'<script type="application/ld\+json"[^>]*>(.*?)</script>', h, re.S):
        try:
            d = json.loads(m.group(1))
        except Exception:
            continue
        for x in d if isinstance(d, list) else [d]:
            r = isinstance(x, dict) and x.get("aggregateRating")
            if r and r.get("ratingValue") is not None:
                return r, x
    return None, None


def leer_mc(h):
    """Metacritic: Metascore (0-100, crítica profesional) y cuántas críticas lo forman."""
    r, _ = _ld_rating(h)
    if not r:
        return None
    n = r.get("reviewCount") or r.get("ratingCount")
    return {"v": int(round(float(r["ratingValue"]))), "n": int(n) if n else None}


def _ok_mc(mc):  # «movie/slug» o, para series, «tv/slug»
    return mc if mc and re.fullmatch(r"(movie|tv)/[a-z0-9-]{1,120}", str(mc)) else None


def _ok_tm(tm):  # id de TMDb; las series van con «tv:» delante («tv:1396»)
    return str(tm) if tm and re.fullmatch(r"(tv:)?\d{1,9}", str(tm)) else None


def notas_externas(fa=None, lb=None, ac=None, mc=None, tm=None):
    """{fa:{v,n}, lb:{v,n}, sc:{prensa,usuarios}, mc:{v 0-100,n}, tm:{v,n}} con lo que responda; las webs que fallan se omiten."""
    fa = fa if fa and re.fullmatch(r"\d{3,7}", str(fa)) else None
    lb = lb if lb and re.fullmatch(r"[a-z0-9-]{1,120}", str(lb)) else None
    ac = ac if ac and re.fullmatch(r"s?\d{2,10}", str(ac)) else None  # «s3517»: serie de SensaCine
    mc, tm = _ok_mc(mc), _ok_tm(tm)
    tareas = {k: v for k, v in {
        "fa": fa and (f"https://www.filmaffinity.com/es/film{fa}.html", leer_fa),
        "lb": lb and (f"https://letterboxd.com/film/{lb}/", leer_lb),
        "sc": ac and ((f"https://www.sensacine.com/series/serie-{ac[1:]}/" if str(ac).startswith("s") else f"https://www.sensacine.com/peliculas/pelicula-{ac}/"), leer_sc),
        "mc": mc and (f"https://www.metacritic.com/{mc}/", leer_mc),
    }.items() if v}

    FUENTE = {"fa": "filmaffinity", "lb": "letterboxd", "sc": "sensacine", "mc": "metacritic", "tm": "tmdb"}

    def una(kv):
        k, (url, leer) = kv
        try:
            r = leer(_get_fa(url) if k == "fa" else _get_mc(url) if k == "mc" else _get(url, timeout=10))
        except Exception as e:
            salud.anotar(FUENTE[k], "error", e)  # el panel «Estado de Filora» avisa si hoy no sale ninguna
            return None
        if k == "mc" and not r:  # la ficha existe pero aún no tiene Metascore (menos de 4 críticas): no es un fallo
            return "TBD"
        salud.anotar(FUENTE[k], "ok" if r else "vacio", None if r else "la página no trae la nota (¿ha cambiado?)")
        return r

    with ThreadPoolExecutor(max_workers=5) as ex:
        fut_tm = ex.submit(tmdb_peli, tm) if tm else None
        res = dict(zip(tareas, ex.map(una, tareas.items())))
        t = fut_tm.result() if fut_tm else None
    if t and t.get("v") is not None:
        res["tm"] = {"v": t["v"], "n": t["n"]}
    tbd = res.get("mc") == "TBD"
    if tbd:
        res.pop("mc")
    # la sinopsis en español va aparte: la de FilmAffinity y, si no, la de TMDb
    f = res.get("fa") or {}
    sin = f.pop("sinopsis", None) or (t or {}).get("sinopsis")
    if f.get("v") is None:
        res.pop("fa", None)
    out = {k: v for k, v in res.items() if v}
    if sin:
        out["sinopsis"] = sin
    if tbd:
        out["mcTbd"] = True  # con ficha en Metacritic pero sin Metascore todavía
    return out


def notas(fa=None, lb=None, ac=None, mc=None, tm=None):
    mc, tm = _ok_mc(mc), _ok_tm(tm)
    clave = f"notas|{fa}|{lb}|{ac}|{mc}|{tm}"
    out = cacheado(clave, 24, lambda: notas_externas(fa, lb, ac, mc, tm))
    if len([k for k in out if k not in ("sinopsis", "mcTbd")]) + bool(out.get("mcTbd")) < len([x for x in (fa, lb, ac, mc, tm if hay_tmdb() else None) if x]):  # incompleta: se reintenta pronto
        _cache[clave] = (time.time() - 24 * 3600 + 300, out)
    return out


# ---------------------------------------------------------------- ids en las webs de notas (si Wikidata no los tiene)
def _url_final(url, timeout=12):
    req = urllib.request.Request(url, headers={"User-Agent": UA, "Accept-Language": "es-ES,es;q=0.9"})
    with urllib.request.urlopen(req, timeout=timeout) as r:
        return r.geturl(), r.read().decode("utf-8", "replace")


def lb_por_imdb(imdb):
    """Letterboxd redirige /imdb/tt…/ a la ficha de la película: de ahí sale su identificador."""
    if not re.fullmatch(r"tt\d+", str(imdb or "")):
        return None
    # dic-2026: Letterboxd responde 403 (control anti-robots) a /imdb/…: primero Wikidata (P6127 por P345, con su copia en disco)
    i = lb_por_wikidata(imdb)
    if i:
        return i
    try:
        url, _ = _url_final(f"https://letterboxd.com/imdb/{imdb}/")
    except Exception:
        return None
    m = re.search(r"letterboxd\.com/film/([a-z0-9-]+)/?$", url)
    return m.group(1) if m else None


def lb_por_wikidata(imdb):
    try:
        import wmcache
        q = 'SELECT ?lb WHERE { ?f wdt:P345 "%s" ; wdt:P6127 ?lb } LIMIT 1' % imdb
        code, data, _ = wmcache.leer("https://query.wikidata.org/sparql?format=json&query=" + urllib.parse.quote(q))
        b = json.loads(data)["results"]["bindings"] if code == 200 else []
        return b[0]["lb"]["value"] if b else None
    except Exception:
        return None


# ---------------------------------------------------------------- TMDb (API oficial, con la clave gratuita de Ajustes)
def _clave_tmdb():
    import os
    if os.environ.get("TMDB_KEY"):
        return os.environ["TMDB_KEY"].strip()
    try:
        from rutas import CFG_PATH
        return (json.loads(CFG_PATH.read_text(encoding="utf-8")) or {}).get("tmdbKey") or None
    except Exception:
        return None


def hay_tmdb():
    return bool(_clave_tmdb())


def _api_tmdb(ruta, **params):
    """GET a la API v3 de TMDb. Vale la «clave de API» (v3) o el «token de lectura» (v4, largo)."""
    k = _clave_tmdb()
    if not k:
        return None
    cab = {"Accept": "application/json"}
    if len(k) > 40:
        cab["Authorization"] = f"Bearer {k}"
    else:
        params["api_key"] = k
    url = f"https://api.themoviedb.org/3{ruta}?{urllib.parse.urlencode(params)}"
    return json.loads(_get(url, timeout=10, intentos=2, cabeceras=cab))


def tmdb_peli(tm=None, imdb=None, serie=False):
    """{id, v, n, sinopsis} de TMDb: nota de sus usuarios (0-10), votos y sinopsis en español de España."""
    tm, imdb = _ok_tm(tm), imdb if re.fullmatch(r"tt\d+", str(imdb or "")) else None
    if not (tm or imdb) or not hay_tmdb():
        return None

    def pedir():
        try:
            if tm:
                d = _api_tmdb(f"/tv/{tm[3:]}" if tm.startswith("tv:") else f"/movie/{tm}", language="es-ES")
            else:
                f = _api_tmdb(f"/find/{imdb}", external_source="imdb_id", language="es-ES") or {}
                d = ((f.get("tv_results") if serie else f.get("movie_results")) or [None])[0]
                if d and serie:
                    d = {**d, "id": f"tv:{d['id']}"}
        except Exception as e:
            salud.anotar("tmdb", "error", e)
            raise
        if not d or not d.get("id"):
            salud.anotar("tmdb", "ok")
            return {}
        salud.anotar("tmdb", "ok")
        n = int(d.get("vote_count") or 0)
        return {"id": str(d["id"]), "v": round(float(d.get("vote_average") or 0), 2) if n else None, "n": n or None,
                "sinopsis": (d.get("overview") or "").strip() or None}
    try:
        return cacheado(f"tmdb|{tm}|{imdb}|{serie}", 24, pedir) or None
    except Exception:
        return None


def reparto_tmdb(imdb=None, tm=None, serie=False):
    """Reparto completo con el personaje de cada uno (API oficial de TMDb, /credits; en series /aggregate_credits):
    [{n, p, f}] por orden de créditos (n = actor, p = personaje, f = foto). Sin clave de TMDb, None."""
    if not hay_tmdb():
        return None
    tm = _ok_tm(tm) or (tm_por_imdb(imdb, serie) if re.fullmatch(r"tt\d+", str(imdb or "")) else None)
    if not tm:
        return []
    serie = serie or str(tm).startswith("tv:")
    ruta = f"/tv/{str(tm)[3:]}/aggregate_credits" if serie else f"/movie/{tm}/credits"

    def pedir():
        d = _api_tmdb(ruta, language="es-ES") or {}
        out = []
        for c in sorted(d.get("cast") or [], key=lambda c: c.get("order", 999))[:80]:
            pj = c.get("character") or "; ".join(r.get("character") for r in (c.get("roles") or []) if r.get("character"))
            pj = re.sub(r"\s*\((?:voice|uncredited|as [^)]*)\)", "", pj or "", flags=re.I).strip()
            if c.get("name"):
                out.append({k: v for k, v in {"n": c["name"], "p": pj or None,
                            "f": f"https://image.tmdb.org/t/p/w185{c['profile_path']}" if c.get("profile_path") else None}.items() if v})
        return out
    try:
        return cacheado(f"tmrep|{tm}", 72, pedir)
    except Exception as e:
        salud.anotar("tmdb", "error", e)
        return None


def tm_por_imdb(imdb, serie=False):
    """Id de TMDb de una película (o de una serie: «tv:1396») por su id de IMDb (API /find)."""
    r = tmdb_peli(imdb=imdb, serie=serie)
    return r and r.get("id")


def _slug_mc(t, guiones=False):
    """Dirección de Metacritic a partir del título. Metacritic a veces deja « - » como «---»
    («star-wars-episode-iv---a-new-hope») y otras lo junta («mission-impossible-dead-reckoning-part-one»)."""
    import unicodedata
    t = unicodedata.normalize("NFKD", str(t)).encode("ascii", "ignore").decode().lower()
    t = re.sub(r"['’.]", "", t.replace("&", "and"))
    if guiones:
        t = re.sub(r"[^a-z0-9 -]+", "", t)
        return re.sub(r" ", "-", re.sub(r" +", " ", t).strip()).strip("-")[:120]
    return re.sub(r"[^a-z0-9]+", "-", t).strip("-")[:120]


_MC_CERROJO = threading.Semaphore(3)


def _get_mc(url):
    """Una ficha de Metacritic, como mucho 3 a la vez; si responde 429 o falla, espera y lo intenta otra vez."""
    with _MC_CERROJO:
        for i in range(3):
            try:
                return _get(url, timeout=12, intentos=1)
            except urllib.error.HTTPError as e:
                if e.code in (404, 410) or i == 2:
                    raise
                time.sleep(4 * (i + 1) if e.code == 429 else 1.5)
            except Exception:
                if i == 2:
                    raise
                time.sleep(1.5)


class McNoResponde(Exception):
    """Metacritic no respondió (no es que no tenga la película): no hay que dar la búsqueda por hecha."""


def _mc_pagina(cand, tipo="movie"):
    """La ficha de Metacritic o None si no existe (404). Un fallo de red o un 429 lanza McNoResponde."""
    for i in range(2):
        try:
            return _get(f"https://www.metacritic.com/{tipo}/{cand}/", timeout=12, intentos=1)
        except urllib.error.HTTPError as e:
            if e.code in (404, 410):
                return None
            if i:
                raise McNoResponde(str(e))
            time.sleep(3 if e.code == 429 else 1.2)
        except Exception as e:
            if i:
                raise McNoResponde(str(e))
            time.sleep(1.2)


def _mc_anio(h):
    _, x = _ld_rating(h)
    if x is not None:
        return str(x.get("datePublished") or "")[:4]
    m = re.search(r'"datePublished":"(\d{4})', h)  # sin Metascore todavía
    return m.group(1) if m else ""


def _anio_vale(fecha, anio):
    return not anio or not str(fecha).isdigit() or abs(int(fecha) - int(anio)) <= 1


def mc_resultados(q, tipo="movie"):
    """Buscador de Metacritic (películas, o series con tipo="tv"): [(slug, título, año)] en el orden en que los da."""
    h = _get("https://www.metacritic.com/search/" + urllib.parse.quote(str(q)[:100].replace("/", " ")) + f"/?category={1 if tipo == 'tv' else 2}", timeout=12, intentos=2)
    out = []
    for b in h.split('data-testid="search-item"')[1:15]:
        m = re.search(r'href="/%s/([a-z0-9-]{1,120})/"' % tipo, b[:3000])
        if not m:
            continue
        txt = re.sub(r"\s+", " ", html.unescape(re.sub(r"<[^>]+>", " ", b[:20000]))).strip()
        y = re.search(r"\b[A-Z][a-z]{2} \d{1,2}, ((?:19|20)\d\d)\b", txt) or re.search(r"\b((?:19|20)\d\d)\b", txt)
        tit = re.split(r"\s+(?:movie|tv show|tv)\s+", txt.lstrip("> "), maxsplit=1)[0].strip()
        out.append((m.group(1), tit, y.group(1) if y else ""))
    return out


def mc_buscar(imdb=None, titulo=None, anio=None, tipo="movie"):
    """Metacritic: su dirección es el título en inglés («movie/parasite»; si se repite, «-año»).
    El título en inglés sale del buscador de IMDb; se prueban las dos formas de escribir la dirección
    y, si no está, su buscador (Dune de 2021 es «Dune: Part One»). Se comprueba el año.
    None = Metacritic no la tiene; McNoResponde = no se pudo saber (se vuelve a intentar otro día)."""
    nombres = []
    if re.fullmatch(r"tt\d+", str(imdb or "")):
        d = cacheado(f"imdb|{imdb}", 24, lambda: sugerencias_imdb(imdb))
        x = next((x for x in d if x.get("id") == imdb), None)
        if x:
            nombres.append(x.get("l"))
            anio = anio or x.get("y")
    nombres.append(titulo)
    nombres = [n for n in nombres if n]
    vistos, fallo = set(), None
    for n in nombres:
        for s in (_slug_mc(n), _slug_mc(n, True)):
            if not s:
                continue
            for cand in [s] + ([f"{s}-{anio}"] if anio else []):
                if cand in vistos:
                    continue
                vistos.add(cand)
                try:
                    h = _mc_pagina(cand, tipo)
                except McNoResponde as e:
                    fallo = e
                    continue
                if h and _anio_vale(_mc_anio(h), anio):
                    return f"{tipo}/{cand}"
    # el buscador: mismo título (o que lo contenga) y año ±1
    def norm(t):
        return _slug_mc(t).replace("-", "")
    for n in nombres:
        try:
            res = mc_resultados(n, tipo)
        except Exception as e:
            fallo = e
            continue
        buenos = [r for r in res if r[2] and _anio_vale(r[2], anio)] if anio else res[:1]
        k = norm(n)
        for slug, tit, _ in sorted(buenos, key=lambda r: (norm(r[1]) != k, not (k and (k in norm(r[1]) or norm(r[1]) in k)))):
            if k and (k in norm(tit) or norm(tit) in k):
                return f"{tipo}/{slug}"
    if fallo:
        raise McNoResponde(str(fallo))
    return None


def _anio_cerca(texto, anio):
    return not anio or any(abs(int(y) - int(anio)) <= 1 for y in re.findall(r"\b(?:19|20)\d\d\b", texto))


def sc_buscar(titulo, anio=None):
    """SensaCine: primer resultado del buscador del año correcto (id de AlloCiné)."""
    import base64
    try:
        h = _get("https://www.sensacine.com/buscar/?q=" + urllib.parse.quote(str(titulo)[:100]), timeout=12)
    except Exception:
        return None
    for blk in h.split('<li class="mdl"')[1:12]:
        m = re.search(r'data-entity-id="([^"]+)"', blk)
        if not m:
            continue
        try:
            d = base64.b64decode(m.group(1)).decode()
        except Exception:
            continue
        if d.startswith("Movie:") and _anio_cerca(re.sub(r"<[^>]+>", " ", blk), anio):
            return d.split(":", 1)[1]
    return None


def fa_buscar(titulo, anio=None):
    """FilmAffinity: si el buscador va directo a la ficha, su id; si no, el primer resultado del año correcto."""
    try:
        url, h = _url_final("https://www.filmaffinity.com/es/search.php?stext=" + urllib.parse.quote(str(titulo)[:100]))
    except Exception:
        return None
    m = re.search(r"/es/film(\d+)\.html", url)
    if m:
        return m.group(1)
    for m in re.finditer(r"/es/film(\d+)\.html", h):
        if _anio_cerca(re.sub(r"<[^>]+>", " ", h[m.end():m.end() + 1500]), anio):
            return m.group(1)
    return None


def ids_notas(titulo=None, anio=None, imdb=None, tiene=None):
    """Los ids que falten de FilmAffinity, Letterboxd, SensaCine (allocine), Metacritic y TMDb."""
    tiene = tiene or {}
    def buscar():
        out = {}
        if not tiene.get("letterboxd"):
            out["letterboxd"] = lb_por_imdb(imdb)
        if not tiene.get("tmdb"):
            out["tmdb"] = tm_por_imdb(imdb)
        if not tiene.get("metacritic") and (imdb or titulo):
            try:
                out["metacritic"] = mc_buscar(imdb, titulo, anio)
            except McNoResponde:
                out["_reintentar"] = True  # Metacritic no respondió: no se da por buscada
        if titulo and not tiene.get("allocine"):
            out["allocine"] = sc_buscar(titulo, anio)
        if titulo and not tiene.get("filmaffinity"):
            out["filmaffinity"] = fa_buscar(titulo, anio)
        return {k: v for k, v in out.items() if v}
    clave = f"ids|{titulo}|{anio}|{imdb}|{sorted(k for k, v in tiene.items() if v)}"
    out = cacheado(clave, 24 * 7, buscar)
    if out.get("_reintentar"):
        _cache.pop(clave, None)
    return out


# ---------------------------------------------------------------- taquilla
def taquilla_imdb(imdb):
    if not re.fullmatch(r"tt\d+", str(imdb or "")):
        return {}
    def pedir():
        try:
            r = taquilla.consultar(imdb)
        except Exception as e:
            salud.anotar("boxofficemojo", "error", e)
            raise
        salud.anotar("boxofficemojo", "ok")  # sin ficha (None) también es una respuesta válida
        return {k: v for k, v in (r or {}).items() if v}
    return cacheado(f"taq|{imdb}", 24 * 7, pedir)


def taquilla_detalle(imdb):
    """Todo lo de Box Office Mojo para la pestaña «Taquilla»: lanzamientos, países, mercados y fines de semana."""
    if not re.fullmatch(r"tt\d+", str(imdb or "")):
        return {}
    return cacheado(f"taqd|{imdb}", 24 * 3, lambda: taquilla.detalle(imdb))


# ---------------------------------------------------------------- plataformas (JustWatch)
TIPOS = {"FLATRATE": "suscripcion", "FREE": "gratis", "ADS": "gratis", "RENT": "alquiler", "BUY": "compra"}
ORDEN = ["suscripcion", "gratis", "alquiler", "compra"]


def _sin_acentos(s):
    s = unicodedata.normalize("NFKD", str(s or "")).encode("ascii", "ignore").decode().lower()
    return re.sub(r"[^a-z0-9]+", " ", s).strip()


def elegir_ofertas(edges, titulo=None, anio=None):
    nodos = [e.get("node") for e in edges or [] if (e.get("node") or {}).get("content")]
    t = _sin_acentos(titulo)
    cerca = lambda x: not anio or not x["content"].get("originalReleaseYear") or abs(x["content"]["originalReleaseYear"] - anio) <= 1
    n = next((x for x in nodos if cerca(x) and (not t or _sin_acentos(x["content"].get("title")) == t)), None) or next((x for x in nodos if cerca(x)), None)
    if not n:
        return []
    # por plataforma y tipo, una sola oferta: el precio más barato, el enlace para verla y el logotipo
    vistas = {}
    jw = "https://www.justwatch.com" + n["content"]["fullPath"] if n["content"].get("fullPath") else None
    for o in n.get("offers") or []:
        tipo = TIPOS.get(o.get("monetizationType"))
        paq = o.get("package") or {}
        nombre = re.sub(r" (Standard with Ads|with Ads|Amazon Channel|Apple TV Channel)$", "", str(paq.get("clearName") or "").strip(), flags=re.I).strip()
        if not (tipo and nombre):
            continue
        precio = o.get("retailPriceValue") if isinstance(o.get("retailPriceValue"), (int, float)) else None
        icono = "https://images.justwatch.com" + paq["icon"].replace("{profile}", "s100").replace("{format}", "webp") if paq.get("icon") else None
        x = vistas.get(f"{nombre}|{tipo}")
        if not x:
            vistas[f"{nombre}|{tipo}"] = {k: v for k, v in {"plataforma": nombre, "tipo": tipo, "precio": precio, "url": o.get("standardWebURL"), "icono": icono, "jw": jw}.items() if v is not None}
        elif precio is not None and (x.get("precio") is None or precio < x["precio"]):
            x["precio"] = precio
    return sorted(vistas.values(), key=lambda x: (ORDEN.index(x["tipo"]), x.get("precio") or 0))


def plataformas(titulo, anio=None, serie=False):
    if not titulo:
        return []
    anio = int(anio) if str(anio or "").isdigit() else None

    def pedir():
        query = ('query($q:String!){popularTitles(country:ES,first:5,filter:{searchQuery:$q,objectTypes:[%s]}){edges{node{... on MovieOrShow{'
                 'content(country:ES,language:"es"){title originalReleaseYear fullPath} offers(country:ES,platform:WEB){monetizationType retailPriceValue standardWebURL package{clearName icon}}}}}}}') % ("SHOW" if serie else "MOVIE")
        req = urllib.request.Request("https://apis.justwatch.com/graphql", method="POST",
                                     data=json.dumps({"query": query, "variables": {"q": str(titulo)[:100]}}).encode(),
                                     headers={"Content-Type": "application/json", "User-Agent": "Mozilla/5.0"})
        with urllib.request.urlopen(req, timeout=10) as r:
            d = json.loads(r.read().decode("utf-8"))
        return elegir_ofertas((((d.get("data") or {}).get("popularTitles")) or {}).get("edges"), titulo, anio)
    return cacheado(f"plat|{titulo}|{anio}|{serie}", 24, pedir)


# ---------------------------------------------------------------- catálogo de las plataformas (Colección · Por ver)
# JustWatch: películas de las plataformas elegidas, con filtros de tipo, género, años y nota de IMDb; páginas de 100.
JW_TIPOS = {"suscripcion": ["FLATRATE"], "gratis": ["FREE", "ADS"], "alquiler": ["RENT"], "compra": ["BUY"]}
JW_ORDEN = {"popular": "POPULAR", "imdb": "IMDB_SCORE", "nuevas": "RELEASE_YEAR", "titulo": "ALPHABETICAL"}
JW_CAMPOS = ('id ... on MovieOrShow{content(country:ES,language:"es"){title originalTitle originalReleaseYear runtime fullPath posterUrl '
             'genres{shortName} productionCountries credits(role:DIRECTOR){name} externalIds{imdbId} scoring{imdbScore imdbVotes}} '
             'offers(country:ES,platform:WEB){monetizationType retailPriceValue package{shortName}}}')


def _jw(query, variables=None):
    req = urllib.request.Request("https://apis.justwatch.com/graphql", method="POST",
                                 data=json.dumps({"query": query, "variables": variables or {}}).encode(),
                                 headers={"Content-Type": "application/json", "User-Agent": "Mozilla/5.0"})
    try:
        with urllib.request.urlopen(req, timeout=20) as r:
            d = json.loads(r.read().decode("utf-8"))
        if d.get("errors"):
            raise RuntimeError(d["errors"][0].get("message"))
    except Exception as e:
        salud.anotar("justwatch", "error", e)
        raise
    salud.anotar("justwatch", "ok")
    return d["data"]


def _jw_peli(n):
    c = n.get("content") or {}
    pl, vistos = [], set()
    for o in n.get("offers") or []:
        k = (o.get("package") or {}).get("shortName")
        t = next((t for t, ms in JW_TIPOS.items() if o.get("monetizationType") in ms), None)
        if not k or not t:
            continue
        if (k, t) in vistos:
            x = next(x for x in pl if x["k"] == k and x["t"] == t)
            if o.get("retailPriceValue") is not None and (x.get("pr") is None or o["retailPriceValue"] < x["pr"]):
                x["pr"] = o["retailPriceValue"]
            continue
        vistos.add((k, t))
        pl.append({"k": k, "t": t, **({"pr": o["retailPriceValue"]} if o.get("retailPriceValue") is not None else {})})
    sc = c.get("scoring") or {}
    return {k: v for k, v in {
        "jid": n.get("id"), "t": c.get("title"), "o": c.get("originalTitle"), "a": c.get("originalReleaseYear"), "d": c.get("runtime"),
        "p": "https://images.justwatch.com" + c["posterUrl"].replace("{profile}", "s332").replace("{format}", "webp") if c.get("posterUrl") else None,
        "g": [g["shortName"] for g in c.get("genres") or []], "c": c.get("productionCountries") or [],
        "dir": [x["name"] for x in c.get("credits") or []][:2], "tt": (c.get("externalIds") or {}).get("imdbId"),
        "i": [sc["imdbScore"], sc.get("imdbVotes") or 0] if sc.get("imdbScore") else None,
        "jw": "https://www.justwatch.com" + c["fullPath"] if c.get("fullPath") else None, "pl": pl,
    }.items() if v not in (None, [], "")}


def _codigos(texto, patron=r"[a-z0-9]{2,4}"):
    return [x for x in str(texto or "").split(",") if re.fullmatch(patron, x)][:20]


def explorar(pk="", tipo="", gen="", desde=None, hasta=None, imdb=None, votos=None, orden="popular", q="", n=100, tras="", pais=""):
    """Una página del catálogo: {total, tras (siguiente página o null), items}."""
    f = ["objectTypes:[MOVIE]"]
    pks = _codigos(pk)
    if pks:
        f.append("packages:" + json.dumps(pks))
    ms = sorted({m for t in str(tipo or "").split(",") for m in JW_TIPOS.get(t, [])})
    if ms:
        f.append("monetizationTypes:[" + ",".join(ms) + "]")
    gs = _codigos(gen, r"[a-z]{3}")
    if gs:
        f.append("genres:" + json.dumps(gs))
    if str(desde or "").isdigit() or str(hasta or "").isdigit():
        f.append("releaseYear:{" + ",".join(x for x in [f"min:{int(desde)}" if str(desde or "").isdigit() else "", f"max:{int(hasta)}" if str(hasta or "").isdigit() else ""] if x) + "}")
    if imdb:
        try:
            f.append(f"imdbScore:{{min:{float(imdb):.1f}}}")
        except ValueError:
            pass
    f.append(f"imdbVotes:{{min:{int(votos) if str(votos or '').isdigit() else 500}}}")
    ps = [x for x in str(pais or "").upper().split(",") if re.fullmatch(r"[A-Z]{2}", x)][:10]
    if ps:
        f.append("productionCountries:" + json.dumps(ps))
    if q:
        f.append("searchQuery:" + json.dumps(str(q)[:80]))
    n = max(1, min(100, int(n) if str(n).isdigit() else 100))
    tras = tras if re.fullmatch(r"[A-Za-z0-9=+/_-]{0,40}", str(tras or "")) else ""
    query = ("query{popularTitles(country:ES,first:%d%s,sortBy:%s,filter:{%s}){totalCount pageInfo{endCursor hasNextPage} edges{node{%s}}}}"
             % (n, f',after:{json.dumps(tras)}' if tras else "", JW_ORDEN.get(orden, "POPULAR"), ",".join(f), JW_CAMPOS))

    def pedir():
        d = _jw(query)["popularTitles"]
        return {"total": d.get("totalCount") or 0, "tras": d["pageInfo"]["endCursor"] if d["pageInfo"].get("hasNextPage") else None,
                "items": [_jw_peli(e["node"]) for e in d.get("edges") or []]}
    return cacheado("explorar|" + query, 6, pedir)


def novedades(pk="", dias=7):
    """Lo que ha llegado a esas plataformas en los últimos días (más reciente primero)."""
    from datetime import date, timedelta
    pks = _codigos(pk)
    filtro = "objectTypes:[MOVIE]" + (",packages:" + json.dumps(pks) if pks else "")

    def pedir():
        out, vistos = [], set()
        for i in range(max(1, min(14, int(dias)))):
            dia = (date.today() - timedelta(days=i)).isoformat()
            try:
                d = _jw('query{newTitles(country:ES,date:"%s",first:40,filter:{%s}){edges{node{%s}}}}' % (dia, filtro, JW_CAMPOS))["newTitles"]
            except Exception:
                continue
            for e in d.get("edges") or []:
                x = _jw_peli(e["node"])
                if x.get("jid") not in vistos and (x.get("d") or 90) >= 60:
                    vistos.add(x.get("jid"))
                    out.append({**x, "nueva": dia})
            if len(out) >= 40:
                break
        return out[:40]
    return cacheado(f"novedades|{','.join(pks)}|{dias}", 6, pedir)

