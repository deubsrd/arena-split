#!/usr/bin/env python3
"""Gera assets/chars/corpo1p.glb (pernas com coturno e braços com luva da 1ª pessoa), suas texturas neutra (corpo1p) e camuflada (corpo1pc),
e o relevo/rugosidade do personagem de rosto escaneado (albuquerque_n, albuquerque_r), cujo .glb não é alterado."""
import os, sys, json; AQUI = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, AQUI)
import numpy as np; from PIL import Image
from sdf import *; from sdf import _p; import corpos, assar, glbio, cores; from corpos import V; from gerar import g3, prim, CH, S
N_ = 0x8a8a86; cores.CAMO['br'] = (0x343e26, 0x4a3a24, 0x161611, 0x808868)
cores.Q['corpo1p'] = dict(pele=0xb98562, camisa=N_, calca=N_, bota=N_, cabelo=0, iris=0, labio=0, colete=0x43492f, bolsa=0x4b5141); cores.Q['corpo1pc'] = dict(cores.Q['corpo1p'], camisa='br', calca='br')
def corpo():
    src, J = glbio.rig(CH + 'albuquerque.glb'); J = {k: v.copy() for k, v in J.items()}; pr, P = corpos._ini(J); k = corpos.corpo(pr, J, P); G = {s[0]: corpos.mao(pr, J, s) for s in ('Left', 'Right')}; corpos.coldre(pr, J, k, 1.); corpos.joelheira(pr, J, 1.)
    ab = lambda s: plane((-s, 0, 0), -.215); lim = U(0, I(.012, plane((0, 0, 1), 1.035), plane((1, 0, 0), .19), plane((-1, 0, 0), .19)), ab(1), ab(-1)); ops = []; cam = pr.parts['camisa']['id']; pele = pr.parts['pele']['id']
    for o in pr.ops: ops += lim.ops + [(SMAX, _p(.012)), o] if o[0] == EMIT and int(o[1][0]) == cam else [(STORE, _p(47))] if o[0] == EMIT and int(o[1][0]) == pele else [o]
    pr.ops = ops; return src, J, pr.done(), G
def gerar1p():
    src, J, pr, G = corpo(); names = [src.src['nodes'][n]['name'].split(':')[-1] for n in src.src['skins'][0]['joints']]; part = np.array(pr.order); W = J['LeftHand'][0] + .16
    v, f = mesh(pr, (-W, -.36, -.01), (W, .34, 1.52), .0032); v, f = keep_big(v, f, .0004); br = np.abs(v[f].mean(1)[:, 0]) > .205; br &= v[f].mean(1)[:, 2] > .8; L = []
    for m, n in ((~br, 5200), (br, 8000)): u, i = np.unique(f[m], return_inverse=True); a, b = assar.simp(pr, v[u], i.reshape(-1, 3), n); L.append((a, b))
    lv = np.concatenate([a for a, _ in L]); lf = np.concatenate([L[0][1], L[1][1] + len(L[0][0])]); n = assar.vnorm(lv, lf); esc = np.where(np.arange(len(lv)) >= len(L[0][0]), 1.55, 1.)[:, None]; mp, f2, uv, ut = assar.unwrap(lv * esc, lf, n, S); v2, n2 = lv[mp], n[mp]
    for nome in ('corpo1p', 'corpo1pc'):
        (a, nr, orm), cov = assar.bake(pr, cores.cor_de(nome, pr, J), v2, f2, n2, uv, S); Image.fromarray(a).save(CH + f'tex/{nome}_a.webp', quality=84, method=6); Image.fromarray(nr).save(CH + 'tex/corpo1p_n.webp', quality=86, method=6); Image.fromarray(orm).save(CH + 'tex/corpo1p_r.webp', quality=74, method=6)
    m = pr.ev(lv, 0)[1]; jw = assar.pesos(lv, part[m], J, names, lf); pe = np.isin(part[m], ['bota', 'sola', 'cadarco']); bra = np.arange(len(lv)) >= len(L[0][0]); mg = np.zeros(len(lv))      # a máscara muda no meio de uma peça escura, nunca na emenda
    for s in ('Left', 'Right'): w_, fa = J[s + 'Hand'], J[s + 'ForeArm']; u = (w_ - fa) / np.linalg.norm(w_ - fa); q = bra & ((lv[:, 0] > 0) == (s == 'Left')); mg[q] = np.clip((.035 - (lv[q] - w_) @ u) / .03, 0, 1)
    col = np.stack([~bra & ~pe, mg, ~bra & pe], 1).astype(float); out = glbio.Glb(); out.j['asset']['extras'] = dict(v=16, garra={k: {a: [round(float(x), 5) for x in g3(b)] for a, b in g.items()} for k, g in G.items()})
    out.j['materials'] = [dict(name='Corpo1p')]; sj = src.src; out.j['nodes'] = [dict(x) for x in sj['nodes']]; out.j['scenes'] = sj['scenes']; out.j['scene'] = 0; tot = {}; mesh_nodes = [i for i, x in enumerate(out.j['nodes']) if 'mesh' in x]
    for i, (nm, q) in enumerate((('Pernas', f2[mp[f2[:, 0]] < len(L[0][0])]), ('Bracos', f2[mp[f2[:, 0]] >= len(L[0][0])]))):
        u, inv = np.unique(q, return_inverse=True); g = mp[u]; out.j['meshes'].append(dict(name=nm, primitives=[prim(out, v2[u], n2[u], inv.reshape(-1, 3), (jw[0][g], jw[1][g]), 0, uv=uv[u], col=col[g])])); out.j['nodes'][mesh_nodes[i]].update(name=nm, mesh=i); tot[nm] = len(q)
    d = mesh_nodes[2]
    for x in out.j['nodes']:
        if d in x.get('children', []): x['children'] = [c for c in x['children'] if c != d]
    out.j['nodes'][d] = dict(name='vazio'); out.j['skins'] = sj['skins']; ib = src.read(sj['skins'][0]['inverseBindMatrices']).astype(np.float32)
    for sk in out.j['skins']: sk['inverseBindMatrices'] = out.acc(ib, 'MAT4', target=None)
    tot['glb'] = out.save(CH + 'corpo1p.glb'); tot['atlas'] = round(float(cov), 2); print(json.dumps(tot))
def alb_tex():
    """relevo e rugosidade do albuquerque: tecido na área do camuflado, pele e cabelo separados pela cor; o rosto fica sem relevo novo"""
    import io; g = glbio.Glb(CH + 'albuquerque.glb'); im = g.src['images'][0]; b = g.src['bufferViews'][im['bufferView']]; o = b.get('byteOffset', 0); A = np.asarray(Image.open(io.BytesIO(g.bin[o:o + b['byteLength']])).convert('RGB').resize((512, 512), 3)).astype(float) / 255; yy, xx = np.mgrid[0:512, 0:512]; X = np.stack([xx, yy, 0 * xx], -1).reshape(-1, 3).astype(float)
    h = (noise(X * [1, .35, 1], .055, 3., 3) * 2.6 + np.abs(noise(X * [.5, 1, 1], .035, 9., 2) - .5) * 3.2 + noise(X, .5, 1., 1) * .35).reshape(512, 512); gy, gx = np.gradient(h); n = np.stack([-gx * 1.5, -gy * 1.5, np.ones_like(h)], -1); n /= np.linalg.norm(n, axis=-1, keepdims=True); cam = (yy >= 256) & (xx < 256); n[~cam] = [0, 0, 1]
    lum = A.mean(-1); pele = (yy < 256) & (A[..., 0] > .5); ro = np.where(cam, .94, np.where(yy >= 256, .82, np.where(pele, .54, .74))); ao_ = np.where(cam, np.clip(.75 + .25 * (h - h.min()) / np.ptp(h) * 1.6, 0, 1), 1.); Image.fromarray((np.clip(n * .5 + .5, 0, 1) * 255 + .5).astype(np.uint8)).save(CH + 'tex/albuquerque_n.webp', quality=86, method=6); Image.fromarray((np.stack([ao_, ro, 0 * ro], -1) * 255).astype(np.uint8)).save(CH + 'tex/albuquerque_r.webp', quality=80, method=6)
if __name__ == '__main__': alb_tex(); gerar1p()
