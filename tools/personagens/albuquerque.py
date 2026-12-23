#!/usr/bin/env python3
"""Personagem exclusivo do dono: corpo novo (corpos.albuquerque) + cabeça escaneada de fonte/cabeca_albuquerque.npz.
A cabeça só recebe escala uniforme (o escaneamento tinha 30 cm de altura): malha, UV e imagem do rosto não mudam."""
import os, sys, io, json; AQUI = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, AQUI)
import numpy as np; from PIL import Image; from scipy.spatial import cKDTree
from sdf import *; import corpos, assar, glbio; from cores import cor_de; from corpos import V; from gerar import g3, prim, anims, CH, S
ESC, TOPO = .82, 1.80; ID = 'albuquerque'
def cabeca(D, l):
    P, N = D[f'P{l}'].astype(float), D[f'N{l}'].astype(float); P = np.stack([P[:, 0], -P[:, 2], P[:, 1]], 1); N = np.stack([N[:, 0], -N[:, 2], N[:, 1]], 1); P = np.stack([P[:, 0] * ESC, P[:, 1] * ESC, TOPO + (P[:, 2] - TOPO) * ESC], 1); return P, N, D[f'U{l}'].astype(float), D[f'I{l}'].astype(np.int64)
def main():
    D = np.load(os.path.join(AQUI, 'fonte/cabeca_albuquerque.npz')); src, J = glbio.rig(CH + ID + '.glb'); c, G = corpos.TODOS[ID](J) if ID in corpos.TODOS else corpos.albuquerque(J); pr = c['pr']; names = [src.src['nodes'][n]['name'].split(':')[-1] for n in src.src['skins'][0]['joints']]; part = np.array(pr.order)
    # cor do pescoço: a mesma pele do escaneamento perto da emenda, sem fio de cabelo nem camiseta
    im = np.asarray(Image.open(io.BytesIO(D['jpg'].tobytes())).convert('RGB')) / 255.; im = np.where(im < .04045, im / 12.92, ((im + .055) / 1.055) ** 2.4); P0, N0, U0, _ = cabeca(D, 0); cp = im[np.clip((U0[:, 1] * 1024).astype(int), 0, 1023), np.clip((U0[:, 0] * 1024).astype(int), 0, 1023)]
    ok = (P0[:, 2] < 1.60) & (cp[:, 0] > .22) & (cp[:, 0] > cp[:, 1] * 1.25) & (cp[:, 0] < cp[:, 1] * 3); tr = cKDTree(P0[ok]); cs = cp[ok]; med = np.median(cs, 0); print('pele', med.round(3), ok.sum()); base = cor_de(ID, pr, J); ip = pr.parts['pele']['id']
    def cor(X, N, M, A=None):
        C, R, Me = base(X, N, M, A); q = M == ip
        if q.any(): d, i = tr.query(X[q], k=60); w = 1 / (d + .008) ** 2; m = (cs[i] * w[..., None]).sum(1) / w.sum(1)[:, None]; t = np.clip((1.535 - X[q, 2]) / .05, 0, 1)[:, None]; C[q] = (m * (1 - t) + med * t) * (.97 + .06 * noise(X[q], 120., 2., 2)[:, None]); R[q] = .56
        return C, R, Me
    W = J['LeftHand'][0] + .16; v, f = mesh(pr, (-W, -.36, -.01), (W, .34, 1.60), .0034); v, f = keep_big(v, f, .0004); ev, ef = mesh(c['eq'], (-W, -.2, .9), (W, .2, 1.7), .004); ev, ef = keep_big(ev, ef, .02); out = glbio.Glb(); out.j['asset']['extras'] = dict(v=16, garra={k: {a: [round(float(x), 5) for x in g3(b)] for a, b in g.items()} for k, g in G.items()})
    out.j['images'] = [dict(bufferView=out.view(D['jpg'].tobytes()), mimeType='image/jpeg')]; out.j['textures'] = [dict(source=0)]; out.j['materials'] = [dict(name='Corpo'), dict(name='Base'), dict(name='EQUIPE', pbrMetallicRoughness=dict(baseColorFactor=[.7, .7, .7, 1])), dict(name='Textura', pbrMetallicRoughness=dict(metallicFactor=0, baseColorTexture=dict(index=0)))]; info = {}; dv, df = v, f
    for l, tn in enumerate((7300, 2500, 700)):
        lv, lf = assar.simp(pr, dv, df, tn, None, proj=l < 1); dv, df = lv, lf; n = assar.vnorm(lv, lf); m = pr.ev(lv, 0)[1]; jw = assar.pesos(lv, part[m], J, names, lf); qv, qf = assar.simp(c['eq'], ev, ef, (360, 120, 60)[l], proj=False); qn = assar.vnorm(qv, qf); qj = assar.pesos(qv, np.full(len(qv), 'EQUIPE'), J, names, qf)
        if l == 0:
            mp, f2, uv, _ = assar.unwrap(lv, lf, n, S); (a, nr, orm), cov = assar.bake(pr, cor, lv[mp], f2, n[mp], uv, S)
            for k, i, q in (('a', a, 84), ('n', nr, 86), ('r', orm, 74)): Image.fromarray(i).save(CH + f'tex/{ID}_{k}.webp', quality=q, method=6)
            pm = [prim(out, lv[mp], n[mp], f2, (jw[0][mp], jw[1][mp]), 0, uv=uv)]
        else: A = ao(pr, lv, n); pm = [prim(out, lv, n, lf, jw, 1, col=cor(lv, n, m, A)[0] * (.35 + .65 * A[:, None]))]
        hp, hn, hu, hi = cabeca(D, l); hj = assar.pesos(hp, np.full(len(hp), 'pele'), J, names, None); pm += [prim(out, hp, hn, hi, hj, 3, uv=hu), prim(out, qv, qn, qf, qj, 2)]; out.j['meshes'].append(dict(name='Albuquerque' + ('' if l == 0 else f'_LOD{l}'), primitives=pm)); info[f'lod{l}'] = len(lf) + len(hi) + len(qf)
    sj = src.src; out.j['nodes'] = sj['nodes']; out.j['scenes'] = sj['scenes']; out.j['scene'] = sj.get('scene', 0); mi = {m['name']: i for i, m in enumerate(out.j['meshes'])}
    for nd in out.j['nodes']:
        if 'mesh' in nd: nd['mesh'] = mi[nd['name']]
    out.j['skins'] = sj['skins']; ib = src.read(sj['skins'][0]['inverseBindMatrices']).astype(np.float32)
    for sk in out.j['skins']: sk['inverseBindMatrices'] = out.acc(ib, 'MAT4', target=None)
    out.j['animations'] = anims(src, out); info['glb'] = out.save(CH + ID + '.glb'); print(json.dumps(info))
    # rosto: pele e cabelo com brilho próprio; sem relevo inventado
    A = np.asarray(Image.open(io.BytesIO(D['jpg'].tobytes())).convert('RGB').resize((512, 512), 3)) / 255.; ro = np.where(A[..., 0] > .5, .54, .74); Image.fromarray((np.stack([np.ones_like(ro), ro, 0 * ro], -1) * 255).astype(np.uint8)).save(CH + f'tex/{ID}_rosto_r.webp', quality=80, method=6)
if __name__ == '__main__': main()
