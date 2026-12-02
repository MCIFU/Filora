"""Premios y candidaturas de cada persona, sacados de la historia de premios de Filora (data/premios).

Wikidata tiene los premios de cada persona incompletos y a veces repetidos (la candidatura de diciembre
y el premio de enero como dos cosas). Las tablas de data/premios (Wikidata + Wikipedia, año a año) son
más fiables: la página de cada persona (app/persona.js) las usa para los 9 grandes certámenes.

Escribe app/data/ppersonas/NN.json (NN = dos últimas cifras del Q de la persona):
  {"Q3772": [[premio, categoría Q, año, ganado 0/1, película, película Q], ...], ...}
y app/data/ppersonas/categorias.json: {categoría Q: [premio, nombre]} de las categorías que premian a personas.
    python tools/premios_personas.py
"""
import glob
import json
import re
from collections import defaultdict
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SALIDA = ROOT / "app" / "data" / "ppersonas"
# mismo criterio que app/premios.js limpiarPremio: categorías de películas aunque Wikidata diga otra cosa
DE_PELI = re.compile(r"pel[ií]cula|palma|film|documental|programa|serie|cortometraje|largometraje|corto\b|animaci", re.I)
DE_PERSONA = re.compile(r"actor|actriz|direc|interpret|guion|gui[oó]n|m[uú]sica|fotograf|montaje|canci", re.I)
TITULO = re.compile(r"\s*\((?:película|film|serie)[^)]*\)$", re.I)


def main():
    idx, cats = defaultdict(list), {}
    for f in sorted(glob.glob(str(ROOT / "data" / "premios" / "*.json"))):
        premio = Path(f).stem
        d = json.loads(Path(f).read_text(encoding="utf-8"))
        persona = {c["id"]: bool(c.get("persona")) and not (DE_PELI.search(c["n"]) and not DE_PERSONA.search(c["n"])) for c in d["categorias"]}
        nombres = {c["id"]: c["n"] for c in d["categorias"]}
        cats.update({k: [premio, nombres[k]] for k, v in persona.items() if v})
        for anio, ed in d["ediciones"].items():
            for cid, lista in ed.items():
                if not persona.get(cid):
                    continue
                visto = set()
                for e in lista:
                    if not (e.get("h") and e.get("q")):
                        continue
                    o = e.get("o") or {}
                    k = (e["q"], o.get("q") or o.get("t"))
                    if k in visto:  # la misma persona dos veces en una categoría y año (por la misma película)
                        continue
                    visto.add(k)
                    idx[e["q"]].append([premio, cid, int(anio), 1 if e.get("g") else 0, TITULO.sub("", o.get("t") or ""), o.get("q") or ""])
    SALIDA.mkdir(parents=True, exist_ok=True)
    trozos = defaultdict(dict)
    for q, L in idx.items():
        trozos[q[1:][-2:].rjust(2, "0")][q] = sorted(L, key=lambda x: (-x[2], x[0], -x[3]))
    for n in range(100):
        k = f"{n:02d}"
        (SALIDA / f"{k}.json").write_text(json.dumps(trozos.get(k, {}), ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    (SALIDA / "categorias.json").write_text(json.dumps(cats, separators=(",", ":")), encoding="utf-8")
    print(f"{len(idx)} personas, {sum(len(v) for v in idx.values())} premios y candidaturas → {SALIDA.relative_to(ROOT)}")


if __name__ == "__main__":
    main()
