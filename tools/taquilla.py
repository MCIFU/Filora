"""Taquilla y presupuesto desde Box Office Mojo (por el id de IMDb de cada película).

    python tools/taquilla.py [ruta_db]        solo las que aún no se han consultado
    python tools/taquilla.py [ruta_db] --todo  vuelve a consultar todas (cifras actualizadas)

Guarda en cada película: taquilla.apertura, domestica, internacional, mundial,
presupuesto, taquilla.paises ({país: total}) y taquilla.fuente = "boxofficemojo" con la fecha de consulta.
"""
import html
import json
import re
import sys
import time
import urllib.error
import urllib.request
from datetime import date, datetime, timezone
from pathlib import Path

UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140 Safari/537.36"


def _num(s):
    return int(re.sub(r"[^\d]", "", s)) if s else None


def paises_de(h):
    """Tabla de países de la página de la película: [{p, region, total, puesto}] de más a menos.
    Formato nuevo (dic-2026): una tabla «Area | Region | # Releases | Lifetime Gross | % | All-Time Rank»;
    antiguo: una tabla por región «<Región> | # Releases | Lifetime Gross | Rank»."""
    paises = []
    for tabla in re.findall(r"<table[^>]*>(.*?)</table>", h, re.S):
        filas = re.findall(r"<tr[^>]*>(.*?)</tr>", tabla, re.S)
        cab = _celdas(filas[0]) if filas else []
        if len(cab) >= 4 and cab[1:4] == ["# Releases", "Lifetime Gross", "Rank"]:
            for f in filas[1:]:
                c = _celdas(f)
                if len(c) >= 4 and "$" in c[2]:
                    paises.append({"p": c[0], "region": cab[0], "total": _num(c[2]), "puesto": _num(c[3])})
        elif cab[:1] == ["Area"] and "Lifetime Gross" in cab:
            iG = cab.index("Lifetime Gross")
            iR = cab.index("Region") if "Region" in cab else None
            iP = next((i for i, x in enumerate(cab) if x.startswith("All-Time Rank") or x == "Rank"), None)
            for f in filas[1:]:
                c = _celdas(f)
                if len(c) > iG and "$" in c[iG]:
                    reg = c[iR].split(" ")[0] if iR is not None and len(c) > iR else ""
                    paises.append({"p": c[0], "region": reg, "total": _num(c[iG]), "puesto": _num(c[iP]) if iP is not None and len(c) > iP else None})
    return sorted(paises, key=lambda x: -(x["total"] or 0))


def _cifras(t):
    """Cifras de la página de la película, en el formato nuevo (dic-2026) o el antiguo."""
    g = lambda *rxs: next((m[1] for rx in rxs for m in [re.search(rx, t)] if m), None)
    pc = r"(?:\( ?[\d.<–-]+% ?\) )?"
    return {
        "domestica": _num(g(r"All Releases Domestic " + pc + r"(\$[\d,]+)", r"Worldwide \(all releases\) \$[\d,]+ Domestic " + pc + r"(\$[\d,]+)")),
        "internacional": _num(g(r"International " + pc + r"(\$[\d,]+)")),
        "mundial": _num(g(r"Worldwide \(all releases\) (\$[\d,]+)", r"Worldwide (\$[\d,]+)")),
        "apertura": _num(g(r"Domestic Opening (\$[\d,]+)")),
        "presupuesto": _num(g(r"Budget:? (\$[\d,]+)")),
    }


def _grupo_original(h):
    """Enlace al grupo «Original Release» (el primero de la tabla de lanzamientos)."""
    for tabla in re.findall(r"<table[^>]*>(.*?)</table>", h, re.S):
        filas = re.findall(r"<tr[^>]*>(.*?)</tr>", tabla, re.S)
        if filas and _celdas(filas[0])[:2] == ["Release Group", "Rollout"]:
            for f in filas[1:]:
                m = re.search(r'href="(/releasegroup/gr\d+/)', f)
                if m and _celdas(f)[:1] == ["Original Release"]:
                    return m[1]
    return None


def _apertura_grupo(hg):
    """Apertura en EE. UU. desde la página del estreno original: «Opening Weekend (domestic) $X»."""
    m = re.search(r"Opening Weekend \(domestic\) (\$[\d,]+)", _texto(hg))
    return _num(m[1]) if m else None


def consultar(imdb_id):
    """Devuelve {apertura, domestica, internacional, mundial, presupuesto, paises} o None si no hay ficha.
    paises = {nombre en inglés de Box Office Mojo: total en dólares} (sin «Domestic», que ya es domestica)."""
    req = urllib.request.Request(f"https://www.boxofficemojo.com/title/{imdb_id}/", headers={"User-Agent": UA, "Accept-Language": "en-US"})
    try:
        with urllib.request.urlopen(req, timeout=30) as r:
            h = r.read().decode("utf-8", errors="replace")
    except urllib.error.HTTPError as e:
        if e.code == 404:
            return None
        raise
    out = _cifras(_texto(h))
    if out["apertura"] is None and any(out.values()):  # la página nueva ya no la trae: está en el estreno original
        gr = _grupo_original(h)
        if gr:
            try:
                out["apertura"] = _apertura_grupo(_bajar(gr))
            except Exception:
                pass
    if not any(out.values()):
        return None
    out["paises"] = {x["p"]: x["total"] for x in paises_de(h) if x["total"] and x["p"] != "Domestic"}
    return out


def aplicar(p, datos):
    t = p.setdefault("taquilla", {}) or {}
    p["taquilla"] = t
    if datos:
        for k in ("apertura", "domestica", "internacional", "mundial"):
            if datos.get(k):
                t[k] = datos[k]
        if datos.get("presupuesto"):
            p["presupuesto"] = datos["presupuesto"]
    t["paises"] = (datos or {}).get("paises") or t.get("paises") or {}  # siempre, para no volver a pedirla solo por esto
    t["fuente"] = "boxofficemojo"
    t["consultado"] = date.today().isoformat()


def main():
    for s in (sys.stdout, sys.stderr):
        try:
            s.reconfigure(encoding="utf-8", errors="replace")
        except Exception:
            pass
    args = [a for a in sys.argv[1:] if not a.startswith("--")]
    ruta = Path(args[0]) if args else Path(__file__).resolve().parent.parent / "data" / "local" / "db.json"
    todo = "--todo" in sys.argv
    db = json.loads(ruta.read_text(encoding="utf-8"))
    pend = [p for p in db["peliculas"] if (p.get("ids") or {}).get("imdb") and (todo or (p.get("taquilla") or {}).get("fuente") != "boxofficemojo")]
    print(f"Películas a consultar en Box Office Mojo: {len(pend)}")
    ok = 0
    for n, p in enumerate(pend, 1):
        try:
            d = consultar(p["ids"]["imdb"])
        except urllib.error.HTTPError as e:
            print(f"  Box Office Mojo responde {e.code}: paro aquí y se puede reanudar más tarde")
            break
        except Exception as e:
            print(f"  ✗ {p['titulo']}: {e}")
            time.sleep(3)
            continue
        aplicar(p, d)
        p["mod"] = datetime.now(timezone.utc).replace(tzinfo=None).isoformat(timespec="seconds")
        ok += bool(d)
        if n % 25 == 0:
            print(f"  [{n}/{len(pend)}] con datos: {ok}")
            db["actualizado"] = datetime.now(timezone.utc).replace(tzinfo=None).isoformat(timespec="seconds")
            ruta.write_text(json.dumps(db, ensure_ascii=False, indent=1), encoding="utf-8")
        time.sleep(1.1)
    db["actualizado"] = datetime.now(timezone.utc).replace(tzinfo=None).isoformat(timespec="seconds")
    ruta.write_text(json.dumps(db, ensure_ascii=False, indent=1), encoding="utf-8")
    print(f"Hecho: {ok} películas con taquilla de Box Office Mojo")


# ---------------------------------------------------------------- detalle (pestaña «Taquilla» de la página de la película)
# Tres páginas de Box Office Mojo: la de la película (resumen, distribuidora, lanzamientos y países), la del estreno
# original (cada mercado con su fecha, apertura y total) y la de sus fines de semana en EE. UU.
MESES = {m: i for i, m in enumerate(["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"], 1)}


def _bajar(ruta):
    req = urllib.request.Request("https://www.boxofficemojo.com" + ruta, headers={"User-Agent": UA, "Accept-Language": "en-US"})
    with urllib.request.urlopen(req, timeout=30) as r:
        return r.read().decode("utf-8", errors="replace")


def _texto(h):
    return re.sub(r"\s+", " ", html.unescape(re.sub(r"<[^>]+>", " ", h))).strip()


def _celdas(fila):
    return [_texto(c) for c in re.findall(r"<t[dh][^>]*>(.*?)</t[dh]>", fila, re.S)]


def _fecha(txt):
    """«Fri Jul 16, 2010» → 2010-07-16"""
    m = re.search(r"([A-Z][a-z]{2}) (\d{1,2}), (\d{4})", txt or "")
    return f"{m[3]}-{MESES.get(m[1], 1):02d}-{int(m[2]):02d}" if m else None


def detalle(imdb_id):
    if not re.fullmatch(r"tt\d+", str(imdb_id or "")):
        return {}
    try:
        h = _bajar(f"/title/{imdb_id}/")
    except urllib.error.HTTPError as e:
        if e.code == 404:
            return {}
        raise
    t = _texto(h)
    g = lambda *rxs: next((m[1] for rx in rxs for m in [re.search(rx, t)] if m), None)
    out = _cifras(t)
    out.update({
        "distribuidora": g(r"Domestic Distributor:? (.+?) See (?:full company|more on IMDbPro)"),
        "mpa": g(r"MPAA? ([A-Z0-9-]+) ", r"\(\d{4}\) (G|PG|PG-13|R|NC-17|NR) \d+ hr"),
        "primerEstreno": _fecha(g(r"Earliest Release Date (?:\([^)]*\) )?(\w{3} \w{3} \d{1,2}, \d{4})")),
    })
    # lanzamientos (estreno original y reestrenos) y países con lo que recaudó en total
    lanz, grupo = [], None
    for tabla in re.findall(r"<table[^>]*>(.*?)</table>", h, re.S):
        filas = re.findall(r"<tr[^>]*>(.*?)</tr>", tabla, re.S)
        cab = _celdas(filas[0]) if filas else []
        if cab[:2] == ["Release Group", "Rollout"]:
            for f in filas[1:]:
                c = _celdas(f)
                if len(c) >= 6:
                    lanz.append({"n": c[0], "fechas": c[1], "areas": c[2], "dom": _num(c[3]) if "$" in c[3] else None, "int": _num(c[4]) if "$" in c[4] else None, "total": _num(c[5]) if "$" in c[5] else None})
                    m = re.search(r'href="(/releasegroup/gr\d+/)', f)
                    if m and c[0] == "Original Release" and not grupo:  # el primero (puede haber varios)
                        grupo = m[1]
    out["lanzamientos"] = lanz
    out["paises"] = paises_de(h)
    # estreno original: cada mercado con su fecha, apertura y total; y la ficha del estreno en EE. UU.
    rl = None
    if grupo:
        try:
            hg = _bajar(grupo)
            mercados = []
            if not out.get("apertura"):
                out["apertura"] = _apertura_grupo(hg)
            # columnas: antiguo «Area | Release Date | Opening | Gross»; nuevo (dic-2026) «Area | Region | Release Date | Opening Weekend | Gross | %»
            col = {"fecha": 1, "ap": 2, "tot": 3}
            for f in re.findall(r"<tr[^>]*>(.*?)</tr>", hg, re.S):
                c = _celdas(f)
                if c[:1] == ["Area"]:
                    i = lambda *n: next((k for k, x in enumerate(c) if x in n), None)
                    col = {"fecha": i("Release Date"), "ap": i("Opening", "Opening Weekend"), "tot": i("Gross")}
                    continue
                if None in col.values() or len(c) <= max(col.values()) or not _fecha(c[col["fecha"]]):
                    continue
                ap, tot = c[col["ap"]], c[col["tot"]]
                mercados.append({"p": c[0], "fecha": _fecha(c[col["fecha"]]), "apertura": _num(ap) if "$" in ap else None, "total": _num(tot) if "$" in tot else None})
                m = re.search(r'href="(/release/rl\d+/)', f)
                if c[0] == "Domestic" and m:
                    rl = m[1]
            out["mercados"] = mercados
        except Exception:
            pass
    if rl:
        try:
            hr = _texto(_bajar(rl))
            out["cinesMax"] = _num((re.search(r"Widest [Rr]elease:? ([\d,]+) theaters", hr) or [None, None])[1])
            fechas = re.search(r"Release Date (\w{3} \w{3} \d{1,2}, \d{4})(?: - (\w{3} \w{3} \d{1,2}, \d{4}))?", hr)
            if fechas:
                out["enCartel"] = [_fecha(fechas[1]), _fecha(fechas[2]) if fechas[2] else None]
            hw = _bajar(rl + "weekend/")
            sem = []
            for f in re.findall(r"<tr[^>]*>(.*?)</tr>", hw, re.S):
                c = _celdas(f)
                if len(c) >= 9 and "$" in c[2]:
                    sem.append({"f": c[0], "puesto": _num(c[1]), "bruto": _num(c[2]), "cambio": c[3] if c[3] not in ("-", "") else None, "cines": _num(c[4]), "media": _num(c[6]), "acum": _num(c[7]), "n": _num(c[8])})
            out["semanas"] = sem[:40]
        except Exception:
            pass
    return {k: v for k, v in out.items() if v not in (None, [], "")}


if __name__ == "__main__":
    main()
