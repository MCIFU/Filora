"""Prestigio de directores y guionistas a partir de la historia de premios (data/premios, sin las series de los Emmy).

Escribe app/data/directores.json: {nombre normalizado: [premios ganados, nominaciones]} solo con categorías de
dirección, guion y los grandes premios de festival a personas. La web lo usa en la afinidad: una película nueva de
alguien con premios te puede interesar aunque no hayas visto nada suyo.
    python tools/directores.py
"""
import glob
import json
import re
import unicodedata
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SALIDA = ROOT / "app" / "data" / "directores.json"
CATEG = re.compile(r"direc|guion|guión|jurado|palma|le[oó]n|oso", re.I)


def norm(s):
    return re.sub(r"\s+", " ", re.sub(r"[^a-z0-9 ]", " ", unicodedata.normalize("NFKD", s.lower()).encode("ascii", "ignore").decode())).strip()


def main():
    R = {}
    for f in sorted(glob.glob(str(ROOT / "data" / "premios" / "*.json"))):
        if Path(f).stem == "emmy":
            continue
        d = json.loads(Path(f).read_text(encoding="utf-8"))
        cats = {c["id"]: c for c in d["categorias"]}
        for ed in d["ediciones"].values():
            for cid, lista in ed.items():
                c = cats.get(cid)
                if not c or not c.get("persona") or not CATEG.search(c["n"]):
                    continue
                for x in lista:
                    r = R.setdefault(norm(x["n"]), [0, 0])
                    r[0 if x.get("g") else 1] += 1
    SALIDA.parent.mkdir(parents=True, exist_ok=True)
    SALIDA.write_text(json.dumps(dict(sorted(R.items())), ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    print(f"{len(R)} personas con premios o nominaciones → {SALIDA.relative_to(ROOT)}")


if __name__ == "__main__":
    main()
