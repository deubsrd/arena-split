#!/usr/bin/env python3
"""Chamadas e triângulos por quadro (sombra + cena + pós), texturas, geometrias, MB baixados e fotos nos pontos de cams.json.
itens que o dono apontou (escada, moto, saúde...): --cams tools/testes/cams_itens.json
uso: medir.py PORTA --saida PASTA [--niveis baixo,medio,alto,ultra] [--mapas porto,galpao] [--sem-fotos] [--telas 4]
Grava PASTA/medidas.json (soma ao que já existe) e PASTA/<mapa>_<ponto>_<nivel>.jpg.
baixo = tv.html com navegador de Smart TV · medio = online.html no celular com toque · alto/ultra = online.html no PC."""
import argparse, json, os, time, gzip
from playwright.sync_api import sync_playwright
from PIL import Image
import numpy as np
from comum import *
# O three r147 zera info DEPOIS da sombra e a cada render(): por isso contamos desenho a desenho, com autoReset desligado.
CONTA = """()=>{ if(window.__CT) return; const R=__AS.renderer, S=__AS.scene, i=R.info, o=R.renderBufferDirect; i.autoReset=false;
 const C=window.__CT={sombra:[0,0],cena:[0,0],pos:[0,0]};
 R.renderBufferDirect=function(cam,sc,geo,mat,obj,grp){ const c=i.render.calls,t=i.render.triangles; o.call(R,cam,sc,geo,mat,obj,grp); const k=sc===null?'sombra':sc===S?'cena':'pos'; C[k][0]+=i.render.calls-c; C[k][1]+=i.render.triangles-t; }; }"""
ZERA = "()=>{ const C=__CT; for(const k in C) C[k]=[0,0]; __AS.renderer.info.reset(); window.__F0=__AS.frames; window.__T0=performance.now(); }"
LE = """()=>{ const C=__CT,i=__AS.renderer.info,n=__AS.frames-__F0,d=x=>Math.round(x/n); const o={quadros:n, ms_quadro_sem_gpu:Math.round((performance.now()-__T0)/n)};
 for(const k in C) o[k]=C[k].map(d); o.chamadas=d(i.render.calls); o.triangulos=d(i.render.triangles); o.confere=C.sombra[0]+C.cena[0]+C.pos[0]===i.render.calls;
 o.texturas=i.memory.textures; o.geometrias=i.memory.geometries; o.programas=i.programs.length; const v=new THREE.Vector2(); __AS.renderer.getDrawingBufferSize(v); o.resolucao=[v.x,v.y];
 const p=__AS.H[__AS.ME||0]; o.posicao=[p.pos.x,p.pos.y,p.pos.z].map(x=>+x.toFixed(2)); o.vivo=p.alive; return o; }"""

def luz(arq):
    a = np.asarray(Image.open(arq).convert('L'), float)
    return dict(media=round(a.mean(), 1), pct_preto=round((a < 12).mean() * 100, 1), pct_estourado=round((a > 250).mean() * 100, 1))

if __name__ == '__main__':
    ap = argparse.ArgumentParser(); ap.add_argument('porta'); ap.add_argument('--saida', required=True); ap.add_argument('--niveis', default=','.join(NIVEIS)); ap.add_argument('--mapas', default=','.join(MAPAS))
    ap.add_argument('--pontos'); ap.add_argument('--continuar', action='store_true', help='pula mapa/nível já completo na pasta'); ap.add_argument('--sem-fotos', action='store_true'); ap.add_argument('--telas', type=int, default=1); ap.add_argument('--cams', default=os.path.join(AQUI, 'cams.json')); a = ap.parse_args()
    os.makedirs(a.saida, exist_ok=True); arq = os.path.join(a.saida, 'medidas.json'); M = json.load(open(arq)) if os.path.exists(arq) else {}
    CAMS = json.load(open(a.cams))
    for m in a.mapas.split(','):
        if m not in CAMS: continue
        for q in a.niveis.split(','):
            if a.continuar and set(CAMS[m]) | {'combate'} <= set(M.get(f'{m}/{q}', {}).get('pontos', {})): continue
            travar(); t0 = time.time(); er = []; rede = {}
            with sync_playwright() as p:
                b = p.chromium.launch(executable_path=CHROME, args=ARGS)
                try:
                    ctx, pg = None, None
                    ctx, pg = abrir_partida(b, a.porta, m, q, er, True, None, a.telas, rede, 5)
                    pg.evaluate(CONTA); r = {}
                    L = dict(CAMS[m])
                    if 'corredor' in L: L['combate'] = CAMS[m]['corredor']
                    L = dict(sorted(L.items(), key=lambda z: z[0] == 'dono'))   # corredor com 5 inimigos parados à vista
                    for nome, v in L.items():
                        if a.pontos and nome not in a.pontos.split(','): continue
                        for i in range(a.telas): ir(pg, v[:5], i)
                        quadros(pg, 3)
                        if 'mirar' in v: pg.evaluate("()=>{const m=__AS.H[__AS.ME||0]; __AS.giveWeapon(m,0,'rifle',{}); __AS.setWeapon(m,'rifle')}"); quadros(pg, 12); mirar(pg)
                        if 'flash' in v: pg.evaluate("()=>{__AS.H[__AS.ME||0].flashT=9}")
                        if nome == 'combate': robos_a_vista(pg, v)
                        for i in range(a.telas): ir(pg, v[:5], i)
                        quadros(pg, 4); pg.evaluate(ZERA); quadros(pg, 5); r[nome] = pg.evaluate(LE)
                        if not a.sem_fotos:
                            f = os.path.join(a.saida, f'{m}_{nome}_{q}.jpg'); pg.screenshot(path=f, quality=82); r[nome]['luz'] = luz(f)
                        if 'flash' in v: pg.evaluate("()=>{__AS.H[__AS.ME||0].flashT=0}")
                        if 'mirar' in v: mirar(pg, False)
                        x = r[nome]; print(f"{m:10} {q:5} {nome:8} chamadas {x['chamadas']:4} (sombra {x['sombra'][0]}, cena {x['cena'][0]}, pos {x['pos'][0]}) tri {x['triangulos']:7} (sombra {x['sombra'][1]}) tex {x['texturas']} geo {x['geometrias']} {x['resolucao']} pos {x['posicao']}" + ('' if x['confere'] else '  !! SOMA NAO CONFERE') + ('  !! PONTO DESLOCADO (parede?)' if max(abs(x['posicao'][k] - v[k]) for k in range(3)) > .15 and x['vivo'] else '') + ('' if x['vivo'] else '  !! JOGADOR MORTO'), flush=True)
                    ks = f'{m}/{q}' + (f'/{a.telas}telas' if a.telas > 1 else '')
                    M[ks] = {**(M.get(ks) or {}), 'pontos': {**(M.get(ks, {}).get('pontos') or {}), **r}, 'erros': sorted(set(er)), 'download': {'arquivos': len(rede), 'MB_sem_compressao': round(sum(x[0] for x in rede.values()) / 1e6, 2), 'MB_com_gzip': round(sum(x[1] for x in rede.values()) / 1e6, 2), 'lista': {k: v[0] for k, v in sorted(rede.items(), key=lambda z: -z[1][0])}}}
                except Exception as e:
                    print(f'{m} {q} FALHOU: {str(e)[:300]}', flush=True); M[f'{m}/{q}/FALHA'] = {'falha': str(e)[:300], 'erros': er}
                b.close()
            soltar(); json.dump(M, open(arq, 'w'), indent=1, ensure_ascii=False)
            D = M.get(ks if 'ks' in dir() else '', {}).get('download', {}); print(f"   {m}/{q}: {time.time() - t0:.0f} s, baixou {D.get('MB_sem_compressao')} MB ({D.get('MB_com_gzip')} com gzip)", *[f'\n   ERRO {e}' for e in sorted(set(er))[:5]], flush=True)
