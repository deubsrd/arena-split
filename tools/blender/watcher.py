# Arena Split - executor de scripts: roda qualquer .py colocado em scripts/queue
import bpy, os, traceback, time, io, contextlib
BASE = r"C:\Users\kamil\Documents\ArenaSplit-Personagens\scripts"
Q = os.path.join(BASE, "queue"); D = os.path.join(BASE, "done"); LOG = os.path.join(BASE, "log.txt")
def _tick():
    try:
        for f in sorted(os.listdir(Q)):
            if not f.endswith(".py"): continue
            p = os.path.join(Q, f)
            src = open(p, encoding="utf-8").read()
            os.replace(p, os.path.join(D, f))
            buf = io.StringIO()
            try:
                with contextlib.redirect_stdout(buf):
                    exec(compile(src, f, "exec"), {"__name__": "__main__", "bpy": bpy})
                st = "OK"
            except Exception:
                st = "ERRO\n" + traceback.format_exc()
            with open(LOG, "a", encoding="utf-8") as L:
                L.write(f"=== {time.strftime('%H:%M:%S')} {f}: {st}\n{buf.getvalue()}\n")
    except Exception:
        with open(LOG, "a", encoding="utf-8") as L: L.write(traceback.format_exc())
    return 1.0
if not bpy.app.timers.is_registered(_tick):
    bpy.app.timers.register(_tick, persistent=True)
print("watcher ativo")
