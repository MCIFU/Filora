"""Estado de Filora: comprueba que cada web de la que depende sigue respondiendo Y que sus datos se siguen
pudiendo leer (lo que suele romperse sin avisar es que una web cambie su HTML y la lectura devuelva vacío).

- Comprobaciones activas con una película de referencia (Parásitos, 2019, tt6751668): una por fuente,
  en paralelo, cada una con su tiempo máximo. Se lanzan en la actualización diaria, al arrancar si hace más
  de 12 horas y con «Comprobar ahora» (POST /api/salud).
- Registro pasivo: las lecturas normales de notas, JustWatch y Box Office Mojo apuntan si funcionaron,
  fallaron o volvieron vacías (últimas 24 horas, en memoria).
- Estado local (sin red): robot de la cartelera, actualización automática, Excel y copias.

Se guarda en data/local/salud.json: por fuente {estado, detalle, error, t, ms, ultimoOk, desde, seguidos, hist}.
estado: ok | aviso | fallo | off (no configurado).
"""
import json
import re
import threading
import time
import urllib.parse
import urllib.request
from concurrent.futures import ThreadPoolExecutor, wait
from datetime import datetime, timezone
from pathlib import Path

REF = {"tt": "tt6751668", "titulo": "Parásitos", "original": "Gisaengchung", "en": "Parasite", "anio": 2019, "director": "Bong Joon-ho"}
UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140 Safari/537.36"
LIMITE = 40  # segundos por comprobación

# id, nombre, para qué la usa Filora (lo que deja de funcionar si falla)
FUENTES = [
    ("imdb", "IMDb · buscador", "Buscador, «Añadir», carteles e ids de las películas"),
    ("imdb_datos", "IMDb · notas oficiales", "Nota de IMDb de todas las películas y la predicción (datos semanales)"),
    ("filmaffinity", "FilmAffinity", "Nota de FilmAffinity y nota de las webs"),
    ("letterboxd", "Letterboxd", "Nota de Letterboxd y nota de las webs"),
    ("sensacine", "SensaCine", "Notas de prensa y usuarios de SensaCine"),
    ("metacritic", "Metacritic", "Metascore (crítica de EE. UU.) y nota de las webs"),
    ("tmdb", "TMDb", "Nota de TMDb y sinopsis en español (necesita la clave gratuita de Ajustes)"),
    ("justwatch", "JustWatch", "Dónde verla, «Por ver», novedades y avisos de pendientes"),
    ("boxofficemojo", "Box Office Mojo", "Taquilla y presupuesto"),
    ("icaa", "ICAA (Ministerio de Cultura)", "Datos de España: espectadores, distribuidora, ayudas"),
    ("wikidata", "Wikidata", "Fichas, reparto, premios, personas y compañías"),
    ("wikipedia", "Wikipedia", "Sinopsis, biografías y carteles"),
    ("cartelera", "Robot de la cartelera", "Sesiones de tus cines y próximos estrenos (GitHub Actions cada 3 h)"),
    ("actualizacion", "Actualización automática", "Tarea diaria del PC que pone al día notas, taquilla y dónde ver"),
    ("github", "Sincronización con GitHub", "Tu colección en el móvil sin Vercel"),
    ("vercel", "Web de Vercel", "Web pública, cuentas y amigos"),
    ("excel", "Excel", "Filora.xlsx se regenera en cada cambio"),
]
NOMBRE = {f[0]: f[1] for f in FUENTES}
_cerrojo = threading.Lock()
_pasivo = {}  # fuente -> [(t, resultado, error)]


# ---------------------------------------------------------------- utilidades
def _get(url, timeout=20, cabeceras=None, metodo="GET", datos=None):
    req = urllib.request.Request(url, method=metodo, data=datos, headers={"User-Agent": UA, "Accept-Language": "es-ES,es;q=0.9,en;q=0.8", **(cabeceras or {})})
    with urllib.request.urlopen(req, timeout=timeout) as r:
        return r.status, r.read().decode("utf-8", "replace")


def _horas(iso, utc=False):
    if not iso:
        return None
    try:
        t = datetime.fromisoformat(str(iso).replace("Z", "")[:19])
    except ValueError:
        return None
    ahora = datetime.now(timezone.utc).replace(tzinfo=None) if utc else datetime.now()
    return (ahora - t).total_seconds() / 3600


def _n(x, dec=None):
    """Número a la española: 1.211.898 · 7,9"""
    if x is None:
        return "—"
    t = f"{x:,.{dec}f}" if dec is not None else f"{x:,}"
    return t.replace(",", "·").replace(".", ",").replace("·", ".")


def _error(e):
    """Texto corto y comprensible para un error de red o de lectura."""
    c = getattr(e, "code", None)
    if c == 429:
        return "429 · demasiadas peticiones: la web nos frena un rato"
    if c == 403:
        return "403 · la web rechaza la consulta (bloqueo o protección anti-robots)"
    if c == 402:
        return "402 · la cuenta está desactivada"
    if c == 404:
        return "404 · la página ya no existe en esa dirección"
    if c:
        return f"Error {c} de la web"
    t = str(e) or e.__class__.__name__
    if "timed out" in t or "timeout" in t.lower():
        return "No responde (tiempo agotado)"
    if "getaddrinfo" in t or "Name or service" in t or "No address" in t:
        return "Sin conexión a internet o la web no existe"
    return t[:200]


# ---------------------------------------------------------------- registro pasivo (lecturas normales)
def anotar(fuente, resultado, error=None):
    """resultado: 'ok', 'vacio' (respondió pero no se pudo leer el dato) o 'error'."""
    ahora = time.time()
    with _cerrojo:
        L = [x for x in _pasivo.get(fuente, []) if ahora - x[0] < 86400][-300:]
        L.append((ahora, resultado, _error(error) if isinstance(error, BaseException) else error))
        _pasivo[fuente] = L


def pasivo():
    ahora, out = time.time(), {}
    with _cerrojo:
        for f, L in _pasivo.items():
            L = [x for x in L if ahora - x[0] < 86400]
            if not L:
                continue
            n = {"ok": 0, "vacio": 0, "error": 0}
            for _, r, _e in L:
                n[r] = n.get(r, 0) + 1
            ult = next((e for _, r, e in reversed(L) if r != "ok" and e), None)
            out[f] = {**n, "ultimoError": ult}
    return out


# ---------------------------------------------------------------- comprobaciones activas
def c_imdb():
    _, h = _get(f"https://v3.sg.media-imdb.com/suggestion/x/{REF['en'].lower()}.json", timeout=15)
    d = json.loads(h).get("d") or []
    if not d:
        return "fallo", "Responde pero sin resultados"
    if not any(x.get("id") == REF["tt"] for x in d):
        return "aviso", "Responde, pero no encuentra la película de prueba"
    return "ok", f"Encuentra «{REF['en']}» con cartel" if any((x.get("i") or {}).get("imageUrl") for x in d) else "Responde (sin carteles)"


def c_imdb_datos(raiz):
    f = raiz / "app" / "data" / "imdb" / "00.json"
    if not f.exists():
        return "fallo", "No están descargados (se bajan solos en la actualización semanal)"
    dias = (time.time() - f.stat().st_mtime) / 86400
    import imdb_notas
    r = imdb_notas.nota(REF["tt"])
    if not r:
        return "fallo", "Los datos no tienen la película de prueba: el formato ha cambiado"
    if dias > 21:
        return "fallo", f"Sin renovar desde hace {int(dias)} días"
    if dias > 9:
        return "aviso", f"Sin renovar desde hace {int(dias)} días (se renuevan cada semana)"
    return "ok", f"Renovados hace {int(dias)} días · {REF['titulo']}: {_n(r[0], 1)} con {_n(r[1])} votos"


def _nota_y_buscador(clave, buscar, leer_ficha):
    """Lo importante es leer la ficha; el buscador solo hace falta para películas nuevas."""
    try:
        ident = buscar()
    except Exception as e:
        ident, eb = None, _error(e)
    else:
        eb = None if ident else "el buscador no encuentra la película de prueba"
    if not ident:
        ident = {"filmaffinity": "520465", "letterboxd": "parasite-2019", "sensacine": "255238", "metacritic": "movie/parasite"}[clave]
    v = leer_ficha(ident)
    if not v:
        return "fallo", "La ficha responde pero no se puede leer la nota: la web ha cambiado su página"
    return ("aviso" if eb else "ok"), f"{v}{' · buscador: ' + eb if eb else ''}"


def c_filmaffinity():
    import webs

    def leer(i):
        _, h = _get(f"https://www.filmaffinity.com/es/film{i}.html")
        r = webs.leer_fa(h)
        return r and r.get("v") and f"Nota {_n(r['v'], 1)} con {_n(r.get('n') or 0)} votos"
    return _nota_y_buscador("filmaffinity", lambda: webs.fa_buscar(REF["titulo"], REF["anio"]), leer)


def c_letterboxd():
    import webs

    def leer(i):
        _, h = _get(f"https://letterboxd.com/film/{i}/")
        r = webs.leer_lb(h)
        return r and r.get("v") and f"Nota {_n(r['v'], 2)} de 5"
    return _nota_y_buscador("letterboxd", lambda: webs.lb_por_imdb(REF["tt"]), leer)


def c_sensacine():
    import webs

    def leer(i):
        _, h = _get(f"https://www.sensacine.com/peliculas/pelicula-{i}/")
        r = webs.leer_sc(h)
        return r and (r.get("prensa") or r.get("usuarios")) and f"Prensa {_n(r.get('prensa'), 1)} · usuarios {_n(r.get('usuarios'), 1)} de 5"
    return _nota_y_buscador("sensacine", lambda: webs.sc_buscar(REF["titulo"], REF["anio"]), leer)


def c_metacritic():
    import webs

    def leer(i):
        _, h = _get(f"https://www.metacritic.com/{i}/")
        r = webs.leer_mc(h)
        return r and r.get("v") is not None and f"Metascore {r['v']} con {_n(r.get('n') or 0)} críticas"
    return _nota_y_buscador("metacritic", lambda: webs.mc_buscar(REF["tt"], None, REF["anio"]), leer)


def c_tmdb():
    import webs
    if not webs.hay_tmdb():
        return "off", "Sin clave: ponla en Ajustes (es gratis: en themoviedb.org, Ajustes de tu cuenta, apartado API)"
    r = webs.tmdb_peli(imdb=REF["tt"])
    if not r or r.get("v") is None:
        return "fallo", "La API de TMDb no responde o la clave no vale"
    return "ok", f"Nota {_n(r['v'], 1)} con {_n(r.get('n') or 0)} votos{' · sinopsis en español' if r.get('sinopsis') else ''}"


def c_justwatch():
    import webs
    d = webs.explorar(n=5)
    if not d.get("items"):
        return "fallo", "El catálogo responde vacío"
    p = webs.plataformas(REF["titulo"], REF["anio"])
    return "ok", f"Catálogo con {_n(d.get('total') or len(d['items']))} películas · {REF['titulo']}: {len(p)} ofertas"


def c_boxofficemojo():
    import taquilla
    r = taquilla.consultar(REF["tt"])
    if not r or not r.get("mundial"):
        return "fallo", "La página responde pero no se puede leer la taquilla: ha cambiado"
    return "ok", f"{REF['titulo']}: {r['mundial'] / 1e6:.0f} M$ en todo el mundo"


def c_icaa():
    import icaa
    icaa.ERRORES.clear()
    i = icaa.buscar(REF["titulo"], REF["anio"], REF["director"], REF["original"])
    if not i and icaa.ERRORES:  # no es que no la encuentre: el catálogo no respondió
        e = icaa.ERRORES[-1]
        cod = getattr(e, "code", None)
        txt = f"error {cod}" if cod else ("tarda demasiado en responder" if "timed out" in str(e).lower() else type(e).__name__ + ": " + str(e)[:120])
        return ("aviso" if cod in (429, 502, 503, 504) or "timed out" in str(e).lower() else "fallo"), "El catálogo del Ministerio no responde (" + txt + ")"
    if not i:
        return "fallo", "El catálogo no encuentra la película de prueba: puede haber cambiado"
    return "ok", f"Encuentra {REF['titulo']} (ficha {i})"


# Wikimedia responde 429 («We suspect this request is automated») a los programas que se hacen pasar por un navegador:
# la comprobación tiene que identificarse como Filora, igual que tools/wmcache.py (lo que usa la app de verdad)
UA_WM = "Filora/1.0 (https://github.com/MCIFU/Filora; cine personal)"


def c_wikidata():
    q = 'SELECT ?i WHERE { ?i wdt:P345 "%s" }' % REF["tt"]
    _, h = _get("https://query.wikidata.org/sparql?format=json&query=" + urllib.parse.quote(q), timeout=30, cabeceras={"Accept": "application/sparql-results+json", "User-Agent": UA_WM})
    b = json.loads(h)["results"]["bindings"]
    if not b:
        return "fallo", "Las consultas responden vacías"
    t0 = time.time()
    _, h2 = _get("https://www.wikidata.org/wiki/Special:EntityData/%s.json" % b[0]["i"]["value"].rsplit("/", 1)[-1], cabeceras={"User-Agent": UA_WM})
    return "ok", f"Consultas y fichas responden ({(time.time() - t0) * 1000:.0f} ms la ficha)"


def c_wikipedia():
    _, h = _get("https://es.wikipedia.org/api/rest_v1/page/summary/Madrid", cabeceras={"Accept": "application/json", "User-Agent": UA_WM})
    if not json.loads(h).get("extract"):
        return "fallo", "Responde sin texto"
    return "ok", "Responde con resúmenes"


def _gh_runs(token, flujo):
    req = urllib.request.Request(f"https://api.github.com/repos/MCIFU/Filora/actions/workflows/{flujo}/runs?per_page=5&branch=main",
                                 headers={"Authorization": f"Bearer {token}", "Accept": "application/vnd.github+json", "User-Agent": "Filora-PC/1.0"})
    with urllib.request.urlopen(req, timeout=20) as r:
        return json.loads(r.read().decode())["workflow_runs"]


def c_cartelera(raiz, cfg):
    try:
        d = json.loads((raiz / "data" / "cartelera.json").read_text(encoding="utf-8"))
    except Exception:
        return "fallo", "No hay data/cartelera.json"
    h = _horas(d.get("actualizado"), utc=True)  # la escribe GitHub Actions, en hora UTC
    txt = f"Actualizada hace {_hace(h)} · {len(d.get('cines') or [])} cines"
    estado = "ok" if h is not None and h < 9 else "aviso" if h is not None and h < 30 else "fallo"
    if estado != "ok":
        txt += " (debería renovarse cada 3 horas de 7:00 a 22:00; el PC la recibe al arrancar)"
    token = cfg.get("gh_token")
    if token:  # si la clave puede leer Actions, la última ejecución del robot
        try:
            runs = [r for r in _gh_runs(token, "cartelera.yml") if r.get("status") == "completed"]
            if runs and runs[0].get("conclusion") not in ("success", "skipped"):
                malas = next((i for i, r in enumerate(runs) if r.get("conclusion") == "success"), len(runs))
                return "fallo", f"El robot ha fallado {malas} {'vez' if malas == 1 else 'veces'} seguidas en GitHub Actions · {txt}"
        except Exception:
            pass
    return estado, txt


def relanzar_robot(raiz, cfg, ruta):
    """Si la cartelera lleva más de 6 horas sin renovarse (GitHub retrasa o se salta muchas ejecuciones
    programadas), el PC pide una ejecución del robot con tu clave (Actions: escritura). Como mucho una cada 3 h."""
    token = cfg.get("gh_token")
    if not token or not 8 <= datetime.now().hour < 23:
        return None
    try:
        d = json.loads((Path(raiz) / "data" / "cartelera.json").read_text(encoding="utf-8"))
    except Exception:
        d = {}
    h = _horas(d.get("actualizado"), utc=True)
    s = leer(ruta)
    if h is not None and h < 6 or (_horas(s.get("robot")) or 99) < 3:
        return None
    req = urllib.request.Request("https://api.github.com/repos/MCIFU/Filora/actions/workflows/cartelera.yml/dispatches", method="POST",
                                 data=json.dumps({"ref": "main"}).encode(), headers={"Authorization": f"Bearer {token}", "Accept": "application/vnd.github+json",
                                                                                      "User-Agent": "Filora-PC/1.0", "Content-Type": "application/json"})
    try:
        urllib.request.urlopen(req, timeout=20).close()
        ok = True
    except Exception:
        ok = False
    s["robot"] = datetime.now().isoformat(timespec="seconds")
    s["robotOk"] = ok
    Path(ruta).parent.mkdir(parents=True, exist_ok=True)
    Path(ruta).write_text(json.dumps(s, ensure_ascii=False, indent=1), encoding="utf-8")
    return ok


def _hace(h):
    if h is None:
        return "—"
    if h < 1:
        return f"{max(1, round(h * 60))} min"
    if h < 48:
        return f"{round(h)} h"
    return f"{round(h / 24)} días"


def c_actualizacion(act, tarea=None):
    if tarea and str(tarea).startswith("sin programar"):
        return "fallo", "La tarea de Windows no se ha podido crear: " + str(tarea)[15:].strip(": ")[:220]
    u = (act or {}).get("ultima") or {}
    h = _horas((act or {}).get("diaria"))
    if h is None:
        return "aviso", "Aún no se ha hecho ninguna"
    fallidos = (act or {}).get("fallidos") or []
    txt = f"Última hace {_hace(h)} ({u.get('nivel', 'diaria')}, {len(u.get('pasos') or [])} pasos)"
    if fallidos:
        return "aviso", txt + " · fallaron: " + ", ".join(f"{p} ({e})" for p, e in fallidos[:3])
    return ("ok" if h < 50 else "aviso" if h < 24 * 5 else "fallo"), txt + ("" if h < 50 else " · ¿está creada la tarea programada?")


def c_github(cfg):
    token, repo = cfg.get("gh_token"), cfg.get("gh_repo")
    if not (token and repo):
        return "off", "Sin configurar"
    req = urllib.request.Request(f"https://api.github.com/repos/{repo}", headers={"Authorization": f"Bearer {token}", "Accept": "application/vnd.github+json", "User-Agent": "Filora-PC/1.0"})
    try:
        with urllib.request.urlopen(req, timeout=20) as r:
            d = json.loads(r.read().decode())
    except urllib.error.HTTPError as e:
        if e.code == 401:
            return "fallo", "La clave de GitHub no vale (caducada o borrada): crea otra y guárdala aquí"
        if e.code == 404:
            return "fallo", f"La clave no ve el repositorio {repo}"
        raise
    if not (d.get("permissions") or {}).get("push", True):
        return "fallo", "La clave no puede escribir en el repositorio"
    return "ok", f"{repo} accesible"


def c_vercel(cfg, web):
    if not cfg.get("pin"):
        try:
            s, _ = _get(web, timeout=15)
            return "off", f"Sin PIN (no se sincroniza) · la web responde ({s})"
        except Exception as e:
            return "off", f"Sin PIN (no se sincroniza) · la web: {_error(e)}"
    s, _ = _get(web, timeout=15)
    return "ok", f"{web} responde"


def c_excel(estado):
    if estado.get("excel_error"):
        return "fallo", f"No se pudo regenerar: {estado['excel_error'][:150]} (¿está abierto en Excel?)"
    return "ok", f"Regenerado {estado.get('excel_at') or 'al arrancar'}"


# ---------------------------------------------------------------- todo junto
def comprobar(raiz, cfg, act, estado, web, ruta, solo=None):
    """Lanza todas las comprobaciones en paralelo, guarda el resultado y lo devuelve."""
    raiz = Path(raiz)
    pruebas = {
        "imdb": c_imdb, "imdb_datos": lambda: c_imdb_datos(raiz), "filmaffinity": c_filmaffinity, "letterboxd": c_letterboxd,
        "sensacine": c_sensacine, "metacritic": c_metacritic, "tmdb": c_tmdb, "justwatch": c_justwatch, "boxofficemojo": c_boxofficemojo, "icaa": c_icaa,
        "wikidata": c_wikidata, "wikipedia": c_wikipedia, "cartelera": lambda: c_cartelera(raiz, cfg),
        "actualizacion": lambda: c_actualizacion(act, (estado or {}).get("tarea")), "github": lambda: c_github(cfg), "vercel": lambda: c_vercel(cfg, web),
        "excel": lambda: c_excel(estado),
    }
    if solo:
        pruebas = {k: v for k, v in pruebas.items() if k in solo}

    def una(fn):
        t0 = time.time()
        try:
            e, d = fn()
            return e, d, None, round((time.time() - t0) * 1000)
        except Exception as ex:
            if getattr(ex, "code", None) == 429:  # responde, pero nos frena: no está rota
                return "aviso", "Responde, pero nos frena por hacer muchas consultas", _error(ex), round((time.time() - t0) * 1000)
            return "fallo", "No responde o da error", _error(ex), round((time.time() - t0) * 1000)

    ex = ThreadPoolExecutor(max_workers=8)
    fut = {k: ex.submit(una, fn) for k, fn in pruebas.items()}
    wait(fut.values(), timeout=LIMITE + 5)
    res = {}
    for k, f in fut.items():
        res[k] = f.result() if f.done() else ("fallo", "No responde (tiempo agotado)", None, LIMITE * 1000)
    ex.shutdown(wait=False, cancel_futures=True)
    return guardar(ruta, res)


def leer(ruta):
    try:
        return json.loads(Path(ruta).read_text(encoding="utf-8"))
    except Exception:
        return {"fuentes": {}}


def guardar(ruta, res):
    ahora = datetime.now().isoformat(timespec="seconds")
    d = leer(ruta)
    F = d.setdefault("fuentes", {})
    for k, (estado, detalle, error, ms) in res.items():
        x = F.get(k) or {}
        mal = estado in ("fallo", "aviso")
        x.update({"estado": estado, "detalle": detalle, "error": error, "t": ahora, "ms": ms})
        if estado == "ok":
            x["ultimoOk"], x["desde"], x["seguidos"] = ahora, None, 0
        elif mal:
            x["seguidos"] = (x.get("seguidos") or 0) + 1
            x["desde"] = x.get("desde") or ahora
        x["hist"] = ((x.get("hist") or []) + [[ahora[:16], estado]])[-30:]
        F[k] = x
    d["comprobado"] = ahora
    Path(ruta).parent.mkdir(parents=True, exist_ok=True)
    tmp = Path(ruta).with_suffix(".tmp")
    tmp.write_text(json.dumps(d, ensure_ascii=False, indent=1), encoding="utf-8")
    tmp.replace(ruta)
    return d


def resumen(ruta):
    """Lo guardado + el registro pasivo + las fuentes en orden con su nombre y uso, para /api/salud."""
    d, p = leer(ruta), pasivo()
    F = d.get("fuentes") or {}
    filas = []
    for k, nombre, uso in FUENTES:
        x = dict(F.get(k) or {"estado": "nuevo", "detalle": "Sin comprobar todavía"})
        if k in p:
            x["pasivo"] = p[k]
            n = p[k]
            if x.get("estado") == "ok" and n["ok"] == 0 and n["vacio"] + n["error"] >= 5:  # funcionaba en la prueba pero hoy no
                x["estado"], x["detalle"] = "aviso", f"Hoy: {n['vacio'] + n['error']} lecturas fallidas y ninguna buena · {n.get('ultimoError') or ''}".rstrip(" ·")
        filas.append({"id": k, "nombre": nombre, "uso": uso, **x})
    if d.get("robot"):
        c = next(f for f in filas if f["id"] == "cartelera")
        c["relanzado"] = {"t": d["robot"], "ok": d.get("robotOk")}
    mal = [f for f in filas if f["estado"] == "fallo"]
    return {"comprobado": d.get("comprobado"), "fuentes": filas, "problemas": len(mal), "avisos": sum(f["estado"] == "aviso" for f in filas)}


def informe(r, version=""):
    """Texto para copiar y pegar (por ejemplo, en una conversación con Claude) con lo que falla."""
    L = [f"Estado de Filora · {r.get('comprobado') or 'sin comprobar'}{' · ' + version if version else ''}"]
    for f in r["fuentes"]:
        marca = {"ok": "OK", "aviso": "AVISO", "fallo": "FALLA", "off": "—"}.get(f["estado"], "?")
        L.append(f"[{marca}] {f['nombre']}: {f.get('detalle') or ''}{' · ' + f['error'] if f.get('error') else ''}"
                 + (f" · desde {f['desde'][:16].replace('T', ' ')} ({f.get('seguidos')} comprobaciones)" if f.get("desde") and f["estado"] in ("fallo", "aviso") else ""))
    return "\n".join(L)


if __name__ == "__main__":  # python tools/salud.py → comprueba y muestra el informe
    import sys
    sys.path.insert(0, str(Path(__file__).parent))
    from rutas import CFG_PATH, ROOT
    cfg = json.loads(CFG_PATH.read_text(encoding="utf-8")) if CFG_PATH.exists() else {}
    act = json.loads((CFG_PATH.parent / "actualizaciones.json").read_text(encoding="utf-8")) if (CFG_PATH.parent / "actualizaciones.json").exists() else {}
    ruta = CFG_PATH.parent / "salud.json"
    comprobar(ROOT, cfg, act, {}, cfg.get("web") or "https://filora-umber.vercel.app", ruta, solo=sys.argv[1:] or None)
    print(informe(resumen(ruta)))
