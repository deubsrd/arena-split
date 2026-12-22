#!/usr/bin/env python3
"""Impressão digital da colisão (OBS, RAMPS, LADDERS, SPAWNS, COOP_SPAWN) por mapa.
uso: impressao.py PORTA [--saida arq.json] [--comparar base_colisao.json] [--mapas a,b]
Faz dois carregamentos sem semente (sorteio livre) e só vale se os dois derem o mesmo resultado. Sai com código 1 se diferir."""
import argparse, hashlib, json, sys
from playwright.sync_api import sync_playwright
from comum import *
JS = """(()=>{ const r=v=>typeof v==='number'?+v.toFixed(4):v, W=new Set((typeof WALLS!=='undefined'?WALLS:[]).map(w=>w.o));
 const O=o=>['x0','x1','z0','z1','b','t','snd','see','soft'].map(k=>o[k]===undefined?null:r(o[k])).concat(o.off?'off':null);
 const G=(a,ks)=>a.map(o=>ks.map(k=>o[k]===undefined?null:r(o[k])));
 return { OBS:OBS.filter(o=>!W.has(o)).map(O), RAMPS:G(RAMPS,['x0','x1','z0','z1','axis','h0','h1']), LADDERS:G(LADDERS,['x0','x1','z0','z1','top','y0']), SPAWNS:SPAWNS.map(s=>Array.from(s,r)), COOP_SPAWN:COOP_SPAWN.map(s=>Array.from(s,r)) }; })()"""
CH = ['OBS', 'RAMPS', 'LADDERS', 'SPAWNS', 'COOP_SPAWN']
h = lambda x: hashlib.sha256(json.dumps(x, separators=(',', ':')).encode()).hexdigest()[:16]

def colher(b, porta, mapas):
    er = []; ctx = contexto(b, 'baixo', False, (320, 180)); pg = pagina(ctx, er); out = {}
    pg.goto(f'http://localhost:{porta}/icon-192.png'); ajustes(pg, mapas[0], 'baixo')
    pg.goto(f'http://localhost:{porta}/online.html'); pg.wait_for_function('window.__AS&&__AS.frames>1', timeout=90000); modelos_prontos(pg); pg.wait_for_timeout(1500)
    for m in mapas: pg.evaluate('m=>__AS.loadMap(m)', m); out[m] = Q(pg, JS)
    ctx.close(); return out, er

def diferenca(a, b, k):
    A = {json.dumps(x) for x in a}; B = {json.dumps(x) for x in b}
    return f'{k}: {len(a)} -> {len(b)}; sumiram {len(A - B)} {sorted(A - B)[:2]}; surgiram {len(B - A)} {sorted(B - A)[:2]}' + (' (só mudou a ordem)' if A == B else '')

if __name__ == '__main__':
    ap = argparse.ArgumentParser(); ap.add_argument('porta'); ap.add_argument('--saida'); ap.add_argument('--comparar'); ap.add_argument('--mapas', default=','.join(MAPAS)); a = ap.parse_args()
    travar(); ruim = 0; ms = a.mapas.split(',')
    with sync_playwright() as p:
        b = p.chromium.launch(executable_path=CHROME, args=ARGS); x, e1 = colher(b, a.porta, ms); y, e2 = colher(b, a.porta, ms[::-1]); b.close()
    for m in ms:
        est = [k for k in CH if x[m][k] != y[m][k]]; ruim |= bool(est)
        print(f"{m:11}", ' '.join(f'{k}={len(x[m][k])}:{h(x[m][k])}' for k in CH), 'ESTAVEL' if not est else 'INSTAVEL ' + ','.join(est))
        for k in est: print('   ', diferenca(x[m][k], y[m][k], k))
    if a.saida: json.dump({m: {**x[m], 'hash': {k: h(x[m][k]) for k in CH}} for m in ms}, open(a.saida, 'w'))
    if a.comparar:
        B = json.load(open(a.comparar))
        for m in ms:
            d = [k for k in CH if B[m][k] != x[m][k]]; ruim |= bool(d); print(f'{m:11}', 'IGUAL à base' if not d else 'DIFERENTE DA BASE')
            for k in d: print('   ', diferenca(B[m][k], x[m][k], k))
    for e in sorted(set(e1 + e2))[:8]: print('ERRO', e)
    sys.exit(1 if ruim else 0)
