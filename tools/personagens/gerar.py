#!/usr/bin/env python3
"""Gera assets/chars/ID.glb e assets/chars/tex/ID_{a,n,r}.webp dos seis personagens comuns.
Uso: python gerar.py [ids...]   (pip install numpy scipy scikit-image xatlas fast-simplification numba pillow)
O esqueleto, os encaixes e as 17 animações são copiados do .glb que já existe: nada disso é refeito."""
import sys, os, time, json; AQUI = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, AQUI)
import numpy as np; from PIL import Image
from sdf import *; import corpos, assar, glbio; from cores import cor_de
CH = os.path.join(AQUI, '../../assets/chars/'); S = 1024
g3 = lambda v: np.stack([v[..., 0], v[..., 2], -v[..., 1]], -1)          # eixos do personagem -> glTF
def anims(src, out):
    """copia as animações: rotação em int16, canais que não saem do repouso ficam de fora"""
    r = []; tc = {}; nd = src.src['nodes']
    for a in src.src['animations']:
        A = dict(name=a['name'], channels=[], samplers=[])
        for c in a['channels']:
            sm = a['samplers'][c['sampler']]; t = src.read(sm['input']).astype(np.float32); v = src.read(sm['output']); v = v / 32767. if v.dtype == np.int16 else v.astype(float); p = c['target']['path']; n = nd[c['target']['node']]
            if p == 'scale' or n['name'].endswith('Top_End') or 'ToeBase' in n['name']: continue
            if p == 'translation' and not n['name'].endswith('Hips'): continue
            if p == 'rotation': v = np.round(v / np.linalg.norm(v, axis=1, keepdims=True) * 32767).astype(np.int16)
            else: v = v.astype(np.float32)
            if np.abs(v.astype(float) - v[0]).max() < (6 if p == 'rotation' else 1e-5): v = v[:1]; t = t[:1] * 0
            k = t.tobytes()
            if k not in tc: tc[k] = out.acc(t, 'SCALAR', target=None, mm=True)
            A['samplers'].append(dict(input=tc[k], output=out.acc(v, 'VEC4' if p == 'rotation' else 'VEC3', norm=p == 'rotation', target=None), interpolation='LINEAR')); A['channels'].append(dict(sampler=len(A['samplers']) - 1, target=c['target']))
        r.append(A)
    return r
def prim(out, v, n, f, jw, mat, uv=None, col=None):
    at = dict(POSITION=out.acc(g3(v).astype(np.float32), 'VEC3', mm=True), NORMAL=out.acc(np.round(g3(n) * 127).astype(np.int8), 'VEC3', norm=True), JOINTS_0=out.acc(jw[0], 'VEC4'), WEIGHTS_0=out.acc(jw[1], 'VEC4', norm=True))
    if uv is not None: at['TEXCOORD_0'] = out.acc(uv.astype(np.float32), 'VEC2')
    if col is not None: at['COLOR_0'] = out.acc(np.round(np.clip(np.concatenate([col, np.ones((len(col), 1))], 1), 0, 1) * 65535).astype(np.uint16), 'VEC4', norm=True)
    return dict(attributes=at, indices=out.acc(f.reshape(-1).astype(np.uint16), 'SCALAR', target=34963), material=mat)
def gerar(id_, T=(10600, 3700, 1300)):
    t0 = time.time(); src, J = glbio.rig(CH + id_ + '.glb'); c, G = corpos.TODOS[id_](J); pr = c['pr']; cor = cor_de(id_, pr, J); names = [src.src['nodes'][n]['name'].split(':')[-1] for n in src.src['skins'][0]['joints']]; part = np.array(pr.order)
    W = J['LeftHand'][0] + .16; top = 2.45 if id_ == 'vareta' else J['Head'][2] + .46; v, f = mesh(pr, (-W, -.36, -.01), (W, .40, top), .0036); v, f = keep_big(v, f, .0004); print(id_, 'malha densa', len(f), round(time.time() - t0), 's', flush=True)
    ev, ef = mesh(c['eq'], (-W, -.2, .9), (W, .2, 1.7), .004); ev, ef = keep_big(ev, ef, .02); wr = assar.warp(v, J['Neck'][2] + .02); out = glbio.Glb(); out.j['asset']['extras'] = dict(v=16, garra={k: {a: [round(float(x), 5) for x in g3(b)] for a, b in g.items()} for k, g in G.items()})
    out.j['materials'] = [dict(name='Corpo', pbrMetallicRoughness=dict(metallicFactor=0)), dict(name='Base', pbrMetallicRoughness=dict(metallicFactor=0)), dict(name='EQUIPE', pbrMetallicRoughness=dict(metallicFactor=0, baseColorFactor=[.7, .7, .7, 1]))]; info = {}; nm = id_.capitalize(); dv, df = v, f
    for l, tn in enumerate(T):
        lv, lf = assar.simp(pr, dv, df, tn, wr, proj=l < 1); n = assar.vnorm(lv, lf); m = pr.ev(lv, 0)[1]; dv, df = lv, lf; jw = assar.pesos(lv, part[m], J, names, lf); qv, qf = assar.simp(c['eq'], ev, ef, (360, 120, 60)[l], proj=False); qn = assar.vnorm(qv, qf); qj = assar.pesos(qv, np.full(len(qv), 'EQUIPE'), J, names, qf)
        if l == 0:
            mp, f2, uv, ut = assar.unwrap(lv, lf, n, S, wr); lv2, n2 = lv[mp], n[mp]; (a, nr, orm), cov = assar.bake(pr, cor, lv2, f2, n2, uv, S); os.makedirs(CH + 'tex', exist_ok=True)
            for k, i, q in (('a', a, 84), ('n', nr, 86), ('r', orm, 74)): Image.fromarray(i).save(CH + f'tex/{id_}_{k}.webp', quality=q, method=6)
            pm = [prim(out, lv2, n2, f2, (jw[0][mp], jw[1][mp]), 0, uv=uv)]; info['uso_atlas'] = round(float(cov), 2)
        else: A = ao(pr, lv, n); al = cor(lv, n, m, A)[0] * (.35 + .65 * A[:, None]); pm = [prim(out, lv, n, lf, jw, 1, col=al)]
        pm.append(prim(out, qv, qn, qf, qj, 2)); out.j['meshes'].append(dict(name=nm + ('' if l == 0 else f'_LOD{l}'), primitives=pm)); info[f'lod{l}'] = len(lf) + len(qf)
    sj = src.src; out.j['nodes'] = sj['nodes']; out.j['scenes'] = sj['scenes']; out.j['scene'] = sj.get('scene', 0); mi = {m['name']: i for i, m in enumerate(out.j['meshes'])}
    for nd in out.j['nodes']:
        if 'mesh' in nd: nd['mesh'] = mi[nd['name']]
    out.j['skins'] = sj['skins']; ib = src.read(sj['skins'][0]['inverseBindMatrices']).astype(np.float32)
    for sk in out.j['skins']: sk['inverseBindMatrices'] = out.acc(ib, 'MAT4', target=None)
    out.j['animations'] = anims(src, out); info['glb'] = out.save(CH + id_ + '.glb'); info['tex'] = {k: os.path.getsize(CH + f'tex/{id_}_{k}.webp') for k in 'anr'}; print(id_, json.dumps(info), round(time.time() - t0), 's', flush=True)
if __name__ == '__main__':
    for i in sys.argv[1:] or corpos.TODOS: gerar(i)
