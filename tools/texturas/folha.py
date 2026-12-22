#!/usr/bin/env python3
"""Folha de amostras: esfera, parede iluminada de lado, mosaico 4x4 e vista a 20 m. Uso: folha.py saida.jpg [tipo ...]"""
import sys, json, os, numpy as np, cv2
D = os.path.abspath(os.path.dirname(os.path.abspath(__file__)) + '/../../assets/tex'); IX = json.load(open(D + '/tex.json'))['tipos']
def le(n): return cv2.imread(f'{D}/{n}.webp')[..., ::-1].astype(np.float32) / 255
def lin(c): return np.where(c <= .04045, c / 12.92, ((c + .055) / 1.055) ** 2.4)
def tom(c): c = c * 1.05; c = c * (2.51 * c + .03) / (c * (2.43 * c + .59) + .14); c = np.clip(c, 0, 1); return np.where(c <= .0031308, c * 12.92, 1.055 * c ** (1 / 2.4) - .055)
def nz(v): return v / np.linalg.norm(v, axis=-1, keepdims=True)
def ceu(d): # ambiente de estudio: ceu claro, chao escuro, janela
    y = d[..., 1:2]; c = np.where(y > 0, .55 + .5 * y, .55 + .75 * np.maximum(y, -.6)) * np.array([.92, .97, 1.05]); j = np.exp(-(((d[..., 0:1] + .5) / .16) ** 4 + ((y - .45) / .28) ** 4)); return c + 5 * j
def luz(al, N, orm, V, L=nz(np.array([-.55, .6, .58])), I=3.1):
    ao, r, m = orm[..., :1], np.maximum(orm[..., 1:2], .06), orm[..., 2:]; H = nz(L + V); nl = np.clip((N * L).sum(-1, keepdims=True), 0, 1); nv = np.clip((N * V).sum(-1, keepdims=True), .03, 1); nh = np.clip((N * H).sum(-1, keepdims=True), 0, 1); vh = np.clip((V * H).sum(-1, keepdims=True), 0, 1)
    a2 = r ** 4; Dg = a2 / (np.pi * (nh * nh * (a2 - 1) + 1) ** 2); k = (r + 1) ** 2 / 8; G = 1 / ((nl * (1 - k) + k) * (nv * (1 - k) + k)) / 4; f0 = .04 * (1 - m) + al * m; Fr = f0 + (1 - f0) * (1 - vh) ** 5
    dif = al * (1 - m) / np.pi; o = (dif + Dg * G * Fr) * nl * I; R = 2 * (N * V).sum(-1, keepdims=True) * N - V; amb = .5 + .28 * N[..., 1:2]
    esp = ceu(nz(R)) * (1 - r) ** 1.5 + amb * (1 - (1 - r) ** 1.5); Fa = f0 + (np.maximum(1 - r, f0) - f0) * (1 - nv) ** 5; return o + al * (1 - m) * amb * ao * .62 + esp * Fa * ao * .62
def amostra(T, u, v): # u,v em repeticoes, v para cima
    n = T.shape[0]; return cv2.remap(T, ((u % 1) * n - .5).astype(np.float32), (((1 - v) % 1) * n - .5).astype(np.float32), cv2.INTER_LINEAR, borderMode=cv2.BORDER_WRAP)
def celula(t, P=380):
    m = IX[t]['metros']; A, Nn, O = lin(le(t + '_a')), le(t + '_n') * 2 - 1, le(t + '_r')
    SS = 2; p = P * SS; y, x = np.mgrid[0:p, 0:p] / p * 2 - 1; y = -y; r2 = (x * x + y * y) / .92 ** 2; z = np.sqrt(np.maximum(1 - r2, 1e-4)); n0 = np.stack([x / .92, y / .92, z], -1); raio = .45 # esfera de 0,9 m
    th = np.arctan2(n0[..., 0], z); ph = np.arcsin(np.clip(n0[..., 1], -1, 1)); u, v = th * raio / m + .5, ph * raio / m + .5; T = nz(np.stack([z, 0 * z, -n0[..., 0]], -1)); B = np.cross(n0, T)
    nt = nz(amostra(Nn, u, v)); N = nz(T * nt[..., :1] + B * nt[..., 1:2] + n0 * nt[..., 2:]); c = luz(amostra(A, u, v), N, amostra(O, u, v), np.array([0, 0, 1.])); fundo = np.full_like(c, .16); c = np.where((r2 < 1)[..., None], c, fundo); esf = cv2.resize(tom(c), (P, P), interpolation=cv2.INTER_AREA)
    # parede 2 x 2 m, luz rasante
    y, x = np.mgrid[0:p, 0:p] / p; w = 2.; u, v = x * w / m, (1 - y) * w / m; nt = nz(amostra(Nn, u, v)); V = nz(np.stack([(.5 - x) * w, (y - .5) * w, np.full_like(x, 2.)], -1)); par = cv2.resize(tom(luz(amostra(A, u, v), nt, amostra(O, u, v), V, nz(np.array([-.8, .5, .42])))), (P, P), interpolation=cv2.INTER_AREA)
    # mosaico 4x4 so do albedo
    q = P // 4; mo = np.tile(cv2.resize(A, (q, q), interpolation=cv2.INTER_AREA), (4, 4, 1)); mo = np.where(mo <= .0031308, mo * 12.92, 1.055 * np.maximum(mo, 1e-6) ** (1 / 2.4) - .055)
    # vista a 20 m: 1080p com campo de 75 graus, cerca de 35 px por metro; 27 m de parede
    k = max(8, int(round(35 * m))); a2, n2, o2 = [cv2.resize(X, (k, k), interpolation=cv2.INTER_AREA) for X in (A, Nn, O)]; W = P * 5 // 2; f = lambda X: np.tile(X, (P // k + 2, W // k + 2, 1))[:P, :W]
    dist = tom(luz(f(a2), nz(f(n2)), f(o2), np.array([0, 0, 1.]), nz(np.array([-.8, .5, .42])))); return np.hstack([esf, par, mo, dist]) 
def perto(t, w=.9, P=520):
    """parede a menos de um metro, luz rasante"""
    m = IX[t]['metros']; w = min(w, m); A, Nn, O = lin(le(t + '_a')), le(t + '_n') * 2 - 1, le(t + '_r'); y, x = np.mgrid[0:P, 0:P] / P; V = nz(np.stack([(.5 - x) * w, (y - .5) * w, np.full_like(x, 1.)], -1)); u, v = x * w / m + .1, (1 - y) * w / m + .1
    return tom(luz(amostra(A, u, v), nz(amostra(Nn, u, v)), amostra(O, u, v), V, nz(np.array([-.7, .5, .55]))))
if __name__ == '__main__' and sys.argv[1] == 'perto':
    L = []
    for t in sys.argv[3:] or list(IX):
        c = (perto(t) * 255).astype(np.uint8)[..., ::-1].copy(); cv2.putText(c, t, (8, 22), 0, .62, (0, 0, 0), 4, cv2.LINE_AA); cv2.putText(c, t, (8, 22), 0, .62, (255, 255, 255), 1, cv2.LINE_AA); L.append(c)
    while len(L) % 4: L.append(L[0] * 0)
    cv2.imwrite(sys.argv[2], np.vstack([np.hstack(L[i:i + 4]) for i in range(0, len(L), 4)]), [cv2.IMWRITE_JPEG_QUALITY, 90])
elif __name__ == '__main__':
    sai = sys.argv[1]; tipos = sys.argv[2:] or list(IX); L = []
    for t in tipos:
        if t not in IX: continue
        c = (np.clip(celula(t), 0, 1) * 255).astype(np.uint8)[..., ::-1].copy(); cv2.putText(c, f"{t}  {IX[t]['metros']} m", (8, 22), 0, .62, (0, 0, 0), 4, cv2.LINE_AA); cv2.putText(c, f"{t}  {IX[t]['metros']} m", (8, 22), 0, .62, (255, 255, 255), 1, cv2.LINE_AA); L.append(c)
    cv2.imwrite(sai, np.vstack(L), [cv2.IMWRITE_JPEG_QUALITY, 90])
