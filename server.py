"""Filora · servidor local.

Arranca con:  python server.py      (o doble clic en Iniciar.bat)
Abre:         http://localhost:8765

Sirve la web (carpeta app/), guarda los cambios en data/db.json, hace copias de
seguridad y regenera "Filora.xlsx" en cada cambio.
"""
import json
import mimetypes
import os
import re
import shutil
import subprocess
import sys
import threading
import time
import unicodedata
import urllib.error
import urllib.parse
import urllib.request
import webbrowser
from datetime import date, datetime, timedelta, timezone
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

ROOT = Path(__file__).resolve().parent
sys.path.insert(0, str(ROOT / "tools"))
import excel  # noqa: E402
import taquilla
import imdb_notas  # noqa: E402
import wmcache  # noqa: E402
import companias  # noqa: E402
import webs  # noqa: E402
import notasweb  # noqa: E402
import icaa  # noqa: E402
import imdb_episodios  # noqa: E402
import github_sync  # noqa: E402
import wiki  # noqa: E402
import salud  # noqa: E402
from rutas import BACKUPS, CFG_PATH, DATA, DB_PATH, asegurar_db  # noqa: E402

APP = ROOT / "app"
EST_PATH = DATA / "estrenos.json"
# Puerto: 8765 por defecto; DeployHub u otro gestor puede darlo con la variable PORT o con --port N
PORT = int(os.environ.get("PORT") or 8765)
if "--port" in sys.argv:
    PORT = int(sys.argv[sys.argv.index("--port") + 1])
WEB = "https://filora-umber.vercel.app"  # web publicada por defecto (se cambia en Ajustes)

LOCK = threading.RLock()
STATE = {"excel_error": None, "excel_at": None, "excel_mtime": 0, "sync": None, "sync_at": None}
SYNC_EVENT = threading.Event()

from catalogo import load_catalog  # noqa: E402


def read_json(p, default=None):
    try:
        return json.loads(p.read_text(encoding="utf-8"))
    except FileNotFoundError:
        return default


def load_db():
    return read_json(DB_PATH)


def backup():
    BACKUPS.mkdir(parents=True, exist_ok=True)
    stamp = datetime.now().strftime("%Y%m%d-%H%M%S")
    shutil.copy2(DB_PATH, BACKUPS / f"db-{stamp}.json")
    olds = sorted(BACKUPS.glob("db-*.json"))
    for f in olds[:-30]:
        f.unlink()


def ahora():
    return datetime.now(timezone.utc).replace(tzinfo=None).isoformat(timespec="seconds")


def write_db(db):
    backup()
    tmp = DB_PATH.with_suffix(".tmp")
    tmp.write_text(json.dumps(db, ensure_ascii=False, indent=1), encoding="utf-8")
    tmp.replace(DB_PATH)
    if EXCEL_FONDO:
        programar_excel()
    else:
        regenerate_excel(db)


PAIS_ALIAS = {"eeuu": "Estados Unidos", "ee uu": "Estados Unidos", "usa": "Estados Unidos", "united states": "Estados Unidos",
              "united states of america": "Estados Unidos", "estados unidos de america": "Estados Unidos",
              "estados unidos de norteamerica": "Estados Unidos", "uk": "Reino Unido", "united kingdom": "Reino Unido",
              "spain": "España", "espana": "España", "france": "Francia", "germany": "Alemania", "italy": "Italia",
              "japan": "Japón", "japon": "Japón", "south korea": "Corea del Sur", "canada": "Canadá", "mexico": "México",
              "new zealand": "Nueva Zelanda", "paises bajos": "Países Bajos", "republica checa": "República Checa"}
PAIS_MENORES = {"de", "del", "la", "las", "los", "el", "y", "e"}


def pais_bonito(s):
    """Países escritos siempre igual («Estados unidos», «EE. UU.», «USA» → «Estados Unidos»); igual que app.js paisBonito."""
    import unicodedata
    if isinstance(s, list):
        return [pais_bonito(x) for x in s]
    if not isinstance(s, str) or not s.strip():
        return s
    out = []
    for i, x in enumerate(re.split(r"\s*([,/;])\s*", s)):
        if i % 2:
            out.append(", " if x in ",;" else " / ")
            continue
        t = re.sub(r"\s+", " ", x.strip())
        k = "".join(c for c in unicodedata.normalize("NFD", t) if unicodedata.category(c) != "Mn").replace(".", "").lower().strip()
        if k in PAIS_ALIAS:
            out.append(PAIS_ALIAS[k])
            continue
        ws = []
        for j, w in enumerate(t.split(" ")):
            if j and w.lower() in PAIS_MENORES:
                ws.append(w.lower())
                continue
            if len(w) > 3 and w == w.upper():
                w = w.lower()
            ws.append(w[:1].upper() + w[1:])
        out.append(" ".join(ws))
    return "".join(out)


def normalizar_paises(db):
    for col in ("peliculas", "pendientes", "series"):
        for x in db.get(col) or []:
            if isinstance(x, dict) and x.get("pais"):
                x["pais"] = pais_bonito(x["pais"])
    return db


def save_db(db):
    normalizar_paises(db)
    db["actualizado"] = ahora()
    write_db(db)
    SYNC_EVENT.set()  # avisa al hilo de sincronización


# Con la app abierta, el Excel se rehace por detrás 1,5 s después del último cambio (dic-2026: rehacerlo dentro de cada
# guardado hacía esperar a la app). db.json se guarda siempre al momento; en la terminal (pelis.py…) sigue siendo seguido.
EXCEL_FONDO = False
EXCEL_LOCK = threading.RLock()  # solo para escribirlo; con él cogido no se pide LOCK (evita bloqueos cruzados)
EXCEL_PENDIENTE = threading.Event()
EXCEL_RELOJ = {"t": None}


def programar_excel(espera=1.5):
    EXCEL_PENDIENTE.set()
    if EXCEL_RELOJ["t"]:
        EXCEL_RELOJ["t"].cancel()
    t = EXCEL_RELOJ["t"] = threading.Timer(espera, excel_al_dia)
    t.daemon = True
    t.start()


def excel_al_dia():
    """Rehace el Excel si hay cambios sin pasar (al cerrar, al descargarlo o cuando toca)."""
    if EXCEL_PENDIENTE.is_set():
        regenerate_excel()


def regenerate_excel(db=None):
    if db is None:
        with LOCK:
            EXCEL_PENDIENTE.clear()  # lo que se guarde a partir de aquí programa otra vuelta
            db = load_db()
    with EXCEL_LOCK:
        try:
            excel.export(db, read_json(EST_PATH, {"estrenos": []}))
            STATE["excel_error"], STATE["excel_at"] = None, datetime.now().isoformat(timespec="seconds")
            STATE["excel_mtime"] = excel.XLSX_PATH.stat().st_mtime
        except Exception as e:  # p. ej. el Excel está abierto
            STATE["excel_error"] = str(e)


def next_id(items=None, prefix="p"):
    """Id con fecha y hora (igual que en la web), único aunque se añada a la vez en el PC y el móvil."""
    import random
    return f"{prefix}{datetime.now(timezone.utc).replace(tzinfo=None):%Y%m%d%H%M%S}{random.randint(0, 999999):06d}"


# ------------------------------------------------------------------ sincronización con la web
def sync_web():
    """Envía la base local a la web, que fusiona ambas versiones y devuelve el resultado."""
    cfg = read_json(CFG_PATH, {}) or {}
    pin = cfg.get("pin")
    if not pin:
        STATE["sync"] = "Sin PIN: la sincronización con la web está desactivada"
        return False
    with LOCK:
        db = load_db()
    enviado = db.get("actualizado")
    web = (cfg.get("web") or WEB).rstrip("/")
    req = urllib.request.Request(f"{web}/api/sync", data=json.dumps(db, ensure_ascii=False).encode("utf-8"), method="POST",
                                 headers={"Content-Type": "application/json", "X-Pin": pin, "User-Agent": "Filora-PC/1.0"})
    try:
        with urllib.request.urlopen(req, timeout=40) as r:
            web = json.loads(r.read().decode("utf-8"))
    except urllib.error.HTTPError as e:
        try:
            msg = json.loads(e.read().decode("utf-8")).get("error")
        except Exception:
            msg = None
        STATE["sync"] = f"Error {e.code}: {msg or 'la web rechazó la sincronización'}"
        return False
    except Exception as e:
        STATE["sync"] = f"Sin conexión con la web ({type(e).__name__})"
        return False
    with LOCK:
        actual = load_db()
        if actual.get("actualizado") != enviado:
            SYNC_EVENT.set()  # hubo un cambio local mientras tanto: se repetirá enseguida
            return True
        cols = ("peliculas", "series", "pendientes", "borrados")
        if any(json.dumps(actual.get(c), sort_keys=True) != json.dumps(web.get(c), sort_keys=True) for c in cols):
            for c in cols:
                actual[c] = web.get(c, actual.get(c))
            actual["actualizado"] = web.get("actualizado") or ahora()
            write_db(actual)  # sin volver a disparar otra sincronización
    STATE["sync"], STATE["sync_at"] = "ok", datetime.now().isoformat(timespec="seconds")
    return True


def sync_github():
    """Fusiona la colección del PC con tu repositorio privado de GitHub (sin Vercel). None si no está configurado."""
    cfg = read_json(CFG_PATH, {}) or {}
    token, repo = cfg.get("gh_token"), cfg.get("gh_repo")
    if not (token and repo):
        return None
    with LOCK:
        db = load_db()
    enviado = db.get("actualizado")
    fusion = github_sync.sincronizar(token, repo, db)  # red fuera del cerrojo
    with LOCK:
        actual = load_db()
        if actual.get("actualizado") != enviado:
            SYNC_EVENT.set()  # cambiaste algo mientras tanto: se repite enseguida
            return True
        cols = ("peliculas", "series", "pendientes", "borrados", "preferencias")
        if any(json.dumps(actual.get(c), sort_keys=True) != json.dumps(fusion.get(c), sort_keys=True) for c in cols):
            for c in cols:
                if c in fusion:
                    actual[c] = fusion[c]
            actual["actualizado"] = fusion.get("actualizado") or ahora()
            write_db(actual)  # sin volver a disparar otra sincronización
    cines = (fusion.get("preferencias") or {}).get("cines") or []
    clave = json.dumps(sorted(str(c.get("id")) for c in cines))
    if cines and STATE.get("cines_avisados") != clave:
        try:
            github_sync.avisar_cines(token, cines)
            STATE["cines_avisados"] = clave
        except Exception:
            pass
    return True


def sincronizar_todo():
    """GitHub (sin Vercel) y, si pusiste el PIN, también la web de Vercel."""
    cfg = read_json(CFG_PATH, {}) or {}
    hay_gh, hay_pin = bool(cfg.get("gh_token") and cfg.get("gh_repo")), bool(cfg.get("pin"))
    if not hay_gh and not hay_pin:
        STATE["sync"] = "Sin sincronizar: pon tu repositorio de GitHub en Ajustes"
        return False
    ok = True
    if hay_gh:
        try:
            sync_github()
        except Exception as e:
            STATE["sync"] = f"GitHub: {e}"
            ok = False
    if hay_pin:
        ok = sync_web() and ok
    if ok:
        STATE["sync"], STATE["sync_at"] = "ok", datetime.now().isoformat(timespec="seconds")
    return ok


def hilo_sync():
    SYNC_EVENT.set()  # primera sincronización al arrancar
    while True:
        SYNC_EVENT.wait(timeout=300)  # y cada 5 minutos para traer lo añadido desde el móvil
        SYNC_EVENT.clear()
        time.sleep(2)  # agrupa varios cambios seguidos
        try:
            sincronizar_todo()
        except Exception as e:
            STATE["sync"] = f"Error: {e}"


def hilo_excel():
    """Si editas Filora.xlsx a mano y lo guardas, importa los cambios solo."""
    while True:
        time.sleep(4)
        try:
            mt = excel.XLSX_PATH.stat().st_mtime
        except FileNotFoundError:
            continue
        if mt <= STATE["excel_mtime"] + 1:
            continue
        try:
            with LOCK:
                with EXCEL_LOCK:  # si lo acaba de escribir Filora, o tiene cambios por pasar, no es una edición tuya
                    if EXCEL_PENDIENTE.is_set() or excel.XLSX_PATH.stat().st_mtime <= STATE["excel_mtime"] + 1:
                        continue
                db, res = excel.import_pro(excel.XLSX_PATH, load_db())
                STATE["excel_mtime"] = mt
                if res["modificadas"] or res["nuevas"]:
                    nuevas = [p["id"] for p in db["peliculas"] if p.get("origen") == "excel-nueva"]
                    for p in db["peliculas"]:
                        if p["id"] in nuevas:
                            p["origen"] = "excel"
                    save_db(db)
                    STATE["excel_import"] = f"{datetime.now():%H:%M} · {res['nuevas']} nuevas, {res['modificadas']} modificadas desde el Excel"
                    print("  Excel:", STATE["excel_import"])
                    for pid in nuevas:
                        enrich_background("film", pid)
        except PermissionError:
            pass  # el Excel está guardándose o bloqueado: se reintenta
        except Exception as e:
            STATE["excel_error"] = f"No pude leer el Excel: {e}"
            STATE["excel_mtime"] = mt


def enrich_background(kind, item_id):
    """Busca póster e IDs para un elemento recién añadido sin bloquear la respuesta."""
    def run():
        with LOCK:
            db = load_db()
            coll = db["peliculas"] if kind == "film" else db["series"]
            it = next((x for x in coll if x["id"] == item_id), None)
            if not it:
                return
            snapshot = dict(it)
        ids, poster, extra, bom = {}, None, {}, None
        tiene = (snapshot.get("ids") or {}).get("wikidata")
        try:
            if not tiene:
                if kind == "film":
                    e = wiki.find_movie(snapshot["titulo"], snapshot.get("tituloOriginal"), snapshot.get("anio"))
                else:
                    a = str(snapshot.get("anios") or "")[:4]
                    e = wiki.find_series(snapshot["titulo"], int(a) if a.isdigit() else None)
                if e:
                    ids = wiki.extract_ids(e)
                    t = wiki.enwiki_title(e)
                    poster = wiki.posters_for([t]).get(t) if t else None
                    if kind == "film" and not all(snapshot.get(k) for k in ("director", "pais", "duracion", "generos")):
                        cand = [r for r in wiki.search_films(snapshot["titulo"]) if r["ids"].get("wikidata") == ids.get("wikidata")]
                        extra = cand[0] if cand else {}
        except Exception:
            pass
        if kind == "tv" and not snapshot.get("poster"):
            de_wiki, poster = poster, None
            try:  # carátulas de series: TVmaze (sin claves), mejor que el logotipo de Wikipedia
                q = urllib.parse.quote(snapshot["titulo"])
                with urllib.request.urlopen(urllib.request.Request(f"https://api.tvmaze.com/search/shows?q={q}", headers={"User-Agent": "Filora/1.0"}), timeout=20) as r:
                    shows = [x["show"] for x in json.loads(r.read().decode("utf-8")) if x["show"].get("image")]
                if shows:
                    poster = shows[0]["image"]["medium"].replace("http://", "https://")
                    ids["tvmaze"] = shows[0]["id"]
            except Exception:
                pass
            poster = poster or de_wiki
        imdb = ids.get("imdb") or (snapshot.get("ids") or {}).get("imdb")
        if kind == "film" and imdb:
            try:  # taquilla y presupuesto: Box Office Mojo
                bom = taquilla.consultar(imdb)
            except Exception:
                bom = None
        if not (ids or poster or extra or bom):
            if kind == "film":
                completar_notas_web([item_id], espera=0)
            return
        with LOCK:
            db = load_db()
            coll = db["peliculas"] if kind == "film" else db["series"]
            it = next((x for x in coll if x["id"] == item_id), None)
            if it:
                it["ids"] = {**ids, **(it.get("ids") or {})}
                if poster and not it.get("poster"):
                    it["poster"] = poster
                for k in ("tituloOriginal", "director", "pais", "duracion", "generos"):
                    if extra.get(k) and not it.get(k):
                        it[k] = extra[k]
                nota_imdb = imdb_notas.nota(it["ids"].get("imdb")) if kind == "film" else None
                if nota_imdb:
                    it["imdbNota"] = nota_imdb
                if bom:
                    taquilla.aplicar(it, bom)
                it["mod"] = ahora()
                save_db(db)
        if kind == "film":  # con los ids ya guardados, sus notas en FilmAffinity, Letterboxd y SensaCine
            try:
                with LOCK:
                    it = next((x for x in load_db()["peliculas"] if x["id"] == item_id), None)
                i = (it or {}).get("ids") or {}
                if it and not all(i.get(k) for k in WEBS_IDS):
                    extra = webs.ids_notas(it.get("tituloOriginal") or it.get("titulo"), it.get("anio"), i.get("imdb"), {k: bool(i.get(k)) for k in WEBS_IDS})
                    extra = {k: v for k, v in extra.items() if k in WEBS_IDS}
                    if extra:
                        with LOCK:
                            db = load_db()
                            x = next((y for y in db["peliculas"] if y["id"] == item_id), None)
                            if x:
                                x["ids"] = {**extra, **(x.get("ids") or {})}
                                x["mod"] = ahora()
                                save_db(db)
            except Exception:
                pass
            completar_notas_web([item_id], espera=0)
    threading.Thread(target=run, daemon=True).start()


# ------------------------------------------------------------------ TMDb (opcional)
def tmdb(path, **params):
    cfg = read_json(CFG_PATH, {}) or {}
    key = cfg.get("tmdbKey")
    if not key:
        raise RuntimeError("Sin clave de TMDb")
    params = {"api_key": key, "language": "es-ES", **params}
    url = f"https://api.themoviedb.org/3{path}?{urllib.parse.urlencode(params)}"
    with urllib.request.urlopen(urllib.request.Request(url, headers={"User-Agent": wiki.UA}), timeout=20) as r:
        return json.loads(r.read().decode("utf-8"))


def refresh_estrenos_tmdb():
    """Actualiza el calendario con los estrenos en cines de España según TMDb."""
    genres = {g["id"]: g["name"] for g in tmdb("/genre/movie/list")["genres"]}
    gmap = {"Ciencia ficción": "Ciencia ficción", "Suspense": "Thriller", "Película de TV": None,
            "Bélica": "Bélico", "Historia": "Histórico", "Música": "Musical", "Familia": "Familiar",
            "Romance": "Romance", "Animación": "Animación", "Documental": "Documental", "Aventura": "Aventura",
            "Acción": "Acción", "Comedia": "Comedia", "Crimen": "Crimen", "Drama": "Drama", "Fantasía": "Fantasía",
            "Terror": "Terror", "Misterio": "Misterio", "Western": "Western"}
    start = date.today()
    end = start + timedelta(days=180)
    seen, items = set(), []
    for page in range(1, 8):
        d = tmdb("/discover/movie", region="ES", with_release_type="3|2",
                 **{"release_date.gte": start.isoformat(), "release_date.lte": end.isoformat()},
                 sort_by="popularity.desc", page=page)
        for m in d.get("results", []):
            if m["id"] in seen:
                continue
            seen.add(m["id"])
            items.append(m)
        if page >= d.get("total_pages", 1):
            break

    def detail(m):
        try:
            x = tmdb(f"/movie/{m['id']}", append_to_response="release_dates,credits")
        except Exception:
            return None
        fecha = None
        for rd in x.get("release_dates", {}).get("results", []):
            if rd["iso_3166_1"] == "ES":
                ds = sorted(r["release_date"][:10] for r in rd["release_dates"] if r["type"] in (2, 3))
                fecha = ds[0] if ds else None
        if not fecha or fecha < start.isoformat():
            return None
        dirs = [c["name"] for c in x.get("credits", {}).get("crew", []) if c.get("job") == "Director"]
        gs = [gmap.get(genres.get(g["id"]), genres.get(g["id"])) for g in x.get("genres", [])]
        return {"fecha": fecha, "titulo": x.get("title"), "original": x.get("original_title"),
                "director": " / ".join(dirs[:2]) or None, "generos": [g for g in gs if g][:3],
                "pais": (x.get("production_countries") or [{}])[0].get("name"),
                "sinopsis": x.get("overview"), "poster": f"https://image.tmdb.org/t/p/w342{x['poster_path']}" if x.get("poster_path") else None,
                "tmdb": x["id"], "destacado": m.get("popularity", 0) > 60}

    from concurrent.futures import ThreadPoolExecutor
    with ThreadPoolExecutor(max_workers=8) as ex:
        res = [r for r in ex.map(detail, items[:140]) if r]
    est = read_json(EST_PATH, {})
    est["estrenos"] = sorted(res, key=lambda e: e["fecha"])
    est["actualizado"] = date.today().isoformat()
    est["fuentes"] = ["TMDb (fechas de España)"]
    EST_PATH.write_text(json.dumps(est, ensure_ascii=False, indent=1), encoding="utf-8")
    return len(res)


# ------------------------------------------------------------------ HTTP
TIPOS = {".html": "text/html", ".js": "text/javascript", ".mjs": "text/javascript", ".css": "text/css", ".json": "application/json",
         ".svg": "image/svg+xml", ".png": "image/png", ".jpg": "image/jpeg", ".webp": "image/webp", ".ico": "image/x-icon",
         ".webmanifest": "application/manifest+json", ".woff2": "font/woff2"}


def preferencias_validas(b):
    """Solo lo que llega y bien formado: tus cines (hasta 12) y tu test de gustos ({v, w: {clave: -2…2}, fecha})."""
    out = {}
    if isinstance(b.get("cines"), list):
        out["cines"] = [c for c in b["cines"] if isinstance(c, dict) and c.get("id")][:12]
    if isinstance(b.get("plataformas"), list):
        out["plataformas"] = [x for x in b["plataformas"] if isinstance(x, str) and re.fullmatch(r"[a-z0-9]{2,4}", x)][:20]
    g = b.get("gustos")
    if g is None and "gustos" in b:
        out["gustos"] = None
    elif isinstance(g, dict) and isinstance(g.get("w"), dict):
        w = {str(k)[:60]: max(-2, min(2, int(x))) for k, x in list(g["w"].items())[:200] if isinstance(x, (int, float)) and x}
        out["gustos"] = {"v": 2, "w": w, "fecha": str(g.get("fecha") or "")[:10]}
    if isinstance(b.get("listas"), list):  # tus listas (sección Listas)
        out["listas"] = listas_validas(b["listas"])
    pz = b.get("personalizar")  # Personalizar con tu cuenta: {t: fecha ISO, d: {...}} (máx. 40 KB)
    if isinstance(pz, dict) and isinstance(pz.get("d"), dict) and len(json.dumps(pz, ensure_ascii=False)) <= 40000:
        out["personalizar"] = {"t": str(pz.get("t") or "")[:40], "d": pz["d"]}
    return out


def listas_validas(L):
    """Tus listas: hasta 60, cada una con hasta 500 películas {t, a, tt, q, fa, poster, add}."""
    def txt(x, n):
        return str(x or "")[:n]
    out = []
    for l in L[:60]:
        if not isinstance(l, dict) or not str(l.get("nombre") or "").strip():
            continue
        items = []
        for it in (l.get("items") or [])[:500]:
            if not isinstance(it, dict) or not str(it.get("t") or "").strip():
                continue
            x = {"t": txt(it["t"], 200)}
            if isinstance(it.get("a"), int):
                x["a"] = it["a"]
            for k, n in (("tt", 14), ("q", 14), ("fa", 10), ("poster", 400), ("add", 10), ("por", 24)):
                if it.get(k):
                    x[k] = txt(it[k], n)
            items.append(x)
        o = {"id": txt(l.get("id"), 24) or f"l{len(out)}", "nombre": txt(l["nombre"], 80).strip(), "desc": txt(l.get("desc"), 300),
             "items": items, "creada": txt(l.get("creada"), 10), "mod": txt(l.get("mod"), 25)}
        if isinstance(l.get("colab"), list):  # compartida con amigos (lib/filora.mjs listasValidas)
            c = list(dict.fromkeys(str(u or "").lower() for u in l["colab"] if re.fullmatch(r"[a-z0-9._-]{3,24}", str(u or "").lower())))[:20]
            if c:
                o["colab"] = c
        if l.get("privada"):
            o["privada"] = True
        out.append(o)
    return out


class Servidor(ThreadingHTTPServer):
    # Python deja solo 5 conexiones en espera; en Windows el navegador pide ~20 archivos a la vez al abrir
    # Filora y las que no caben se rechazan («No carga descubrir.js…»). Con 128 caben todas.
    request_queue_size = 128
    daemon_threads = True
    # En Windows, SO_REUSEADDR deja que DOS Filoras escuchen a la vez en el mismo puerto (dic-2026: tras volver a abrir
    # Iniciar.bat seguía contestando la versión vieja y el panel decía que Box Office Mojo fallaba ya arreglado)
    allow_reuse_address = os.name != "nt"

    def server_bind(self):
        if os.name == "nt":
            import socket
            try:
                self.socket.setsockopt(socket.SOL_SOCKET, socket.SO_EXCLUSIVEADDRUSE, 1)
            except (AttributeError, OSError):
                pass
        super().server_bind()


VERSION_ARRANQUE = ""


def cerrar_filora_vieja():
    """Si ya hay una Filora en el puerto, se le pide que se cierre (las de antes de dic-2026 no saben: se avisa)."""
    def responde():
        try:
            with urllib.request.urlopen(f"http://127.0.0.1:{PORT}/api/version", timeout=2) as r:
                return r.headers.get("Server", "").startswith("Filora")
        except urllib.error.HTTPError as e:
            return (e.headers.get("Server") or "").startswith("Filora")
        except Exception:
            return False
    if not responde():
        return True
    print("  Ya había una Filora abierta: la cierro para abrir la versión nueva...")
    try:
        urllib.request.urlopen(urllib.request.Request(f"http://127.0.0.1:{PORT}/api/apagar", data=b"{}", method="POST",
                                                      headers={"Content-Type": "application/json"}), timeout=5).read()
    except Exception:
        pass
    for _ in range(20):
        time.sleep(0.3)
        if not responde():
            return True
    print("\n  Hay otra ventana de Filora abierta con una versión anterior y no se deja cerrar sola.")
    print("  Cierra esa ventana (o el proceso python en el Administrador de tareas) y vuelve a abrir Iniciar.bat.\n")
    return False


class PeticionMala(ValueError):
    """Lo que llega no se puede guardar (JSON roto, sin título, nota que no es de 0 a 10): 400 y no se toca la colección."""


def validar_item(datos, nuevo):
    """Una película, serie o pendiente: con título y con una nota de 0 a 10 (o sin nota)."""
    if (nuevo or "titulo" in datos) and not (isinstance(datos.get("titulo"), str) and datos["titulo"].strip()):
        raise PeticionMala("Falta el título")
    if datos.get("nota") is not None:
        try:
            nota = float(datos["nota"])
        except (TypeError, ValueError):
            raise PeticionMala("La nota no es un número")
        if not 0 <= nota <= 10:  # también descarta NaN
            raise PeticionMala("La nota tiene que ir de 0 a 10")
        datos["nota"] = nota
    return datos


class Handler(BaseHTTPRequestHandler):
    server_version = "Filora/1.0"

    def handle_one_request(self):
        try:
            super().handle_one_request()
        except ConnectionError:  # el navegador cerró antes de recibirlo (cambiar de página): no es un fallo
            self.close_connection = True

    def fallo(self, e):
        return self.send_json({"error": str(e)}, 400 if isinstance(e, PeticionMala) else 500)

    def log_message(self, fmt, *args):
        if "/api/" in (args[0] if args else ""):
            sys.stderr.write("%s  %s\n" % (datetime.now().strftime("%H:%M:%S"), fmt % args))

    def send_json(self, obj, code=200):
        body = json.dumps(obj, ensure_ascii=False).encode("utf-8")
        self.send_response(code)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(body)

    def send_bytes(self, data, code=200, ctype="application/json; charset=utf-8", cache="no-store", extra=None):
        self.send_response(code)
        self.send_header("Content-Type", ctype)
        self.send_header("Content-Length", str(len(data)))
        self.send_header("Cache-Control", cache)
        for k, v in (extra or {}).items():
            self.send_header(k, v)
        self.end_headers()
        self.wfile.write(data)

    def body(self):
        n = int(self.headers.get("Content-Length") or 0)
        if not n:
            return {}
        try:
            d = json.loads(self.rfile.read(n).decode("utf-8"))
        except ValueError:
            raise PeticionMala("No es JSON válido")
        if not isinstance(d, dict):
            raise PeticionMala("Datos no válidos")
        return d

    def parts(self):
        u = urllib.parse.urlparse(self.path)
        return [p for p in u.path.split("/") if p], urllib.parse.parse_qs(u.query)

    # ---- GET
    def do_GET(self):
        parts, qs = self.parts()
        try:
            if not parts or parts[0] != "api":
                return self.static(parts)
            if parts[1:] == ["db"]:
                db = load_db()
                cfg = read_json(CFG_PATH, {}) or {}
                return self.send_json({**db, "estado": {**STATE, "tmdb": bool(cfg.get("tmdbKey")), "pin": bool(cfg.get("pin")), "github": cfg.get("gh_repo") if cfg.get("gh_token") else None},
                                       "config": {k: v for k, v in cfg.items() if k not in ("tmdbKey", "pin", "gh_token")}})
            # ---- consultas a otras webs hechas desde el PC (antes pasaban por Vercel)
            q1 = lambda k: (qs.get(k) or [""])[0].strip() or None
            if parts[1:] == ["imdb"]:
                return self.send_json(webs.buscar_imdb(q1("q") or "", todo=bool(q1("todo"))))
            # Wikidata y Wikipedia con copia en disco (data/cache/wm): lo ya visto sale al momento
            if parts[1:] == ["wm"]:
                code, data, origen = wmcache.leer(q1("u") or "")
                return self.send_bytes(data, code, "application/json; charset=utf-8", "private, max-age=3600" if code == 200 else "no-store", {"X-Filora-Cache": origen})
            # notas de IMDb de muchas películas de una vez (en vez de bajar trozos de 140 KB)
            if parts[1:] == ["imdbnotas"]:
                ids = [x for x in (q1("ids") or "").split(",") if re.fullmatch(r"tt\d{5,10}", x)][:400]
                return self.send_json({t: r for t in ids if (r := imdb_notas.nota(t))})
            if parts[1:] == ["poster"]:
                return self.send_json(webs.poster_imdb(q1("imdb"), q1("t"), q1("y")))
            if parts[1:] == ["compania"]:  # una compañía por partes (datos, top, filmo, premios), con copia en disco
                r = companias.parte(q1("q") or "", q1("parte") or "datos")
                return self.send_json(r)
            if parts[1:] == ["icaa"]:  # la película en el catálogo del ICAA: distribuidora en España, espectadores, productoras…
                try:
                    return self.send_json(icaa.pelicula(q1("t"), q1("a"), q1("d"), q1("o"), q1("id")))
                except Exception:
                    return self.send_json({})
            if parts[1:] == ["notas"]:
                serie = bool(q1("serie"))  # series: TMDb «tv:», Metacritic «tv/», SensaCine «s…»
                tm = q1("tm") or (webs.tm_por_imdb(q1("imdb"), serie) if q1("imdb") and webs.hay_tmdb() else None)
                mc, fa = q1("mc"), q1("fa")
                if serie and not mc and (q1("imdb") or q1("t")):  # la ficha de Metacritic de la serie, si Wikidata no la tiene
                    try:
                        mc = webs.mc_buscar(q1("imdb"), q1("t"), q1("y"), "tv")
                    except Exception:
                        mc = None
                if serie and not fa and q1("t"):  # FilmAffinity tiene las series como películas
                    fa = webs.fa_buscar(q1("t"), q1("y"))
                n = webs.notas(fa, q1("lb"), q1("ac"), mc, tm)
                if tm and not q1("tm"):
                    n = {**n, "tmId": tm}
                if mc and not q1("mc"):
                    n = {**n, "mcId": mc}
                if fa and not q1("fa"):
                    n = {**n, "faId": fa}
                return self.send_json({**n, **({} if webs.hay_tmdb() else {"sinTmdb": True})})  # sin clave: TMDb no se reintenta
            if parts[1:] == ["reparto"]:  # reparto completo con personajes (API de TMDb; ficha rápida y página)
                r = webs.reparto_tmdb(q1("imdb"), q1("tm"), bool(q1("serie")))
                return self.send_json({"reparto": r or [], **({} if r is not None else {"sinTmdb": True})})
            if parts[1:] == ["episodios"]:  # series: nota de IMDb de cada episodio (gráfico de episodios)
                try:
                    return self.send_json(episodios_serie(q1("tt"), q1("tm")))
                except Exception as e:
                    return self.send_json({"error": str(e)[:200]})
            if parts[1:] == ["taquilla"]:  # &detalle=1: todo para la pestaña «Taquilla» de la página de la película
                return self.send_json(webs.taquilla_detalle(q1("imdb")) if q1("detalle") else webs.taquilla_imdb(q1("imdb")))
            if parts[1:] == ["explorar"]:  # catálogo de las plataformas (Colección · Por ver)
                try:
                    return self.send_json(webs.explorar(q1("pk"), q1("tipo"), q1("gen"), q1("desde"), q1("hasta"), q1("imdb"), q1("votos"), q1("orden") or "popular", q1("q") or "", q1("n") or 100, q1("tras") or "", q1("pais") or ""))
                except Exception as e:
                    return self.send_json({"total": 0, "tras": None, "items": [], "error": str(e)})
            if parts[1:] == ["novedades"]:
                try:
                    return self.send_json(webs.novedades(q1("pk"), int(q1("dias") or 7)))
                except Exception:
                    return self.send_json([])
            if parts[1:] == ["notasweb"]:  # nota de las 4 webs de muchas películas (carátulas de «Por ver»)
                if q1("fa"):  # [{fa, t, o, y}] de la cartelera y los estrenos
                    try:
                        pelis = json.loads(q1("fa"))
                    except Exception:
                        pelis = []
                    r = notasweb.notas_fa(pelis if isinstance(pelis, list) else [])
                else:
                    r = notasweb.notas_de((q1("tt") or "").split(","))
                if not webs.hay_tmdb():
                    r = {k: {**n, "sinTmdb": True} for k, n in r.items()}
                return self.send_json(r if q1("sin") else notasweb.sin_sinopsis(r))  # sin=1: con sinopsis (la ficha)
            if parts[1:] == ["idsnotas"]:  # ids de FilmAffinity, Letterboxd y SensaCine que le falten a una película
                tiene = {k: True for k in (q1("tiene") or "").split(",") if k}
                return self.send_json({k: v for k, v in webs.ids_notas(q1("t"), q1("y"), q1("imdb"), tiene).items() if k in WEBS_IDS})
            if parts[1:] == ["plataformas"]:
                try:
                    return self.send_json(webs.plataformas(q1("t"), q1("y"), bool(q1("serie"))))
                except Exception:
                    return self.send_json([])
            if parts[1:] == ["actualizar"]:
                return self.send_json({**(read_json(ACT_PATH, {}) or {}), "ahora": STATE.get("actualizando"), "paso": STATE.get("actualizando_paso"),
                                       "toca": nivel_que_toca(), "tarea": STATE.get("tarea")})
            if parts[1:] == ["salud"]:  # Estado de Filora: cada web de la que depende y desde cuándo falla
                r = salud.resumen(SALUD_PATH)
                v = version()
                return self.send_json({**r, "version": v, "arrancada": VERSION_ARRANQUE, "informe": salud.informe(r, v)})
            if parts[1:] == ["version"]:  # la versión con la que arrancó este servidor y la que hay en disco
                return self.send_json({"arrancada": VERSION_ARRANQUE, "disco": version()})
            if parts[1:] == ["estrenos"]:
                return self.send_json(read_json(EST_PATH, {"estrenos": [], "cines": []}))
            if parts[1:] == ["cartelera"]:
                return self.send_json(read_json(DATA / "cartelera.json", {"cines": []}))
            if parts[1:] == ["cines"]:
                return self.send_json(read_json(DATA / "cines_es.json", {"cines": []}))
            if parts[1:] == ["catalogo"]:
                cat = load_catalog()
                for c in cat:
                    r = imdb_notas.nota((c.get("ids") or {}).get("imdb"))
                    if r:
                        c["imdbNota"] = r
                return self.send_json(cat)
            if parts[1:] == ["buscar"]:
                q = (qs.get("q") or [""])[0].strip()
                return self.send_json(wiki.search_films(q) if len(q) >= 2 else [])
            if parts[1:] == ["excel"]:
                if not excel.XLSX_PATH.exists():
                    regenerate_excel()
                excel_al_dia()  # con lo último que has cambiado
                data = excel.XLSX_PATH.read_bytes()
                self.send_response(200)
                self.send_header("Content-Type", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet")
                self.send_header("Content-Disposition", "attachment; filename*=UTF-8''Filora.xlsx")
                self.send_header("Content-Length", str(len(data)))
                self.end_headers()
                return self.wfile.write(data)
            if parts[1:] == ["backup"]:
                data = DB_PATH.read_bytes()
                self.send_response(200)
                self.send_header("Content-Type", "application/json")
                self.send_header("Content-Disposition", f"attachment; filename=filora-{date.today()}.json")
                self.end_headers()
                return self.wfile.write(data)
            return self.send_json({"error": "no encontrado"}, 404)
        except Exception as e:
            return self.fallo(e)

    def static(self, parts):
        rel = "/".join(parts) or "index.html"
        f = (APP / rel).resolve()
        # la historia de los premios vive en data/premios (en Vercel se copia a app/ al publicar); solo esa carpeta
        if parts[:2] == ["data", "premios"] and not f.is_file():
            f = (DATA / "premios" / "/".join(parts[2:])).resolve()
            if not str(f).startswith(str((DATA / "premios").resolve())):
                f = APP / "index.html"
        elif not str(f).startswith(str(APP.resolve())) or not f.is_file():
            f = APP / "index.html"
        # el navegador guarda los archivos y solo pregunta si cambiaron (304, sin volver a bajarlos);
        # los datos grandes (premios, notas de IMDb, premios de personas) valen unas horas sin preguntar
        st = f.stat()
        etag = f'"{st.st_mtime_ns:x}-{st.st_size:x}"'
        datos = parts[:1] == ["data"] and f.suffix == ".json"
        cache = "max-age=21600, stale-while-revalidate=604800" if datos else "no-cache"
        if self.headers.get("If-None-Match") == etag:
            self.send_response(304)
            self.send_header("ETag", etag)
            self.send_header("Cache-Control", cache)
            self.end_headers()
            return
        data = f.read_bytes()
        # tipos fijos: en Windows mimetypes lee el registro y a veces da .js como text/plain y el navegador no lo ejecuta
        ctype = TIPOS.get(f.suffix.lower()) or mimetypes.guess_type(str(f))[0] or "application/octet-stream"
        if ctype.startswith("text/") or ctype in ("application/javascript", "application/json"):
            ctype += "; charset=utf-8"
        self.send_response(200)
        self.send_header("Content-Type", ctype)
        self.send_header("Content-Length", str(len(data)))
        self.send_header("Cache-Control", cache)
        self.send_header("ETag", etag)
        self.end_headers()
        self.wfile.write(data)

    # ---- POST / PUT / DELETE
    COLLS = {"peliculas": ("peliculas", "p", "film"), "series": ("series", "s", "tv"), "pendientes": ("pendientes", "w", None)}

    def do_POST(self):
        parts, _ = self.parts()
        try:
            if parts[:1] != ["api"]:
                return self.send_json({"error": "no encontrado"}, 404)
            if parts[1:] == ["salud"]:  # «Comprobar ahora» (tarda 10-40 s: todas a la vez)
                solo = self.body().get("solo")
                comprobar_salud(solo if isinstance(solo, list) else None)
                r = salud.resumen(SALUD_PATH)
                v = version()
                return self.send_json({**r, "version": v, "arrancada": VERSION_ARRANQUE, "informe": salud.informe(r, v)})
            if parts[1:] == ["apagar"]:  # lo pide una Filora nueva al arrancar (solo desde este PC)
                if self.client_address[0] not in ("127.0.0.1", "::1"):
                    return self.send_json({"error": "solo desde este PC"}, 403)
                def salir():
                    excel_al_dia()
                    with LOCK:  # espera a que termine de guardar lo que esté guardando
                        os._exit(0)
                threading.Timer(0.3, salir).start()
                return self.send_json({"ok": True})
            if parts[1:] == ["config"]:
                cfg = read_json(CFG_PATH, {}) or {}
                cuerpo = self.body()
                cfg.update({k: v for k, v in cuerpo.items() if v is not None})
                CFG_PATH.write_text(json.dumps(cfg, ensure_ascii=False, indent=1), encoding="utf-8")
                if cuerpo.get("tmdbKey"):  # clave nueva de TMDb: su nota para toda la colección (solo su API, rápido)
                    threading.Thread(target=completar_tmdb, kwargs={"espera": 3}, daemon=True).start()
                return self.send_json({"ok": True})
            if parts[1:] == ["sync"]:
                lote = self.body().get("peliculas")
                if isinstance(lote, list):  # la app guarda varias películas completadas de una vez
                    with LOCK:
                        db = load_db()
                        por_id = {x["id"]: x for x in db["peliculas"]}
                        n = 0
                        for nueva in lote:
                            if not isinstance(nueva, dict):
                                continue
                            it = por_id.get(nueva.get("id"))
                            if it is not None:
                                it.update({k: v for k, v in nueva.items() if k != "id"})
                                it["mod"] = ahora()
                                n += 1
                        if n:
                            save_db(db)
                    return self.send_json({"ok": True, "guardadas": n})
                ok = sincronizar_todo()
                return self.send_json({"ok": ok, "sync": STATE["sync"]})
            if parts[1:] == ["actualizar"]:
                nivel = (self.body() or {}).get("nivel") or "auto"
                if STATE.get("actualizando"):
                    return self.send_json({"ok": False, "ya": STATE["actualizando"]})
                elegido = nivel if nivel in CADA else nivel_que_toca()
                threading.Thread(target=actualizar, args=(elegido,), daemon=True).start()
                return self.send_json({"ok": True, "nivel": elegido})
            if parts[1:] == ["excel", "regenerar"]:
                regenerate_excel()
                return self.send_json({"ok": STATE["excel_error"] is None, **STATE})
            if parts[1:] == ["excel", "importar"]:
                if excel.XLSX_PATH.exists() and excel.XLSX_PATH.stat().st_mtime <= STATE["excel_mtime"] + 1:
                    excel_al_dia()  # no lo has tocado: que no vuelva atrás lo último que has cambiado en la app
                with LOCK:
                    db, res = excel.import_pro(excel.XLSX_PATH, load_db())
                    save_db(db)
                return self.send_json({"ok": True, **res})
            if parts[1:] == ["estrenos", "actualizar"]:  # siempre FilmAffinity (la clave de TMDb es solo para notas y sinopsis)
                import cartelera
                cartelera.main()
                est = read_json(EST_PATH, {})
                return self.send_json({"ok": True, "estrenos": len(est.get("estrenos", []))})
            if len(parts) == 2 and parts[1] in self.COLLS:
                key, prefix, kind = self.COLLS[parts[1]]
                item = validar_item(self.body(), True)
                with LOCK:
                    db = load_db()
                    item["id"] = next_id(db[key], prefix)
                    item["mod"] = ahora()
                    item.setdefault("añadido", datetime.now().isoformat(timespec="seconds"))
                    if key == "peliculas":
                        item.setdefault("ids", {})
                        item.setdefault("taquilla", {})
                        item.setdefault("origen", "app")
                    db[key].append(item)
                    # si estaba en pendientes, se quita
                    if key == "peliculas" and item.get("desdePendiente"):
                        wid = item.pop("desdePendiente")
                        db["pendientes"] = [w for w in db["pendientes"] if w["id"] != wid]
                        db.setdefault("borrados", {})[wid] = ahora()
                    save_db(db)
                if kind:
                    enrich_background(kind, item["id"])
                return self.send_json(item, 201)
            return self.send_json({"error": "no encontrado"}, 404)
        except Exception as e:
            return self.fallo(e)

    def do_PUT(self):
        parts, _ = self.parts()
        try:
            if parts == ["api", "preferencias"]:
                with LOCK:
                    db = load_db()
                    db["preferencias"] = {**(db.get("preferencias") or {}), **preferencias_validas(self.body()), "mod": ahora()}
                    save_db(db)
                return self.send_json(db["preferencias"])
            if len(parts) == 3 and parts[0] == "api" and parts[1] in self.COLLS:
                key, _, kind = self.COLLS[parts[1]]
                data = validar_item(self.body(), False)
                with LOCK:
                    db = load_db()
                    it = next((x for x in db[key] if x["id"] == parts[2]), None)
                    if not it:
                        return self.send_json({"error": "no existe"}, 404)
                    data.pop("id", None)
                    it.update(data)
                    it["mod"] = ahora()
                    save_db(db)
                return self.send_json(it)
            return self.send_json({"error": "no encontrado"}, 404)
        except Exception as e:
            return self.fallo(e)

    def do_DELETE(self):
        parts, _ = self.parts()
        if len(parts) == 3 and parts[0] == "api" and parts[1] in self.COLLS:
            key = self.COLLS[parts[1]][0]
            with LOCK:
                db = load_db()
                db[key] = [x for x in db[key] if x["id"] != parts[2]]
                db.setdefault("borrados", {})[parts[2]] = ahora()
                save_db(db)
            return self.send_json({"ok": True})
        return self.send_json({"error": "no encontrado"}, 404)


def _necesita_notas_web(p, viejas=60):
    i, w = p.get("ids") or {}, p.get("notasWeb")
    if not any(i.get(k) for k in WEBS_IDS):
        return False
    if not w:
        return True
    dias = (date.today() - date.fromisoformat(w.get("t", "2000-01-01"))).days
    falta = any(i.get(k) and not w.get("sc" if c == "ac" else c) for k, c in CORTO_IDS.items()
                if (k != "tmdb" or (webs.hay_tmdb() and not w.get("tmSin")))  # TMDb sin votos: no cuenta como hueco
                and (k != "metacritic" or not w.get("mcTbd")))  # Metacritic sin Metascore todavía: tampoco
    reciente = (p.get("anio") or 0) >= date.today().year - 1  # las de este año y el pasado aún reciben votos: cada semana
    return dias > (7 if reciente else viejas) or (falta and dias > 3)


def poner_al_dia():
    """Al arrancar: taquilla de las películas recientes (aún en cines o recién salidas) cada semana,
    y cartel, ids y datos de las que no se reconocieron todavía (como «Completar mi colección»)."""
    time.sleep(45)
    try:  # países escritos de otra forma («Estados unidos»): se corrigen en la colección y el Excel
        with LOCK:
            db = load_db()
            antes = json.dumps([[x.get("pais") for x in db.get(c) or [] if isinstance(x, dict)] for c in ("peliculas", "pendientes", "series")], ensure_ascii=False)
            normalizar_paises(db)
            if json.dumps([[x.get("pais") for x in db.get(c) or [] if isinstance(x, dict)] for c in ("peliculas", "pendientes", "series")], ensure_ascii=False) != antes:
                save_db(db)
    except Exception:
        pass
    try:
        wmcache.limpiar(60)
    except Exception:
        pass
    try:
        completar_tmdb()  # con clave de TMDb: su nota para las que no la tengan (solo su API; nada si ya están)
    except Exception as e:
        print("  TMDb:", e)
    try:
        completar_series(30)  # tus series: id de IMDb, fichas en las webs y sus notas (para la nota final)
    except Exception as e:
        print("  Series:", e)
    taquilla_al_dia()
    with LOCK:
        pelis = [dict(p) for p in load_db()["peliculas"]]
    sin_datos = [p["id"] for p in pelis if not (p.get("ids") or {}).get("wikidata") or not p.get("poster")]
    for pid in sin_datos[:30]:
        enrich_background("film", pid)
        time.sleep(4)
    STATE["al_dia"] = datetime.now().isoformat(timespec="seconds")


def taquilla_al_dia(viejas=None, limite=200):
    """Box Office Mojo: las de este año y el pasado cada semana (aún recaudan); con `viejas`, también
    las antiguas consultadas hace más de esos días (la actualización grande, por reestrenos)."""
    hoy = date.today()
    with LOCK:
        pelis = [dict(p) for p in load_db()["peliculas"]]
    def toca_taquilla(p):
        imdb = (p.get("ids") or {}).get("imdb")
        if not imdb:
            return False
        hecho = (p.get("taquilla") or {}).get("consultado")
        if not hecho or "paises" not in (p.get("taquilla") or {}):  # sin países (de antes de dic-2026): una vez más
            return True
        dias = (hoy - date.fromisoformat(hecho[:10])).days
        return dias > 7 if (p.get("anio") or 0) >= hoy.year - 1 else bool(viejas and dias > viejas)
    for p in [p for p in pelis if toca_taquilla(p)][:limite]:
        try:
            datos = taquilla.consultar(p["ids"]["imdb"])
        except Exception:
            time.sleep(5)
            continue
        with LOCK:
            db = load_db()
            it = next((x for x in db["peliculas"] if x["id"] == p["id"]), None)
            if it:
                taquilla.aplicar(it, datos)
                it["mod"] = ahora()
                save_db(db)
        time.sleep(1.5)


# ------------------------------------------------------------------ actualizaciones programadas
# Windows lanza cada día tools/actualizar.py con pythonw (sin ventana) y aquí se decide qué toca:
#   diaria  · dónde ver tus pendientes (JustWatch) y notas web de lo reciente   (unos minutos)
#   semanal · + taquilla de lo reciente, notas de IMDb y datos/carteles que falten (media hora)
#   mensual · + notas web y taquilla de TODA la colección y limpieza de copias     (una o dos horas)
ACT_PATH = CFG_PATH.parent / "actualizaciones.json"
SALUD_PATH = CFG_PATH.parent / "salud.json"


def comprobar_salud(solo=None):
    """Estado de Filora (tools/salud.py): prueba cada web con una película de referencia y guarda el resultado."""
    cfg = read_json(CFG_PATH, {}) or {}
    if os.name == "nt" and STATE.get("tarea") != "programada":  # «Comprobar ahora» vuelve a intentar crear la tarea diaria
        try:
            programar_tarea()
        except Exception:
            pass
    try:
        salud.relanzar_robot(ROOT, cfg, SALUD_PATH)
    except Exception:
        pass
    return salud.comprobar(ROOT, cfg, read_json(ACT_PATH, {}) or {}, STATE, cfg.get("web") or WEB, SALUD_PATH, solo)


def version():
    try:
        r = subprocess.run(["git", "log", "-1", "--format=%h %cs"], cwd=ROOT, capture_output=True, text=True, timeout=5)
        return r.stdout.strip()
    except Exception:
        return ""


def salud_al_arrancar():
    """Al arrancar: si la última comprobación tiene más de 12 horas, se repite por detrás."""
    time.sleep(90)
    h = salud._horas(salud.leer(SALUD_PATH).get("comprobado"))
    if h is None or h > 12:
        try:
            comprobar_salud()
        except Exception as e:
            print(f"  Estado de Filora: {e}")
CADA = {"diaria": 1, "semanal": 7, "mensual": 30}


def nivel_que_toca():
    hechas = read_json(ACT_PATH, {}) or {}
    for nivel in ("mensual", "semanal"):
        t = hechas.get(nivel)
        if not t or (datetime.now() - datetime.fromisoformat(t)).days >= CADA[nivel]:
            return nivel
    return "diaria"


def plataformas_pendientes(dias=1):
    """Dónde ver cada pendiente (suscripción, gratis, alquiler o compra; JustWatch). Se guarda en el pendiente."""
    with LOCK:
        L = [dict(w) for w in load_db().get("pendientes", [])]
    hechas = {}
    def guardar():
        if not hechas:
            return
        with LOCK:
            db = load_db()
            for w in db.get("pendientes", []):
                if w["id"] in hechas:
                    w["plataformas"] = hechas[w["id"]]
                    w["mod"] = ahora()
            save_db(db)
        hechas.clear()
    hoy = date.today().isoformat()
    for w in L:
        t = (w.get("plataformas") or {}).get("t")
        if t and (date.today() - date.fromisoformat(t[:10])).days < dias:
            continue
        try:
            serie = bool(w.get("serie"))  # las series pendientes se buscan como serie (SHOW) en JustWatch
            l = webs.plataformas(w.get("titulo"), w.get("anio"), serie)
            if not l and w.get("tituloOriginal") and w["tituloOriginal"] != w.get("titulo"):
                l = webs.plataformas(w["tituloOriginal"], w.get("anio"), serie)
        except Exception:
            time.sleep(3)
            continue
        hechas[w["id"]] = {"t": hoy, "l": l}
        if len(hechas) >= 25:
            guardar()
        time.sleep(0.8)
    guardar()


WEBS_IDS = {"filmaffinity": "P480", "letterboxd": "P6127", "allocine": "P1265", "metacritic": "P1712", "tmdb": "P4947"}
CORTO_IDS = {"filmaffinity": "fa", "letterboxd": "lb", "allocine": "ac", "metacritic": "mc", "tmdb": "tm"}


def completar_ids_notas(limite=60):
    """Que cada película tenga su ficha en FilmAffinity, Letterboxd y SensaCine (para sus 4 notas):
    primero Wikidata en lote y, si no los tiene, las propias webs (Letterboxd por IMDb; SensaCine y
    FilmAffinity por título y año). Lo que no se encuentra no se reintenta en 30 días."""
    with LOCK:
        pelis = [dict(p) for p in load_db()["peliculas"]]
    hoy = date.today()
    faltan = [p for p in pelis if any(not (p.get("ids") or {}).get(k) for k in WEBS_IDS)]
    nuevos = {}
    qs = {p["ids"]["wikidata"]: p["id"] for p in faltan if (p.get("ids") or {}).get("wikidata")}
    lista = list(qs)
    for i in range(0, len(lista), 150):
        q = "SELECT ?f %s WHERE { VALUES ?f { %s } %s }" % (" ".join("?" + c for c in CORTO_IDS.values()), " ".join("wd:" + x for x in lista[i:i + 150]),
                                                           " ".join(f"OPTIONAL {{ ?f wdt:{WEBS_IDS[k]} ?{c} }}" for k, c in CORTO_IDS.items()))
        try:
            code, data, _ = wmcache.leer("https://query.wikidata.org/sparql?format=json&query=" + urllib.parse.quote(q))
            filas = json.loads(data.decode("utf-8"))["results"]["bindings"] if code == 200 else []
        except Exception:
            filas = []
        for b in filas:
            pid = qs.get(b["f"]["value"].rsplit("/", 1)[-1])
            for k, c in CORTO_IDS.items():
                if pid and c in b:
                    nuevos.setdefault(pid, {}).setdefault(k, b[c]["value"])
    hechas = 0
    for p in faltan:
        ids = {**(p.get("ids") or {}), **nuevos.get(p["id"], {})}
        if all(ids.get(k) for k in WEBS_IDS) or hechas >= limite:
            continue
        reciente = lambda t: t and (hoy - date.fromisoformat(t[:10])).days < 30
        bloq = reciente(p.get("intentoIds2"))  # «2»: desde que hay Metacritic y TMDb se busca una vez más
        # Metacritic va aparte (intentoMc): su búsqueda mejoró en dic-2026 y lo que no se encontró se busca otra vez
        if bloq and (ids.get("metacritic") or reciente(p.get("intentoMc"))):
            continue
        tiene = {k: bool(ids.get(k)) or (bloq and k != "metacritic") for k in WEBS_IDS}
        try:
            extra = webs.ids_notas(p.get("tituloOriginal") or p.get("titulo"), p.get("anio"), ids.get("imdb"), tiene)
            if not bloq and not extra.get("filmaffinity") and not ids.get("filmaffinity") and p.get("tituloOriginal") and p.get("titulo") != p.get("tituloOriginal"):
                extra = {**webs.ids_notas(p.get("titulo"), p.get("anio"), None, {"letterboxd": True, "allocine": True, "metacritic": True, "tmdb": True}), **extra}
        except Exception:
            extra = {"_reintentar": True}
        reintentar = extra.get("_reintentar")
        nuevos.setdefault(p["id"], {}).update({k: v for k, v in extra.items() if k in WEBS_IDS})
        if not bloq:
            nuevos[p["id"]]["_intento"] = hoy.isoformat()
        if not tiene["metacritic"] and not reintentar:  # si Metacritic no respondió, se vuelve a buscar mañana
            nuevos[p["id"]]["_intentoMc"] = hoy.isoformat()
        hechas += 1
        time.sleep(2)
    if not nuevos:
        return 0
    cambiadas = []
    with LOCK:
        db = load_db()
        for it in db["peliculas"]:
            n = nuevos.get(it["id"])
            if not n:
                continue
            intento, intento_mc = n.pop("_intento", None), n.pop("_intentoMc", None)
            ids = it.setdefault("ids", {})
            añade = {k: str(v) for k, v in n.items() if v and not ids.get(k)}
            if añade:
                ids.update(añade)
                cambiadas.append(it["id"])
            if intento:
                it["intentoIds2"] = intento
            if intento_mc:
                it["intentoMc"] = intento_mc
            it["mod"] = ahora()
        save_db(db)
    if cambiadas:  # con los ids nuevos, sus notas ya
        completar_notas_web(solo=cambiadas, espera=0, forzar=True)
    return len(cambiadas)


def resumen_icaa(d):
    """Lo que se guarda en cada película de la colección de su ficha del ICAA (para «Tus compañías» y la ficha)."""
    if not d:
        return {}
    return {"id": d.get("id"), "estreno": d.get("estreno"), "esp": d.get("espectadores"), "rec": d.get("recaudacion"),
            "dist": [x["n"] for x in d.get("distribuidoras") or [] if x.get("rol") == "España"],
            "prod": [[x["n"], x.get("pct")] for x in d.get("productoras") or []]}


def completar_icaa(limite=40):
    """Distribuidora en España, espectadores y recaudación (catálogo del ICAA) de las películas de tu colección.
    Las de este año y el pasado se refrescan cada 30 días (siguen en cartel); lo que no está, no se reintenta en 60."""
    with LOCK:
        pelis = [dict(p) for p in load_db()["peliculas"]]
    hoy = date.today()
    def toca(p):
        e, i = p.get("espana"), p.get("intentoIcaa")
        if e:
            return int(p.get("anio") or 0) >= hoy.year - 1 and (hoy - date.fromisoformat(str(e.get("t") or "2000-01-01")[:10])).days > 30
        return not i or (hoy - date.fromisoformat(str(i)[:10])).days > 60
    nuevos = {}
    for p in [p for p in pelis if toca(p)][:limite]:
        try:
            d = icaa.pelicula(p.get("titulo"), p.get("anio"), p.get("director"), p.get("tituloOriginal"))
        except Exception:
            d = {}
        nuevos[p["id"]] = {**resumen_icaa(d), "t": hoy.isoformat()} if d else None
        time.sleep(1.5)
    if not nuevos:
        return 0
    with LOCK:
        db = load_db()
        for it in db["peliculas"]:
            if it["id"] not in nuevos:
                continue
            if nuevos[it["id"]]:
                it["espana"] = nuevos[it["id"]]
            else:
                it["intentoIcaa"] = hoy.isoformat()
            it["mod"] = ahora()
        save_db(db)
    return sum(1 for v in nuevos.values() if v)


def datos_que_faltan(limite=400):
    with LOCK:
        pelis = [dict(p) for p in load_db()["peliculas"]]
    hoy = date.today()
    def toca(p):
        if (p.get("ids") or {}).get("wikidata") and p.get("poster"):
            return False
        i = p.get("intento")
        return not i or (hoy - date.fromisoformat(str(i)[:10])).days > 30
    for p in [p for p in pelis if toca(p)][:limite]:
        enrich_background("film", p["id"])
        time.sleep(4)
    time.sleep(20)  # que terminen los últimos


def actualizar(nivel="auto"):
    """Pone Filora al día según el nivel (o el que toque). Devuelve el nivel hecho."""
    nivel = nivel_que_toca() if nivel not in CADA else nivel
    if STATE.get("actualizando"):
        return None
    STATE["actualizando"] = nivel
    try:
        pasos = [("fichas de FilmAffinity, Letterboxd y SensaCine", lambda: completar_ids_notas(400 if nivel == "mensual" else 60)),
                 ("dónde ver tus pendientes", lambda: plataformas_pendientes(1)),
                 ("datos de España (ICAA)", lambda: completar_icaa(400 if nivel == "mensual" else 40)),
                 ("nota de TMDb", lambda: completar_tmdb(espera=0)),
                 ("notas de las webs", lambda: completar_notas_web(espera=0, viejas=30)),
                 ("tus series y sus notas", lambda: completar_series(200 if nivel == "mensual" else 40)),
                 ("notas de pendientes, cartelera y estrenos", precargar_notas),
                 ("compañías del directorio", lambda: companias.preparar(companias.del_directorio(), 80 if nivel == "mensual" else 15))]
        if nivel in ("semanal", "mensual"):
            pasos += [("notas de IMDb", completar_notas_imdb),
                      ("episodios de IMDb", lambda: imdb_episodios.asegurar(fondo=False)),
                      ("taquilla", lambda: taquilla_al_dia(viejas=365 if nivel == "mensual" else None, limite=800 if nivel == "mensual" else 200)),
                      ("datos y carteles que faltan", lambda: datos_que_faltan(400 if nivel == "mensual" else 60))]
        if nivel == "mensual":
            pasos += [("limpieza de copias", lambda: wmcache.limpiar(60))]
        hechos, fallidos = [], []
        for nombre, fn in pasos:
            STATE["actualizando_paso"] = nombre
            try:
                fn()
                hechos.append(nombre)
            except Exception as e:
                print(f"  Actualización ({nombre}): {e}")
                fallidos.append([nombre, str(e)[:160]])
        hechas = read_json(ACT_PATH, {}) or {}
        hechas[nivel] = datetime.now().isoformat(timespec="seconds")
        if nivel == "mensual":
            hechas["semanal"] = hechas["diaria"] = hechas[nivel]
        elif nivel == "semanal":
            hechas["diaria"] = hechas[nivel]
        hechas["ultima"] = {"nivel": nivel, "fin": hechas[nivel], "pasos": hechos}
        hechas["fallidos"] = fallidos
        ACT_PATH.write_text(json.dumps(hechas, ensure_ascii=False, indent=1), encoding="utf-8")
        STATE["actualizando_paso"] = "comprobar las webs"
        try:
            comprobar_salud()
        except Exception as e:
            print(f"  Estado de Filora: {e}")
        try:
            sincronizar_todo()
        except Exception:
            pass
        return nivel
    finally:
        STATE["actualizando"] = None
        STATE["actualizando_paso"] = None


def primera_actualizacion():
    """Si nunca se ha hecho la actualización grande, se hace ya: 10 minutos después de abrir Filora, cuando
    ya han terminado las tareas del arranque (para no pedir a FilmAffinity lo mismo dos veces a la vez)."""
    time.sleep(600)
    if not (read_json(ACT_PATH, {}) or {}).get("mensual"):
        actualizar("mensual")


def programar_tarea():
    """Crea (o renueva) la tarea de Windows que lanza la actualización cada día sin abrir ventanas."""
    if os.name != "nt":
        return False
    cfg = read_json(CFG_PATH, {}) or {}
    try:
        import actualizar as act
    except Exception as e:
        STATE["tarea"] = f"sin programar: {e}"[:300]
        return False
    # dic-2026: se apuntaba como creada una vez y no se volvía a mirar; si alguien (o Windows) la borra, se rehace
    if cfg.get("tarea_programada") == 1 and act.existe_tarea() is not False:
        STATE["tarea"] = "programada"
        return True
    try:
        ok, msg = act.programar()
        if ok and act.existe_tarea() is False:
            ok, msg = False, "Windows dice que la ha creado pero no aparece"
    except Exception as e:
        ok, msg = False, str(e)
    if ok:
        cfg = read_json(CFG_PATH, {}) or {}
        cfg["tarea_programada"] = 1
        CFG_PATH.write_text(json.dumps(cfg, ensure_ascii=False, indent=1), encoding="utf-8")
    STATE["tarea"] = "programada" if ok else f"sin programar: {msg}"[:300]
    return ok


def completar_notas_web(solo=None, espera=20, viejas=60, forzar=False):
    """Notas de FilmAffinity, Letterboxd y SensaCine de cada película (para la nota final).
    Las pide el propio PC (tools/webs.py) poco a poco y se guardan cada 20 películas.
    Al arrancar repasa toda la colección; tras añadir una película (solo=[id]) solo esa."""
    time.sleep(espera)
    with LOCK:
        pendientes = [p["id"] for p in load_db()["peliculas"] if (solo is None or p["id"] in solo) and (forzar or _necesita_notas_web(p, viejas))]
    hechas = {}
    def guardar():
        if not hechas:
            return
        with LOCK:
            db = load_db()
            for p in db["peliculas"]:
                if p["id"] in hechas:
                    h = dict(hechas[p["id"]])
                    sin = h.pop("_sinopsis", None)
                    if sin and not p.get("sinopsis"):
                        p["sinopsis"] = sin
                    p["notasWeb"] = {**(p.get("notasWeb") or {}), **h}
                    p["mod"] = ahora()
            save_db(db)
        hechas.clear()
    for pid in pendientes:
        with LOCK:
            p = next((x for x in load_db()["peliculas"] if x["id"] == pid), None)
        if not p:
            continue
        i = p.get("ids") or {}
        n = webs.notas_externas(i.get("filmaffinity"), i.get("letterboxd"), i.get("allocine"), i.get("metacritic"), i.get("tmdb"))
        w = {"t": date.today().isoformat()}
        for c in ("fa", "lb", "mc", "tm"):
            if (n.get(c) or {}).get("v") is not None:
                w[c] = [n[c]["v"], n[c].get("n")]
        if n.get("sc"):
            w["sc"] = n["sc"]
        if n.get("sinopsis") and not p.get("sinopsis"):
            w["_sinopsis"] = n["sinopsis"]
        if n.get("mcTbd") and not w.get("mc"):
            w["mcTbd"] = True  # tiene ficha en Metacritic pero aún sin Metascore: no es un hueco que reintentar a los 3 días
        hechas[pid] = w
        if len(hechas) >= 20:
            guardar()
        time.sleep(1.5)
    guardar()


def completar_tmdb(espera=0, limite=3000):
    """Solo TMDb (su API oficial, rápida; no lee ninguna web): el id y la nota de cada película que no la
    tenga. Se lanza al guardar la clave y en cada actualización. Lo que TMDb no tiene (o sin votos) se
    apunta en notasWeb.tmSin y no se vuelve a preguntar en 60 días."""
    time.sleep(espera)
    if not webs.hay_tmdb():
        return 0
    hoy = date.today()
    with LOCK:
        pelis = [dict(p) for p in load_db()["peliculas"]]
    hechas, total = {}, 0

    def guardar():
        if not hechas:
            return
        with LOCK:
            db = load_db()
            for p in db["peliculas"]:
                if p["id"] in hechas:
                    tm, d = hechas[p["id"]]
                    if tm:
                        p["ids"] = {**(p.get("ids") or {}), "tmdb": str(tm)}
                    w = dict(p.get("notasWeb") or {"t": hoy.isoformat()})
                    if d and d.get("v") is not None:
                        w["tm"] = [d["v"], d.get("n")]
                        w.pop("tmSin", None)
                    else:
                        w["tmSin"] = hoy.isoformat()
                    p["notasWeb"] = w
                    p["mod"] = ahora()
            save_db(db)
        hechas.clear()

    for p in pelis:
        i, w = p.get("ids") or {}, p.get("notasWeb") or {}
        if w.get("tm") or not (i.get("tmdb") or i.get("imdb")):
            continue
        if w.get("tmSin") and (hoy - date.fromisoformat(w["tmSin"][:10])).days < 60:
            continue
        if total >= limite:
            break
        try:
            tm = i.get("tmdb") or webs.tm_por_imdb(i["imdb"])
            d = webs.tmdb_peli(tm) if tm else None
        except Exception:
            continue
        hechas[p["id"]] = (tm, d)
        total += 1
        if len(hechas) >= 50:
            guardar()
        time.sleep(0.15)
    guardar()
    STATE["tmdb_hechas"] = total
    return total


def _titulos_tmdb(tm, temporadas):
    """{(temporada, episodio): (título en español, fecha)} de la API de TMDb (una petición por temporada)."""
    from concurrent.futures import ThreadPoolExecutor
    tid = str(tm)[3:] if str(tm).startswith("tv:") else str(tm)
    if not tid.isdigit():
        return {}

    def temporada(n):
        try:
            d = webs.cacheado(f"tmdbtemp|{tid}|{n}", 72, lambda: webs._api_tmdb(f"/tv/{tid}/season/{n}", language="es-ES") or {})
        except Exception:
            return []
        return [((n, x.get("episode_number")), ((x.get("name") or "").strip(), x.get("air_date") or "")) for x in d.get("episodes") or []]
    with ThreadPoolExecutor(6) as ex:
        return dict(par for L in ex.map(temporada, temporadas[:60]) for par in L)


def episodios_serie(tt, tm=None):
    """Nota de IMDb de cada episodio (índice semanal de tools/imdb_episodios.py) con su título y fecha en español
    (TMDb, si hay clave): {temporadas: [{n, eps: [{e, v, n, tt, t, f}]}]}; mientras se prepara el índice, {preparando}."""
    imdb_episodios.asegurar()
    L = imdb_episodios.de_serie(tt)
    if L is None:
        return {"preparando": True, "error": imdb_episodios.ESTADO.get("error")}
    temps = sorted({x[0] for x in L})
    tits = {}
    if L and webs.hay_tmdb():
        try:
            tm = tm or webs.tm_por_imdb(tt, True)
            if tm:
                tits = _titulos_tmdb(tm, temps)
        except Exception:
            tits = {}
    out = []
    for n in temps:
        eps = []
        for s, e, v, votos, ide in L:
            if s == n:
                t, fch = tits.get((s, e), ("", ""))
                eps.append({"e": e, "v": v, "n": votos, "tt": ide, **({"t": t} if t and not re.fullmatch(r"(Episodio|Episode) \d+", t) else {}), **({"f": fch} if fch else {})})
        out.append({"n": n, "eps": eps})
    return {"temporadas": out, **({"tm": str(tm)} if tm else {})}


SERIES_IDS = {"filmaffinity": ("P480", ""), "metacritic": ("P1712", ""), "tmdb": ("P4983", "tv:"), "allocine": ("P1267", "s")}


def _norm_t(t):
    t = unicodedata.normalize("NFKD", str(t or "")).encode("ascii", "ignore").decode().lower()
    return re.sub(r"[^a-z0-9]+", "", t)


def _anio_serie(s):
    m = re.match(r"\s*(\d{4})", str(s.get("anios") or s.get("anio") or ""))
    return int(m.group(1)) if m else None


def _serie_imdb(s):
    """Id de IMDb de una serie tuya por el buscador de IMDb: mismo título (o el original) y año de inicio ±1."""
    titulos = [t for t in (s.get("tituloOriginal"), s.get("titulo")) if t]
    anio = _anio_serie(s)
    for t in titulos:
        for x in (webs.buscar_imdb(t, True) or {}).get("series") or []:
            a = re.match(r"(\d{4})", x.get("anios") or "")
            if _norm_t(x.get("titulo")) in {_norm_t(y) for y in titulos} and (not anio or not a or abs(int(a.group(1)) - anio) <= 1):
                return x
    return None


def completar_series(limite=40, viejas=30):
    """Tus series, como las películas: id de IMDb (buscador de IMDb), sus fichas en FilmAffinity, Metacritic,
    TMDb y SensaCine (Wikidata por su id de IMDb y, si no, las webs) y sus notas (notasWeb e imdbNota) para la
    nota final. Lo que no se encuentra se apunta en intentoSerie y no se vuelve a buscar en 30 días."""
    hoy = date.today()
    reciente = lambda t, d: bool(t) and (hoy - date.fromisoformat(str(t)[:10])).days < d
    with LOCK:
        series = [dict(s) for s in load_db().get("series", [])]
    todo = [s for s in series if not reciente(s.get("intentoSerie"), 30) and (
        not (s.get("ids") or {}).get("imdb") or not reciente((s.get("notasWeb") or {}).get("t"), viejas))]
    todo.sort(key=lambda s: (s.get("nota") is None, -(s.get("nota") or 0)))  # primero las que tienen tu nota
    cambios = {}
    for s in todo[:limite]:
        ids, c = dict(s.get("ids") or {}), {}
        try:
            if not ids.get("imdb"):
                x = _serie_imdb(s)
                if not x:
                    cambios[s["id"]] = {"intentoSerie": hoy.isoformat()}
                    continue
                ids["imdb"] = x["imdb"]
                if x.get("poster") and not s.get("poster"):
                    c["poster"] = x["poster"]
            faltan = [k for k in SERIES_IDS if not ids.get(k)]
            if faltan:  # Wikidata por su id de IMDb
                q = "SELECT %s WHERE { ?f wdt:P345 \"%s\" . %s } LIMIT 1" % (" ".join("?" + k for k in faltan), ids["imdb"],
                                                                           " ".join(f"OPTIONAL {{ ?f wdt:{SERIES_IDS[k][0]} ?{k} }}" for k in faltan))
                try:
                    code, data, _ = wmcache.leer("https://query.wikidata.org/sparql?format=json&query=" + urllib.parse.quote(q))
                    filas = json.loads(data.decode("utf-8"))["results"]["bindings"] if code == 200 else []
                except Exception:
                    filas = []
                for k in faltan:
                    if filas and k in filas[0]:
                        ids[k] = SERIES_IDS[k][1] + filas[0][k]["value"]
            anio, t = _anio_serie(s), s.get("tituloOriginal") or s.get("titulo")
            if not ids.get("tmdb") and webs.hay_tmdb():
                ids["tmdb"] = webs.tm_por_imdb(ids["imdb"], True) or None
            if not ids.get("metacritic"):
                try:
                    ids["metacritic"] = webs.mc_buscar(ids["imdb"], t, anio, "tv") or None
                except Exception:
                    pass  # Metacritic no respondió: otra vez será
            if not ids.get("filmaffinity"):
                ids["filmaffinity"] = webs.fa_buscar(s.get("titulo") or t, anio) or None
            ids = {k: v for k, v in ids.items() if v}
            n = webs.notas(ids.get("filmaffinity"), None, ids.get("allocine"), ids.get("metacritic"), ids.get("tmdb"))
            w = {"t": hoy.isoformat()}
            for k in ("fa", "mc", "tm"):
                if (n.get(k) or {}).get("v") is not None:
                    w[k] = [n[k]["v"], n[k].get("n")]
            if n.get("sc"):
                w["sc"] = n["sc"]
            if n.get("mcTbd") and not w.get("mc"):
                w["mcTbd"] = True
            c.update({"ids": ids, "notasWeb": {**(s.get("notasWeb") or {}), **w}})
            r = imdb_notas.nota(ids["imdb"])
            if r:
                c["imdbNota"] = r
            if n.get("sinopsis") and not s.get("sinopsis"):
                c["sinopsis"] = n["sinopsis"]
        except Exception as e:
            print("  Serie", s.get("titulo"), e)
            continue
        cambios[s["id"]] = c
        time.sleep(1.5)
    if cambios:
        with LOCK:
            db = load_db()
            for s in db.get("series", []):
                if s["id"] in cambios:
                    s.update(cambios[s["id"]])
                    s["mod"] = ahora()
            save_db(db)
    return len(cambios)


def precargar_notas():
    """Notas de las 6 webs de tus pendientes, la cartelera de tus cines y los próximos estrenos,
    guardadas en data/cache/notasweb.json: al abrir su ficha o verlas en una lista ya están."""
    with LOCK:
        pend = [dict(w) for w in load_db().get("pendientes", [])]
    tts = [(w.get("ids") or {}).get("imdb") for w in pend]
    fas = [{"fa": (w.get("ids") or {}).get("filmaffinity") or w.get("fa"), "t": w.get("titulo"), "o": w.get("tituloOriginal"), "y": w.get("anio")}
           for w in pend if not (w.get("ids") or {}).get("imdb")]
    cart = read_json(DATA / "cartelera.json", {}) or {}
    for c in cart.get("cines", []):
        for p in c.get("peliculas", []):
            fas.append({"fa": p.get("fa"), "t": p.get("titulo"), "o": p.get("original"), "y": p.get("anio")})
    hoy = date.today().isoformat()
    for e in (read_json(EST_PATH, {}) or {}).get("estrenos", []):
        if (e.get("fecha") or "") <= hoy:  # sin estrenar no hay notas
            fas.append({"fa": e.get("fa"), "t": e.get("titulo"), "o": e.get("original"), "y": int(e["fecha"][:4]) if e.get("fecha") else None})
    return notasweb.precargar(tts, [f for f in fas if f.get("fa")])


def completar_notas_imdb():
    """Nota y votos de IMDb para cada película (la predicción de gustos los usa)."""
    try:
        imdb_notas.asegurar_datos()  # la descarga (unos segundos) fuera del cerrojo: la app sigue guardando
        with LOCK:
            db = load_db()
            if imdb_notas.rellenar(db):
                save_db(db)
    except Exception as e:
        print("  Notas de IMDb no disponibles:", e)


def main():
    for stream in (sys.stdout, sys.stderr):
        try:
            stream.reconfigure(encoding="utf-8", errors="replace")
        except Exception:
            pass
    global VERSION_ARRANQUE
    VERSION_ARRANQUE = version()
    if not cerrar_filora_vieja():
        if "--no-browser" not in sys.argv:
            webbrowser.open(f"http://localhost:{PORT}")
        sys.exit(1)
    asegurar_db()
    if not excel.XLSX_PATH.exists() or DB_PATH.stat().st_mtime > excel.XLSX_PATH.stat().st_mtime:
        regenerate_excel()  # no existe o se cerró la ventana antes de pasarle el último cambio
    else:
        STATE["excel_mtime"] = excel.XLSX_PATH.stat().st_mtime
    global EXCEL_FONDO
    EXCEL_FONDO = True
    threading.Thread(target=hilo_sync, daemon=True).start()
    threading.Thread(target=completar_notas_imdb, daemon=True).start()
    threading.Thread(target=completar_notas_web, daemon=True).start()
    threading.Thread(target=poner_al_dia, daemon=True).start()
    threading.Thread(target=hilo_excel, daemon=True).start()
    threading.Thread(target=programar_tarea, daemon=True).start()
    threading.Thread(target=primera_actualizacion, daemon=True).start()
    threading.Thread(target=salud_al_arrancar, daemon=True).start()
    srv = Servidor(("127.0.0.1", PORT), Handler)
    url = f"http://localhost:{PORT}"
    print(f"\n  Filora en marcha → {url}\n  (Cierra esta ventana para apagarla)\n")
    if "--no-browser" not in sys.argv:
        threading.Timer(0.8, lambda: webbrowser.open(url)).start()
    try:
        srv.serve_forever()
    except KeyboardInterrupt:
        excel_al_dia()


if __name__ == "__main__":
    main()
