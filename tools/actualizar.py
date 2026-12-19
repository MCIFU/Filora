"""Actualización de Filora sin ventanas.

Windows la lanza cada día con pythonw.exe (no abre ninguna ventana de comandos) desde la tarea
«Filora\\Actualizar», que crea la propia app la primera vez que arranca (o: python tools/actualizar.py programar).

    pythonw tools/actualizar.py [auto|diaria|semanal|mensual|programar]

auto (lo normal) decide qué toca: la grande si hace 30 días de la última, la semanal si hace 7 y si no la
diaria. Primero trae lo nuevo de GitHub (código y cartelera). Si Filora está abierta, se la encarga a ella
(para no escribir la colección a la vez); si no, la hace aquí mismo. Lo que pasa queda en
data/local/actualizar.log.
"""
import json
import os
import subprocess
import sys
import urllib.request
from datetime import datetime
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "tools"))
sys.path.insert(0, str(ROOT))
from rutas import CFG_PATH  # noqa: E402

SIN_VENTANA = 0x08000000 if os.name == "nt" else 0  # CREATE_NO_WINDOW
LOG = CFG_PATH.parent / "actualizar.log"
TAREA = "Actualizar"
CARPETA = "\\Filora\\"
HORA = "15:13"


def log(*a):
    try:
        LOG.parent.mkdir(parents=True, exist_ok=True)
        viejo = LOG.read_text(encoding="utf-8").splitlines()[-400:] if LOG.exists() else []
        LOG.write_text("\n".join(viejo + [f"{datetime.now():%Y-%m-%d %H:%M} " + " ".join(str(x) for x in a)]) + "\n", encoding="utf-8")
    except Exception:
        pass


def git_pull():
    if not (ROOT / ".git").exists():
        return
    try:
        # la cartelera de GitHub manda sobre la descargada en el PC (como Iniciar.bat)
        subprocess.run(["git", "checkout", "--", "data/cartelera.json", "data/estrenos.json", "data/fa_cache.json"], cwd=ROOT,
                       capture_output=True, timeout=60, creationflags=SIN_VENTANA)
        r = subprocess.run(["git", "pull", "--ff-only", "-q", "origin", "main"], cwd=ROOT, capture_output=True, text=True, timeout=180, creationflags=SIN_VENTANA)
        log("GitHub:", "al día" if r.returncode == 0 else (r.stderr or r.stdout).strip()[:200])
    except Exception as e:
        log("GitHub: no se pudo actualizar", e)


def pedir_a_la_app(nivel):
    """Si Filora está abierta, la actualización la hace ella. Devuelve True si la ha aceptado."""
    puerto = (json.loads(CFG_PATH.read_text(encoding="utf-8")) if CFG_PATH.exists() else {}).get("puerto") or os.environ.get("PORT") or 8765
    try:
        req = urllib.request.Request(f"http://127.0.0.1:{puerto}/api/actualizar", data=json.dumps({"nivel": nivel}).encode(),
                                     headers={"Content-Type": "application/json"}, method="POST")
        with urllib.request.urlopen(req, timeout=5) as r:
            d = json.loads(r.read().decode("utf-8"))
        log("Filora está abierta: la actualización", d.get("nivel") or d.get("ya"), "la hace ella")
        return True
    except Exception:
        return False


def existe_tarea():
    """True/False si se puede saber; None si no se puede preguntar (no es Windows o schtasks falla raro)."""
    if os.name != "nt":
        return None
    try:
        r = subprocess.run(["schtasks", "/query", "/tn", CARPETA + TAREA], capture_output=True, text=True, timeout=20, creationflags=SIN_VENTANA)
        return r.returncode == 0
    except Exception:
        return None


def programar():
    """Crea la tarea de Windows (cada día a las 15:13 y, si el PC estaba apagado, en cuanto se encienda)."""
    if os.name != "nt":
        return False, "solo en Windows"
    exe = Path(sys.executable)
    pyw = exe.with_name("pythonw.exe")
    if not pyw.exists():
        return False, "no encuentro pythonw.exe junto a " + str(exe)
    script = str(ROOT / "tools" / "actualizar.py")
    q = lambda s: "'" + str(s).replace("'", "''") + "'"
    ps = (
        f"$a = New-ScheduledTaskAction -Execute {q(pyw)} -Argument {q(chr(34) + script + chr(34) + ' auto')} -WorkingDirectory {q(ROOT)};"
        f"$t = New-ScheduledTaskTrigger -Daily -At {q(HORA)};"
        "$s = New-ScheduledTaskSettingsSet -StartWhenAvailable -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries "
        "-ExecutionTimeLimit (New-TimeSpan -Hours 4) -MultipleInstances IgnoreNew;"
        f"Register-ScheduledTask -TaskName {q(TAREA)} -TaskPath {q(CARPETA)} -Action $a -Trigger $t -Settings $s "
        "-Description 'Filora: pone al dia notas, taquilla, plataformas y datos de tus peliculas (sin ventanas).' -Force | Out-Null"
    )
    r = subprocess.run(["powershell", "-NoProfile", "-NonInteractive", "-ExecutionPolicy", "Bypass", "-WindowStyle", "Hidden", "-Command", ps],
                       capture_output=True, text=True, timeout=60, creationflags=SIN_VENTANA)
    ok = r.returncode == 0
    log("Tarea de Windows:", "programada cada día a las " + HORA if ok else (r.stderr or r.stdout).strip()[:300])
    return ok, (r.stderr or r.stdout).strip()[:300]


def main():
    arg = (sys.argv[1] if len(sys.argv) > 1 else "auto").lower()
    if sys.stdout is None or sys.stderr is None:  # pythonw: sin consola, todo al registro
        f = open(LOG.with_suffix(".salida.txt"), "a", encoding="utf-8")
        sys.stdout = sys.stderr = f
    if arg == "programar":
        print(programar())
        return
    git_pull()
    if pedir_a_la_app(arg):
        return
    import server  # noqa: E402  (con el código recién traído de GitHub)
    server.asegurar_db()
    inicio = datetime.now()
    hecho = server.actualizar(arg)
    log(f"Actualización {hecho or 'ya en marcha'} hecha en {int((datetime.now() - inicio).total_seconds() // 60)} min")


if __name__ == "__main__":
    try:
        main()
    except Exception as e:
        log("Error:", repr(e))
