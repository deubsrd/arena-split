"""malha do jogo a partir do SDF: redução, UV, assado de cor/relevo/oclusão, pesos do esqueleto"""
import numpy as np, xatlas, fast_simplification as fs
from numba import njit, prange
from scipy import ndimage
from sdf import noise, ao
def warp(v, zn, k=1.9, w=.05):
    """aumenta a cabeça antes de reduzir/desdobrar: mais triângulos e mais textura no rosto"""
    z = np.linspace(v[:, 2].min() - .01, v[:, 2].max() + .01, 4000); s = 1 + (k - 1) * np.clip((z - zn) / w, 0, 1); zz = np.concatenate([[z[0]], z[0] + np.cumsum((s[1:] + s[:-1]) / 2 * np.diff(z))]); return z, zz, s
def warpf(v, W): z, zz, s = W; q = np.interp(v[:, 2], z, s); return np.stack([v[:, 0] * q, v[:, 1] * q, np.interp(v[:, 2], z, zz)], 1)
def warpi(v, W): z, zz, s = W; zo = np.interp(v[:, 2], zz, z); q = np.interp(zo, z, s); return np.stack([v[:, 0] / q, v[:, 1] / q, zo], 1)
def project(pr, v, it=3, level=1, lim=.006):
    v = v.copy(); o = v.copy()
    for _ in range(it): g = pr.grad(v, .0015, level); v -= g * np.clip(pr.ev(v, level)[0], -.004, .004)[:, None] * .8
    bad = np.linalg.norm(v - o, axis=1) > lim; v[bad] = o[bad]; return v
def simp(pr, v, f, n, W=None, proj=True):
    u = warpf(v, W) if W else v; u, g = fs.simplify(u.astype(np.float32), f.astype(np.int32), target_count=n, agg=3 if len(f) > 50000 else 7)
    for ag in (8, 9, 10):
        if len(g) > n * 1.1: u, g = fs.simplify(u, g, target_count=n, agg=ag)
    u = u.astype(float); g = g.astype(np.int64)
    if W: u = warpi(u, W)
    if proj: u = project(pr, u)
    a, b, c = u[g[:, 0]], u[g[:, 1]], u[g[:, 2]]; ar = np.linalg.norm(np.cross(b - a, c - a), axis=1); return u, g[ar > 1e-9]
def vnorm(v, f):
    a, b, c = v[f[:, 0]], v[f[:, 1]], v[f[:, 2]]; n = np.cross(b - a, c - a); fn = n / np.maximum(1e-15, np.linalg.norm(n, axis=1, keepdims=True)); N = np.zeros_like(v)
    for i, (p, q, r) in enumerate(((a, b, c), (b, c, a), (c, a, b))):
        e, g = q - p, r - p; w = np.arccos(np.clip((e * g).sum(1) / np.maximum(1e-15, np.linalg.norm(e, axis=1) * np.linalg.norm(g, axis=1)), -1, 1)); np.add.at(N, f[:, i], fn * w[:, None])
    return N / np.maximum(1e-12, np.linalg.norm(N, axis=1, keepdims=True))
def unwrap(v, f, n, S, W=None):
    u = warpf(v, W) if W else v; at = xatlas.Atlas(); at.add_mesh(u.astype(np.float32), f.astype(np.uint32), n.astype(np.float32)); co = xatlas.ChartOptions(); co.max_iterations = 2; co.normal_deviation_weight = 1.2; co.max_cost = 3.2; po = xatlas.PackOptions(); po.resolution = S; po.padding = 3; po.bilinear = True; po.create_image = False
    at.generate(co, po); m, g, uv = at[0]
    if at.atlas_count > 1: raise SystemExit('atlas dividido')
    return m.astype(int), g.astype(np.int64), uv.astype(float), at.utilization
@njit
def raster(uv, f, S, F, B):
    for t in range(len(f)):
        a = uv[f[t, 0]] * S - .5; b = uv[f[t, 1]] * S - .5; c = uv[f[t, 2]] * S - .5; den = (b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1])
        if abs(den) < 1e-12: continue
        for y in range(max(0, int(min(a[1], b[1], c[1])) - 1), min(S, int(max(a[1], b[1], c[1])) + 3)):
            for x in range(max(0, int(min(a[0], b[0], c[0])) - 1), min(S, int(max(a[0], b[0], c[0])) + 3)):
                w1 = ((x - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (y - a[1])) / den; w2 = ((b[0] - a[0]) * (y - a[1]) - (x - a[0]) * (b[1] - a[1])) / den; w0 = 1 - w1 - w2; m = min(w0, w1, w2)
                if m > -.001 or (F[y, x] < 0 and m > -.6 and m * abs(den) ** .5 > -1.2): F[y, x] = t; B[y, x, 0] = w0; B[y, x, 1] = w1; B[y, x, 2] = w2
def bake(pr, cor, v, f, n, uv, S):
    """cor(X, N, parte, ao) -> (albedo linear, rugosidade, metal). Relevo no mesmo quadro tangente que o three calcula por derivada."""
    F = np.full((S, S), -1, np.int32); B = np.zeros((S, S, 3)); raster(uv, f, S, F, B); ok = F >= 0; t = F[ok]; b = np.clip(B[ok], 0, 1); b /= b.sum(1, keepdims=True); g = f[t]
    P = (v[g] * b[..., None]).sum(1); N = (n[g] * b[..., None]).sum(1); N /= np.maximum(np.linalg.norm(N, axis=1, keepdims=True), 1e-9); X = P.copy(); lim = .016
    for _ in range(6): X -= N * np.clip(pr.ev(X)[0], -.006, .006)[:, None] * .85
    d = np.abs(pr.ev(X)[0]); far = (d > .0015) | (np.linalg.norm(X - P, axis=1) > lim); X[far] = project(pr, P[far], 5, lim=.03) if far.any() else X[far]
    D = pr.grad(X, .0007, 2); D[(D * N).sum(1) < .15] = N[(D * N).sum(1) < .15]; _, M = pr.ev(X, 1); A = ao(pr, X, D); al, ro, me = cor(X, D, M, A)
    e1, e2 = v[g[:, 1]] - v[g[:, 0]], v[g[:, 2]] - v[g[:, 0]]; u1, u2 = uv[g[:, 1]] - uv[g[:, 0]], uv[g[:, 2]] - uv[g[:, 0]]; q1, q0 = np.cross(e2, N), np.cross(N, e1)
    T_ = q1 * u1[:, :1] + q0 * u2[:, :1]; Bt = q1 * u1[:, 1:] + q0 * u2[:, 1:]; L = np.sqrt(np.maximum((T_ ** 2).sum(1), (Bt ** 2).sum(1)))[:, None]; T_ /= np.maximum(L, 1e-15); Bt /= np.maximum(L, 1e-15)
    tt, tb, bb = (T_ * T_).sum(1), (T_ * Bt).sum(1), (Bt * Bt).sum(1); dt, db = (D * T_).sum(1), (D * Bt).sum(1); de = np.maximum(tt * bb - tb * tb, 1e-6); x = (dt * bb - db * tb) / de; y = (db * tt - dt * tb) / de; z = np.maximum((D * N).sum(1), .05); q = np.stack([x, y, z], 1); q[:, :2] = np.clip(q[:, :2], -2.5, 2.5); q /= np.linalg.norm(q, axis=1, keepdims=True)
    q = np.where(np.isfinite(q).all(1)[:, None], q, [0, 0, 1.]); im = [np.zeros((S, S, 3)) for _ in range(3)]; im[0][ok] = np.nan_to_num(np.clip(al, 0, 1)); im[1][ok] = q * .5 + .5; im[2][ok] = np.stack([A, ro, me], 1); ix = ndimage.distance_transform_edt(~ok, return_distances=False, return_indices=True)
    im = [i[ix[0], ix[1]] for i in im]; a = im[0]; im[0] = np.where(a < .0031308, a * 12.92, 1.055 * np.maximum(a, 1e-9) ** (1 / 2.4) - .055); return [(np.clip(i, 0, 1) * 255 + .5).astype(np.uint8) for i in im], ok.mean()

# ---------------------------------------------------------------- pesos
RAIO = dict(Neck=.055, Head=.09, Shoulder=.055, Arm=.05, ForeArm=.04, Hand=.04, UpLeg=.085, Leg=.055, Foot=.05, ToeBase=.04)
RIG_TRONCO = {'colete', 'bolsa', 'radio', 'mochila', 'rolo', 'cruz', 'plastico', 'carregador', 'cinto', 'metal', 'tranca', 'rabo', 'lenco'}
RIG_CAB = {'olho', 'cabelo', 'crespo', 'ouro', 'lente', 'sobr', 'barba', 'raspado', 'capacete', 'bone', 'bigode', 'EQUIPE_TRAS'}
def seg(X, a, b): u = b - a; t = np.clip(((X - a) @ u) / u.dot(u), 0, 1); return np.linalg.norm(X - a - t[:, None] * u, axis=1), t
def pesos(X, part, J, names, f=None):
    nb = [b for b in names if b != 'HeadTop_End']; ix = {b: i for i, b in enumerate(names)}; W = np.zeros((len(X), len(names))); end = dict(Neck='Head', Head='HeadTop_End')
    for s in ('Left', 'Right'): end.update({s + 'Shoulder': s + 'Arm', s + 'Arm': s + 'ForeArm', s + 'ForeArm': s + 'Hand', s + 'UpLeg': s + 'Leg', s + 'Leg': s + 'Foot', s + 'Foot': s + 'ToeBase'})
    z = X[:, 2]; tz = [J['Hips'][2] + .02, J['Spine'][2] + .02, J['Spine1'][2] + .02, J['Spine2'][2] + .03]; tn = ['Hips', 'Spine', 'Spine1', 'Spine2']; T = np.stack([np.interp(z, tz, np.eye(4)[i]) for i in range(4)], 1)
    m = lambda d, r: (np.maximum(d - r, 0) + .010) ** -4.
    D = np.zeros((len(X), len(names)))
    for b in nb:
        if b in tn: continue
        r = RAIO[b.replace('Left', '').replace('Right', '')]; a = J[b]
        if b in end: e = J[end[b]]
        elif 'Hand' in b: e = a + (a - J[b.replace('Hand', 'ForeArm')]) / np.linalg.norm(a - J[b.replace('Hand', 'ForeArm')]) * .10
        else: e = a + np.array([0, -.06, 0])
        w = m(seg(X, a, e)[0], r)
        if b[0] == 'L': w = w * np.clip(.5 + X[:, 0] / .03, 0, 1)
        if b[0] == 'R': w = w * np.clip(.5 - X[:, 0] / .03, 0, 1)
        D[:, ix[b]] = w
    dt = seg(X, J['Hips'] + np.array([0, 0, -.03]), J['Spine2'] + np.array([0, 0, .06]))[0]; to = m(dt, .125)
    for i, b in enumerate(tn): D[:, ix[b]] = to * T[:, i]
    W = D; pz = J['Neck'][2]; isp = lambda S_: np.isin(part, list(S_)); clear = lambda q: W.__setitem__(q, 0)
    q = isp(RIG_TRONCO) & (z > J['UpLeg' if 'UpLeg' in J else 'LeftUpLeg'][2] + .03) & (z < pz + .04) | isp({'mochila', 'colete', 'rabo', 'tranca'}) & (z < pz + .06); W[q] = 0
    for i, b in enumerate(tn): W[q, ix[b]] = T[q, i]
    q = isp({'radio', 'plastico'}) & (np.abs(X[:, 0]) < .2) & (X[:, 1] > .1) & (z > 1.0); W[q] = 0; W[q, ix['Spine2']] = 1
    q = isp(RIG_CAB) | (isp({'plastico', 'cinto', 'tranca', 'rabo'}) & (z > pz + .06)); W[q] = 0; W[q, ix['Head']] = 1
    q = isp({'pele'}) & (z > pz - .06) & (np.abs(X[:, 0]) < .12); W[q] = 0; h = np.clip((z[q] - (J['Head'][2] - .015)) / .06, 0, 1); n0 = np.clip((z[q] - (pz - .03)) / .06, 0, 1); W[q, ix['Head']] = h; W[q, ix['Neck']] = (1 - h) * n0; W[q, ix['Spine2']] = (1 - h) * (1 - n0)
    for s in ('Left', 'Right'):
        q = isp({'luva', 'protetor'}) & ((X[:, 0] > 0) == (s == 'Left')); w_, fa = J[s + 'Hand'], J[s + 'ForeArm']; u = (w_ - fa) / np.linalg.norm(w_ - fa); t = np.clip(((X[q] - w_) @ u + .045) / .06, 0, 1); W[q] = 0; W[q, ix[s + 'Hand']] = t; W[q, ix[s + 'ForeArm']] = 1 - t
        q = isp({'bota', 'sola', 'cadarco'}) & ((X[:, 0] > 0) == (s == 'Left')); A = J[s + 'Foot']; t = np.clip((z[q] - (A[2] + .005)) / .07, 0, 1); W[q] = 0; toe = np.clip((J[s + 'ToeBase'][1] + .030 - X[q, 1]) / .05, 0, 1); W[q, ix[s + 'Leg']] = t; W[q, ix[s + 'Foot']] = (1 - t) * (1 - toe); W[q, ix[s + 'ToeBase']] = (1 - t) * toe
    W /= np.maximum(W.sum(1, keepdims=True), 1e-20)
    if f is not None:       # suaviza só o tecido e a pele
        so = isp({'camisa', 'calca', 'pele', 'EQUIPE'}) & ~((z > pz - .06) & isp({'pele'})); e = np.concatenate([f[:, [0, 1]], f[:, [1, 2]], f[:, [2, 0]]]); e = np.concatenate([e, e[:, ::-1]]); c = np.bincount(e[:, 0], minlength=len(X))[:, None]
        for _ in range(3): Q = np.zeros_like(W); np.add.at(Q, e[:, 0], W[e[:, 1]]); W = np.where(so[:, None], .5 * W + .5 * Q / np.maximum(c, 1), W)
    o = np.argsort(-W, 1)[:, :4]; w = np.take_along_axis(W, o, 1); w[w < .02] = 0; w /= w.sum(1, keepdims=True); q = np.round(w * 255).astype(int); q[:, 0] += 255 - q.sum(1); return o.astype(np.uint8), q.astype(np.uint8)
