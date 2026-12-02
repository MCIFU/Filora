"""Pasarela de lectura a Wikidata y Wikipedia para el PC, con caché en disco (data/cache/wm).

La web del PC pide /api/wm?u=<url> en vez de ir directa a Wikimedia: así una persona, una película o
unos premios que ya abriste salen al momento (del disco) y Wikimedia no te limita por pedir demasiado.
Mismas direcciones permitidas que lib/wm.mjs (solo lectura). Si Wikimedia falla, se sirve la copia
guardada aunque haya caducado.
"""
import hashlib
import threading
import time
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
CACHE = ROOT / "data" / "cache" / "wm"
UA = "Filora/1.0 (https://github.com/MCIFU/Filora; cine personal)"
ACCIONES = {"wbgetentities", "wbsearchentities", "query"}
DIAS = {"query.wikidata.org": 3}  # consultas SPARQL (filmografías, premios): 3 días; el resto, 7
DIAS_DEFECTO = 7
_cerrojos = {}
_cerrojo = threading.Lock()
_a_la_vez = threading.BoundedSemaphore(6)  # Wikimedia devuelve 429 si se le pide mucho de golpe


def url_permitida(texto):
    try:
        u = urllib.parse.urlsplit(texto)
    except ValueError:
        return None
    if u.scheme != "https" or "@" in u.netloc or u.port:
        return None
    h, p = u.hostname or "", u.path
    q = urllib.parse.parse_qs(u.query)
    if h == "query.wikidata.org" and p == "/sparql":
        return u
    if h in ("www.wikidata.org", "en.wikipedia.org", "es.wikipedia.org") and p == "/w/api.php" and (q.get("action") or [""])[0] in ACCIONES:
        return u
    if h in ("en.wikipedia.org", "es.wikipedia.org") and p.startswith("/api/rest_v1/page/summary/") and p.count("/") == 5:
        return u
    return None


def _archivo(url):
    return CACHE / (hashlib.sha1(url.encode("utf-8")).hexdigest() + ".json")


def _descargar(url):
    req = urllib.request.Request(url, headers={"User-Agent": UA, "Accept": "application/json"})
    for intento in range(2):
        try:
            with _a_la_vez, urllib.request.urlopen(req, timeout=20) as r:
                return r.read()
        except urllib.error.HTTPError as e:
            if e.code == 429 and intento == 0:
                espera = e.headers.get("Retry-After") or "2"
                time.sleep(min(4.0, float(espera) if espera.replace(".", "").isdigit() else 2.0))
                continue
            raise
    return None


def leer(texto):
    """(código, bytes, origen) — origen: 'disco', 'red' o 'copia' (caducada, porque Wikimedia falló)."""
    u = url_permitida(texto)
    if not u:
        return 400, b'{"error":"Direcci\\u00f3n no permitida"}', "no"
    url = urllib.parse.urlunsplit(u)
    if u.hostname == "query.wikidata.org" and "format=json" not in u.query:
        url += ("&" if u.query else "?") + "format=json"
    f = _archivo(url)
    dias = DIAS.get(u.hostname, DIAS_DEFECTO)
    if f.exists() and time.time() - f.stat().st_mtime < dias * 86400:
        return 200, f.read_bytes(), "disco"
    # una sola descarga por dirección aunque la pidan varias pestañas a la vez
    with _cerrojo:
        c = _cerrojos.setdefault(url, threading.Lock())
    with c:
        if f.exists() and time.time() - f.stat().st_mtime < dias * 86400:
            return 200, f.read_bytes(), "disco"
        try:
            data = _descargar(url)
            if data is None:
                raise OSError("sin respuesta")
            # solo se guardan respuestas buenas (Wikimedia devuelve errores con 200 a veces)
            if not data.lstrip().startswith(b'{"error"'):
                CACHE.mkdir(parents=True, exist_ok=True)
                tmp = f.with_suffix(".tmp")
                tmp.write_bytes(data)
                tmp.replace(f)
            return 200, data, "red"
        except Exception:
            if f.exists():
                return 200, f.read_bytes(), "copia"
            return 502, b'{"error":"Wikimedia no responde"}', "no"
        finally:
            with _cerrojo:
                _cerrojos.pop(url, None)


def limpiar(dias=60):
    """Borra lo que lleva más de `dias` sin renovarse (para que la carpeta no crezca sin fin)."""
    if not CACHE.exists():
        return 0
    n, limite = 0, time.time() - dias * 86400
    for f in CACHE.glob("*.json"):
        try:
            if f.stat().st_mtime < limite:
                f.unlink()
                n += 1
        except OSError:
            pass
    return n
