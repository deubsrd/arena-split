#!/usr/bin/env python3
"""Vazamento de memória de vídeo: troca de mapa (volta pelos 7, N vezes) e de nível (baixo->medio->alto->ultra, N vezes).
uso: vazamento.py PORTA [--nivel alto] [--voltas 5] [--saida arq.json]     Falha se geometrias/texturas crescem a cada volta depois da 2ª."""
import argparse, json, sys
from playwright.sync_api import sync_playwright
from comum import *
MEM = "()=>{const i=__AS.renderer.info; return [i.memory.geometries,i.memory.textures,i.programs.length]}"
def cresce(L, k): v = [x[k] for x in L[1:]]; return len(v) > 2 and all(b > a for a, b in zip(v, v[1:]))
if __name__ == '__main__':
    ap = argparse.ArgumentParser(); ap.add_argument('porta'); ap.add_argument('--nivel', default='alto'); ap.add_argument('--voltas', type=int, default=5); ap.add_argument('--saida'); a = ap.parse_args(); travar(); er = []
    with sync_playwright() as p:
        b = p.chromium.launch(executable_path=CHROME, args=ARGS); ctx = contexto(b, a.nivel, True, (320, 180)); pg = pagina(ctx, er)
        pg.goto(f'http://localhost:{a.porta}/icon-192.png'); ajustes(pg, 'campo', a.nivel); pg.goto(f'http://localhost:{a.porta}/online.html'); pg.wait_for_function('window.__AS&&__AS.frames>1', timeout=90000); modelos_prontos(pg)
        L, N, D = [], [], {}; ant = pg.evaluate(MEM)
        for v in range(a.voltas):
            for m in MAPAS: pg.evaluate('m=>__AS.loadMap(m)', m); quadros(pg, 2); x = pg.evaluate("()=>__Q('(()=>{const s=new Set();MAPG.traverse(o=>{(Array.isArray(o.material)?o.material:[o.material]).forEach(m=>{if(m&&m.map)s.add(m.map.uuid)})});return [__AS.renderer.info.memory.textures,s.size]})()')"); D.setdefault(m, []).append(x)
            L.append(pg.evaluate(MEM)); print('mapas, volta', v + 1, '[geometrias, texturas, programas]', L[-1], flush=True)
        for v in range(a.voltas):
            for q in NIVEIS: Q(pg, f"gfxPick='{q}';applyGfx(true)"); quadros(pg, 2)
            N.append(pg.evaluate(MEM)); print('níveis, volta', v + 1, N[-1], flush=True)
        b.close()
    print('texturas na placa depois de cada mapa, por volta:', {m: [y[0] for y in x] for m, x in D.items()})
    F = [f'{n}: {t} crescem a cada volta {[x[k] for x in l]}' for n, l in (('mapas', L), ('níveis', N)) for k, t in ((0, 'geometrias'), (1, 'texturas'), (2, 'programas')) if cresce(l, k)]
    if a.saida: json.dump(dict(mapas=L, niveis=N, falhas=F, erros=sorted(set(er))), open(a.saida, 'w'), indent=1, ensure_ascii=False)
    print('PASSOU' if not F else 'FALHOU', *F, *[f'\nERRO {e}' for e in sorted(set(er))[:6]]); sys.exit(1 if F else 0)
