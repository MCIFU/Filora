"""Consultas a otras webs desde el PC, sin pasar por Vercel (mismo criterio que lib/notas.mjs y lib/plataformas.mjs).

- IMDb: buscador público de sugerencias (películas, personas y carteles), sin clave.
- Notas: FilmAffinity, Letterboxd y SensaCine leídas de sus fichas públicas.
- Taquilla: Box Office Mojo (tools/taquilla.py).
- Plataformas en España: JustWatch (GraphQL público, sin clave).

server.py las sirve en /api/imdb, /api/poster, /api/notas, /api/taquilla y /api/plataformas,
con una caché en memoria para no repetir consultas.
"""
import json
import re
import time
import unicodedata
import urllib.parse
import urllib.request
from concurrent.futures import ThreadPoolExecutor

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


def buscar_imdb(q, todo=False):
    d = cacheado(f"imdb|{str(q).lower()}", 24, lambda: sugerencias_imdb(q))
    return {"pelis": limpiar_imdb(d), "personas": personas_imdb(d)} if todo else limpiar_imdb(d)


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
def leer_fa(h):
    v = re.search(r'itemprop="ratingValue" content="([\d.,]+)"', h) or re.search(r'id="movie-rat-avg"[^>]*>\s*([\d.,]+)', h)
    n = re.search(r'itemprop="ratingCount" content="(\d+)"', h) or re.search(r'id="movie-count-rat"[^>]*>[^\d]*([\d.]+)', h)
    return {"v": _num(v.group(1)), "n": int(n.group(1).replace(".", "")) if n else None} if v else None


def leer_lb(h):
    v = re.search(r'"ratingValue":([\d.]+)', h)
    n = re.search(r'"ratingCount":(\d+)', h)
    return {"v": round(_num(v.group(1)), 2), "n": int(n.group(1)) if n else None} if v else None


def leer_sc(h):
    t = re.sub(r"<style[\s\S]*?</style>|<script[\s\S]*?</script>", " ", h[:400000])
    t = re.sub(r"\s+", " ", re.sub(r"<[^>]+>", " ", t))
    m, u = re.search(r"\bMedios (\d,\d)\b", t), re.search(r"\bUsuarios (\d,\d)\b", t)
    return {"prensa": _num(m.group(1)) if m else None, "usuarios": _num(u.group(1)) if u else None} if m or u else None


def notas_externas(fa=None, lb=None, ac=None):
    """{fa:{v,n}, lb:{v,n}, sc:{prensa,usuarios}} con lo que responda; las webs que fallan se omiten."""
    fa = fa if fa and re.fullmatch(r"\d{3,7}", str(fa)) else None
    lb = lb if lb and re.fullmatch(r"[a-z0-9-]{1,120}", str(lb)) else None
    ac = ac if ac and re.fullmatch(r"\d{2,10}", str(ac)) else None
    tareas = {k: v for k, v in {
        "fa": fa and (f"https://www.filmaffinity.com/es/film{fa}.html", leer_fa),
        "lb": lb and (f"https://letterboxd.com/film/{lb}/", leer_lb),
        "sc": ac and (f"https://www.sensacine.com/peliculas/pelicula-{ac}/", leer_sc),
    }.items() if v}

    def una(par):
        url, leer = par
        try:
            return leer(_get(url, timeout=10))
        except Exception:
            return None

    with ThreadPoolExecutor(max_workers=3) as ex:
        res = dict(zip(tareas, ex.map(una, tareas.values())))
    return {k: v for k, v in res.items() if v}


def notas(fa=None, lb=None, ac=None):
    clave = f"notas|{fa}|{lb}|{ac}"
    out = cacheado(clave, 24, lambda: notas_externas(fa, lb, ac))
    if len(out) < len([x for x in (fa, lb, ac) if x]):  # incompleta: se reintenta pronto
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
    try:
        url, _ = _url_final(f"https://letterboxd.com/imdb/{imdb}/")
    except Exception:
        return None
    m = re.search(r"letterboxd\.com/film/([a-z0-9-]+)/?$", url)
    return m.group(1) if m else None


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
    """Los ids que falten de FilmAffinity (fa), Letterboxd (lb) y SensaCine (ac)."""
    tiene = tiene or {}
    def buscar():
        out = {}
        if not tiene.get("letterboxd"):
            out["letterboxd"] = lb_por_imdb(imdb)
        if titulo and not tiene.get("allocine"):
            out["allocine"] = sc_buscar(titulo, anio)
        if titulo and not tiene.get("filmaffinity"):
            out["filmaffinity"] = fa_buscar(titulo, anio)
        return {k: v for k, v in out.items() if v}
    return cacheado(f"ids|{titulo}|{anio}|{imdb}|{sorted(k for k, v in tiene.items() if v)}", 24 * 7, buscar)


# ---------------------------------------------------------------- taquilla
def taquilla_imdb(imdb):
    if not re.fullmatch(r"tt\d+", str(imdb or "")):
        return {}
    return cacheado(f"taq|{imdb}", 24 * 7, lambda: {k: v for k, v in (taquilla.consultar(imdb) or {}).items() if v})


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


def plataformas(titulo, anio=None):
    if not titulo:
        return []
    anio = int(anio) if str(anio or "").isdigit() else None

    def pedir():
        query = ('query($q:String!){popularTitles(country:ES,first:5,filter:{searchQuery:$q,objectTypes:[MOVIE]}){edges{node{... on MovieOrShow{'
                 'content(country:ES,language:"es"){title originalReleaseYear fullPath} offers(country:ES,platform:WEB){monetizationType retailPriceValue standardWebURL package{clearName icon}}}}}}}')
        req = urllib.request.Request("https://apis.justwatch.com/graphql", method="POST",
                                     data=json.dumps({"query": query, "variables": {"q": str(titulo)[:100]}}).encode(),
                                     headers={"Content-Type": "application/json", "User-Agent": "Mozilla/5.0"})
        with urllib.request.urlopen(req, timeout=10) as r:
            d = json.loads(r.read().decode("utf-8"))
        return elegir_ofertas((((d.get("data") or {}).get("popularTitles")) or {}).get("edges"), titulo, anio)
    return cacheado(f"plat|{titulo}|{anio}", 24, pedir)
