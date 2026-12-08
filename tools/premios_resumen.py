"""Resumen ligero de los 9 premios con historia (data/premios/extra/resumen.json (subcarpeta: los demás scripts leen data/premios/*.json)) para las portadas de Premios.

Por premio: nombre, años, nº de ediciones, categorías y candidaturas, la categoría principal
(mejor película, Palma de Oro, mejor serie dramática…) con su ganadora de cada año, y la
persona y la película con más premios (sin categorías técnicas ni honoríficas).
Se rehace después de tools/premios.py (workflow premios.yml). Uso: python tools/premios_resumen.py
"""
import json
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DIR = ROOT / "data" / "premios"
ORDEN = ["oscar", "globo", "emmy", "bafta", "cannes", "cesar", "europeo", "feroz", "goya"]
PRINCIPAL = re.compile(r"^(mejor pel[ií]cula|palma de oro|mejor serie (dram[aá]tica|de drama)|mejor programa de drama|mejor (pel[ií]cula|largometraje)( de ficci[oó]n| narrativa| extranjera)?|best (film|picture|motion picture|feature))$")
NO_RECORD = re.compile(r"cient[ií]fic|t[eé]cnic|honor|gordon|bonner|juvenil|thalberg|humanitar|scientific|technical|honorary|premio especial|special award|trayectoria|lifetime|career|m[eé]rito|merit|hersholt|memorial", re.I)
TITULO = re.compile(r"\s*\((?:película|film|serie)[^)]*\)$", re.I)


def corto(n):
    c = re.sub(r"^.*?\b(?:a la|al|a los|a las|a)\s+(?=mejor|mejores)", "", n, flags=re.I)
    return c[:1].upper() + c[1:]


PRIORIDAD = [re.compile(r"^mejor pel[ií]cula( dram[aá]tica)?$"), re.compile(r"^palma de oro$"), re.compile(r"^mejor serie dram[aá]tica$"), PRINCIPAL]


def principal(cats):
    for rx in PRIORIDAD:
        for c in cats:
            if rx.match(corto(c["n"]).lower()):
                return c
    return max(cats, key=lambda c: c.get("total", 0))


def resumir(pid):
    D = json.loads((DIR / f"{pid}.json").read_text(encoding="utf-8"))
    cats = D.get("categorias") or []
    if not cats:
        return None
    P = principal(cats)
    nombres = {c["id"]: c["n"] for c in cats}
    anios = sorted(int(a) for a in D["ediciones"])
    w, cand = [], 0
    personas, pelis = {}, {}
    for a in anios:
        ed = D["ediciones"][str(a)]
        for cid, L in ed.items():
            cand += len(L)
            if NO_RECORD.search(nombres.get(cid, "")):
                continue
            for e in L:
                if e.get("h"):
                    o = personas.setdefault(e["q"], {"n": e["n"], "q": e["q"], "i": e.get("i"), "f": e.get("f"), "g": 0, "c": 0})
                    o["c"] += 1
                    o["g"] += 1 if e.get("g") else 0
                f = e.get("o") if e.get("h") else e
                if f and f.get("q") and e.get("g") and (str(f.get("i") or "").startswith("tt") or f.get("p")) and not re.search(r"not awarded|desierto|no se entreg", f.get("t") or f.get("n") or "", re.I):
                    k = (f["q"], a)
                    x = pelis.setdefault(f["q"], {"t": TITULO.sub("", f.get("t") or f.get("n") or ""), "q": f["q"], "i": f.get("i"), "p": f.get("p"), "a": a, "g": set()})
                    x["g"].add((a, cid))
        g = [e for e in ed.get(P["id"], []) if e.get("g")]
        if g:
            e = g[0]
            f = (e.get("o") or {}) if e.get("h") else e
            t = TITULO.sub("", f.get("t") or f.get("n") or e.get("n") or "")
            if t and not re.fullmatch(r"Q\d+", t):
                w.append([a, t, f.get("i") or "", f.get("p") or "", f.get("q") or ""])
    top_p = max(personas.values(), key=lambda x: (x["g"], x["c"]), default=None)
    top_f = max(pelis.values(), key=lambda x: len(x["g"]), default=None)
    if top_f:
        top_f = {**top_f, "g": len(top_f["g"])}
    return {
        "id": pid, "nombre": D.get("nombre"), "desde": w[0][0] if w else anios[0], "hasta": w[-1][0] if w else anios[-1], "ed": len(anios),
        "cats": len(cats), "cand": cand, "principal": corto(P["n"]), "persona": bool(P.get("persona")),
        "w": w, "topPersona": top_p, "topPeli": top_f,
    }


def main():
    out = [r for r in (resumir(p) for p in ORDEN if (DIR / f"{p}.json").exists()) if r]
    (DIR / "extra").mkdir(exist_ok=True)
    (DIR / "extra" / "resumen.json").write_text(json.dumps({"premios": out}, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    print(f"resumen.json: {len(out)} premios, {sum(len(r['w']) for r in out)} ganadoras")


if __name__ == "__main__":
    main()
