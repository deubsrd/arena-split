#!/usr/bin/env python3
"""prévia rápida de um .glb de personagem em repouso, sem navegador: python olhar.py id saida.jpg [zoom no rosto 0/1]"""
import sys, os, io; AQUI = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, AQUI)
import numpy as np, glbio; from numba import njit; from PIL import Image
@njit
def zras(S, f, W, H, Z, F, B):
    for t in range(len(f)):
        a, b, c = S[f[t, 0]], S[f[t, 1]], S[f[t, 2]]; den = (b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1])
        if den > -1e-9: continue
        for y in range(max(0, int(min(a[1], b[1], c[1]))), min(H, int(max(a[1], b[1], c[1])) + 2)):
            for x in range(max(0, int(min(a[0], b[0], c[0]))), min(W, int(max(a[0], b[0], c[0])) + 2)):
                w1 = ((x - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (y - a[1])) / den; w2 = ((b[0] - a[0]) * (y - a[1]) - (x - a[0]) * (b[1] - a[1])) / den; w0 = 1 - w1 - w2
                if min(w0, w1, w2) < -1e-6: continue
                z = w0 * a[2] + w1 * b[2] + w2 * c[2]
                if z < Z[y, x]: Z[y, x] = z; F[y, x] = t; B[y, x, 0] = w0; B[y, x, 1] = w1; B[y, x, 2] = w2
def lin(c): return np.where(c < .04045, c / 12.92, ((c + .055) / 1.055) ** 2.4)
def partes(path, malha=0):
    g = glbio.Glb(path); s = g.src; out = []; idn = os.path.basename(path)[:-4]
    for p in s['meshes'][malha]['primitives']:
        a = p['attributes']; P = g.read(a['POSITION']).astype(float); N = g.read(a['NORMAL']).astype(float); N /= np.maximum(np.linalg.norm(N, axis=1, keepdims=True), 1e-9); q = lambda v: np.stack([v[:, 0], -v[:, 2], v[:, 1]], 1); m = s['materials'][p['material']]; tex = uv = col = None
        if 'TEXCOORD_0' in a:
            uv = g.read(a['TEXCOORD_0']).astype(float); bt = m.get('pbrMetallicRoughness', {}).get('baseColorTexture')
            if bt: v = s['bufferViews'][s['images'][s['textures'][bt['index']]['source']]['bufferView']]; o = v.get('byteOffset', 0); tex = Image.open(io.BytesIO(g.bin[o:o + v['byteLength']]))
            elif m['name'] == 'Corpo': tex = Image.open(os.path.join(os.path.dirname(path), 'tex', idn + '_a.webp'))
            if tex: tex = lin(np.asarray(tex.convert('RGB')) / 255.)
        if tex is None: c = g.read(a['COLOR_0']) if 'COLOR_0' in a else np.ones((len(P), 4)) * .6; col = c[:, :3] / (65535. if c.dtype == np.uint16 else 255. if c.dtype == np.uint8 else 1.)
        out.append((q(P), q(N), g.read(p['indices']).reshape(-1, 3).astype(np.int64), uv, tex, col))
    return out
def ver(PT, az, c, ext, W, H):
    a = np.radians(az); r = np.array([np.cos(a), np.sin(a), 0]); f = np.array([-np.sin(a), np.cos(a), 0]); img = np.full((H, W, 3), .2); ZB = np.full((H, W), 1e9); L = r * -.45 - f * .62 + np.array([0, 0, .7]); L /= np.linalg.norm(L)
    for P, N, I, uv, tex, col in PT:
        S = np.stack([((P - c) @ r) / ext * H / 2 + W / 2, H / 2 - (P[:, 2] - c[2]) / ext * H / 2, (P - c) @ f], 1); F = np.full((H, W), -1); B = np.zeros((H, W, 3)); Z = ZB.copy(); zras(S, I, W, H, Z, F, B); k = F >= 0; t = I[F[k]]; b = B[k][..., None]; n = (N[t] * b).sum(1); n /= np.linalg.norm(n, axis=1, keepdims=True)
        if tex is not None: u = (uv[t] * b).sum(1); A = tex[np.clip((u[:, 1] * tex.shape[0]).astype(int), 0, tex.shape[0] - 1), np.clip((u[:, 0] * tex.shape[1]).astype(int), 0, tex.shape[1] - 1)]
        else: A = (col[t] * b).sum(1)
        img[k] = 1 - np.exp(-A * (np.clip(n @ L, 0, 1)[:, None] * 2.2 + .55 + .35 * n[:, 2:])); ZB = Z
    return (np.clip(img, 0, 1) ** (1 / 2.2) * 255).astype(np.uint8)
def folha(path, saida):
    PT = partes(path); C = np.array([0, 0, .93]); R = [ver(PT, a, C, .97, 420, 800) for a in (0, 40, 180)]; K = np.array([0, 0, 1.64]); T = [ver(PT, a, K, .22, 420, 420) for a in (0, 35, 90, 180)]; X = np.hstack(R); Y = np.vstack([np.hstack(T[:2]), np.hstack(T[2:])]); Y = np.vstack([Y, ])[:800] if len(Y) >= 800 else Y; Image.fromarray(np.hstack([X, Y[:800]])).save(saida, quality=90)
if __name__ == '__main__': folha(sys.argv[1], sys.argv[2])
