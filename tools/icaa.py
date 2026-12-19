"""Catálogo de cine del ICAA (Ministerio de Cultura): lo que pasa por España de cada película.

    GET /api/icaa?t=<título>&o=<original>&a=<año>&d=<director>   (server.py)
    python tools/icaa.py "Modelo 77" 2022

De la ficha oficial (sede.mcu.gob.es/CatalogoICAA): distribuidora en España y ventas internacionales, fecha de
estreno, espectadores y recaudación en España, productoras con su porcentaje y país (en las españolas y
coproducciones), ayudas públicas, fechas y lugares de rodaje. La ficha sale en inglés (Accept-Language: en) para
leerla siempre igual. Copia en disco (data/cache/icaa.json): 30 días si se encontró, 7 si no.
"""
import html
import json
import re
import sys
import threading
import time
import unicodedata
import urllib.parse
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
FICHERO = ROOT / "data" / "cache" / "icaa.json"
BASE = "https://sede.mcu.gob.es/CatalogoICAA"
UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140 Safari/537.36"
_cerrojo = threading.Lock()
_mem = None


def _get(url, timeout=20):
    for i in range(2):
        try:
            req = urllib.request.Request(url, headers={"User-Agent": UA, "Accept-Language": "en-US,en;q=0.8"})
            with urllib.request.urlopen(req, timeout=timeout) as r:
                return r.read().decode("utf-8", "replace")
        except Exception:
            if i:
                raise
            time.sleep(1.5)


def _norm(s):
    s = unicodedata.normalize("NFKD", str(s or "")).encode("ascii", "ignore").decode().lower()
    s = re.sub(r",\s*(el|la|los|las|the|le|les|il)\s*$", "", s.strip())  # «ORIGEN, EL»
    s = re.sub(r"^(el|la|los|las|the|le|les|il)\s+", "", s)
    return re.sub(r"[^a-z0-9]+", " ", s).strip()


def _txt(s):
    return re.sub(r"\s+", " ", html.unescape(re.sub(r"<[^>]+>", " ", s or ""))).strip()


def _numero(s):
    """«2,143,472.67 €» -> 2143472.67 · «394,866» -> 394866 (la ficha va en inglés)."""
    s = re.sub(r"[^\d.,]", "", s or "")
    if not s:
        return None
    s = s.replace(",", "")
    try:
        v = float(s)
    except ValueError:
        return None
    return int(v) if v.is_integer() else v


def _fecha(s):
    """«9/23/2022» -> «2022-09-23»."""
    m = re.search(r"(\d{1,2})/(\d{1,2})/(\d{4})", s or "")
    return f"{m.group(3)}-{int(m.group(1)):02d}-{int(m.group(2)):02d}" if m else None


# nombre legible: «ATIPICA FILMS, S.L. (01J4335)» -> «Atipica Films»
LEGAL = re.compile(r",?\s*\b(s\.?\s?l\.?\s?u?\.?|s\.?\s?a\.?\s?u?\.?|s\.?\s?c\.?|a\.?\s?i\.?\s?e\.?|s\.?\s?l\.?\s?l\.?|ltd\.?|limited|inc\.?|llc|gmbh|s\.?\s?r\.?\s?l\.?|b\.?\s?v\.?|a/s|aps|ab|sas|sarl)\s*$", re.I)
PEQ = {"de", "del", "la", "las", "los", "el", "y", "e", "of", "the", "and", "en", "a"}


def pais(s):
    """«UK - United Kingdom of Great Britain and Northern Ireland» -> «United Kingdom» · «SPAIN» -> «Spain»."""
    s = re.sub(r"^[A-Za-z]{2,3}\s*-\s*", "", (s or "").strip()).strip()
    s = re.sub(r"(?i)^united kingdom of great britain.*", "United Kingdom", s)
    s = re.sub(r"(?i)^united states of america$", "United States", s)
    return s.title() if s.isupper() or s.islower() else s


AYUDAS = [(r"^Grants?\s*-\s*", ""), (r"Production of Feature Films", "Producción de largometrajes"), (r"Production of Short Films", "Producción de cortometrajes"),
          (r"Distribution", "Distribución"), (r"Development", "Desarrollo"), (r"Amortization|Amortisation", "Amortización"), (r"Screenplays?", "Guion"),
          (r"\bGeneral\b", "general"), (r"\bSelective\b", "selectiva"), (r"\bNew Directors\b", "nuevos realizadores"), (r"\s*-\s*", " · ")]


def ayuda(n):
    """«Grants - Production of Feature Films - General» -> «Producción de largometrajes · general»."""
    for a, b in AYUDAS:
        n = re.sub(a, b, n or "")
    return n.strip(" ·")


def limpio(n):
    n = re.sub(r"\s*\(\w+\)\s*$", "", n or "").strip()
    for _ in range(2):
        n = LEGAL.sub("", n).strip().rstrip(",").strip()
    if n.isupper():
        pal = n.lower().split()
        n = " ".join(p if (i and p in PEQ) else (p.upper() if len(p) <= 3 and p.isalpha() and not any(c in "aeiou" for c in p) else p[:1].upper() + p[1:]) for i, p in enumerate(pal))
    return n


ERRORES = []


def buscar(titulo, anio=None, director=None, original=None):
    """Id del ICAA de la película (o None): por título y, si no, por el original; año ±1 y director."""
    mejor, pmejor = None, 0
    vistos = set()
    for t in [x for x in (titulo, original) if x]:
        if _norm(t) in vistos:
            continue
        vistos.add(_norm(t))
        try:
            L = json.loads(_get(f"{BASE}/Buscador/GetPeliculasPreview?" + urllib.parse.urlencode({"T_general": t})) or "[]")
        except Exception as e:
            ERRORES.append(e)  # para que el panel «Estado de Filora» diga si no respondió en vez de «no la encuentra»
            continue
        for x in L or []:
            if str(x.get("Metraje") or "").lower().startswith("short"):
                continue
            p = 0
            nt = _norm(x.get("Titulo"))
            if nt == _norm(t):
                p += 5
            elif _norm(t) in nt or nt in _norm(t):
                p += 2
            a = x.get("Ano")
            if anio and a:
                d = abs(int(a) - int(anio))
                p += 4 if d == 0 else 3 if d == 1 else -4 if d > 2 else 0
            if director and x.get("Director"):
                ap = _norm(director).split()
                if ap and ap[-1] in _norm(x["Director"]):
                    p += 3
            if p > pmejor:
                mejor, pmejor = x.get("Pelicula"), p
        if pmejor >= 8:
            break
    return mejor if pmejor >= 6 else None


def _campo(h, etiqueta):
    m = re.search(r'<label class="mcu-text-details-text-b">\s*' + re.escape(etiqueta) + r'\s*</label>\s*(?:<h4[^>]*>.*?</h4>\s*)?<label class="custom-simple-label">(.*?)</label>', h, re.S)
    return _txt(m.group(1)) if m else None


def _empresas(trozo):
    """Empresas de un bloque, en orden, con la sección o el país al que pertenecen."""
    out, seccion = [], None
    for m in re.finditer(r'<label[^>]*>(.*?)</label>', trozo, re.S):
        t, despues = _txt(m.group(1)), trozo[m.end(): m.end() + 3000]
        cod = re.search(r"\((\w*J\w+)\)", t)
        if not cod:
            if t and len(t) < 80:
                seccion = t
            continue
        pct = re.search(r"\)\s*(\d+(?:[.,]\d+)?)\s*%", t)
        web = re.search(r'href="([^"]+)"', despues.split("<label", 1)[0])
        n = t[: t.find("(" + cod.group(1))].strip()
        out.append({"n": limpio(n), "oficial": n, "codigo": cod.group(1), "pct": float(pct.group(1).replace(",", ".")) if pct else None,
                    "seccion": seccion, "web": web.group(1) if web else None})
    return out


def detalle(pid):
    h = _get(f"{BASE}/Peliculas/Detalle?" + urllib.parse.urlencode({"Pelicula": pid}))
    if not h or "ICAA File" not in h:
        return None
    titulo = re.search(r'<h2 class="custom-detail-title">(.*?)</h2>', h, re.S)
    out = {
        "id": int(pid),
        "url": f"{BASE}/Peliculas/Detalle?Pelicula={pid}",
        "titulo": limpio(_txt(titulo.group(1))) if titulo else None,
        "original": _campo(h, "Original title:"),
        "anio": _numero(_campo(h, "Year of production:")),
        "estreno": _fecha(_campo(h, "Release date:")),
        "recaudacion": _numero(_campo(h, "Box Office / Gross Spain:")),
        "espectadores": _numero(_campo(h, "Admissions:")),
        "pais": pais(_campo(h, "Country:")),
        "genero": _campo(h, "Genre:"),
    }
    # productoras por país, con su porcentaje
    i, j = h.find("FILM PRODUCTION COMPANIES"), h.find("DISTRIBUTION COMPANIES")
    prod = _empresas(h[i:j]) if i >= 0 and j > i else []
    paises = []
    if i >= 0 and j > i:
        for m in re.finditer(r"<label>\s*([^<(]+?)\s*\((\d+(?:[.,]\d+)?)%\)\s*</label>", h[i:j]):
            paises.append({"p": pais(_txt(m.group(1))), "pct": float(m.group(2).replace(",", "."))})
    for x in prod:
        x["pais"] = pais((x.pop("seccion") or "").split(" (")[0]) or None
    out["productoras"], out["paises"] = prod, paises
    # distribución: en España, ventas internacionales…
    if j >= 0:
        k = min([x for x in (h.find("Festivals and Awards", j), h.find("Other films of the director", j), h.find("<!-- Festivales", j)) if x > 0] or [len(h)])
        dist = _empresas(h[j:k])
        ROL = {"spain distribution": "España", "international distributor (sales)": "Ventas internacionales"}
        for x in dist:
            x["rol"] = ROL.get((x.pop("seccion") or "").lower(), "Distribución")
            x.pop("pct", None)
        vistos = set()
        out["distribuidoras"] = [x for x in dist if not (x["codigo"] + x["rol"] in vistos or vistos.add(x["codigo"] + x["rol"]))]
    else:
        out["distribuidoras"] = []
    # ayudas públicas
    out["ayudas"] = []
    i = h.find("PUBLIC GRANTS")
    if i >= 0:
        tabla = h[i: h.find("</table>", i)]
        for m in re.finditer(r"<tr[^>]*>\s*<td>(.*?)</td>\s*<td>(.*?)</td>", tabla, re.S):
            out["ayudas"].append({"n": ayuda(_txt(m.group(1))), "importe": _numero(m.group(2))})
    # rodaje
    rod = {"inicio": None, "fin": None, "lugares": []}
    for m in re.finditer(r"<tr>\s*<td>([^<]+)</td>\s*<td>(.*?)</td>\s*</tr>", h, re.S):
        k, v = _txt(m.group(1)).lower(), _txt(m.group(2))
        if "start" in k or "star-up" in k:
            rod["inicio"] = _fecha(v)
        elif "ending shooting" in k:
            rod["fin"] = _fecha(v)
        elif k == "locations":
            dm = re.search(r"\(Days:\s*(\d+)\)", v)
            partes = [x.strip() for x in re.sub(r"\s*\(Days:.*", "", v).split(" - ") if x.strip() and x.strip().lower() not in ("spain", "españa")]
            partes = [x for i, x in enumerate(partes) if not i or x.lower() != partes[i - 1].lower()]  # «Barcelona - Barcelona - Cárcel modelo»
            rod["lugares"].append({"l": " · ".join(partes), "dias": int(dm.group(1)) if dm else None})
    out["rodaje"] = rod if rod["inicio"] or rod["lugares"] else None
    return out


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


def pelicula(titulo=None, anio=None, director=None, original=None, pid=None):
    """Ficha del ICAA de una película, buscada por título/año/director (o su id). {} si no está."""
    clave = "v2|" + (f"id:{pid}" if pid else f"{_norm(titulo)}|{_norm(original)}|{anio or ''}")
    with _cerrojo:
        hit = _cache().get(clave)
    if hit and time.time() - hit["t"] < (30 if hit["d"] else 7) * 86400:
        return hit["d"]
    try:
        pid = pid or buscar(titulo, anio, director, original)
        d = detalle(pid) if pid else {}
    except Exception:
        return hit["d"] if hit else {}  # sin conexión: lo último que se supo
    with _cerrojo:
        _cache()[clave] = {"t": time.time(), "d": d or {}}
        _guardar()
    return d or {}


if __name__ == "__main__":
    for s in (sys.stdout,):
        try:
            s.reconfigure(encoding="utf-8")
        except Exception:
            pass
    a = sys.argv[1:]
    print(json.dumps(pelicula(a[0], a[1] if len(a) > 1 else None, a[2] if len(a) > 2 else None), ensure_ascii=False, indent=1))
