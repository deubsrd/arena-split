"""Arena Split v16 — motor de campo de distância (SDF) dos personagens.
Cada corpo é um programa de formas (elipsoide, cone redondo, caixa macia...) unidas com transição suave. Daqui saem:
a malha (cubos marchantes), a cor, o relevo e a oclusão. Eixos: x = esquerda do personagem, -y = frente, z = cima. Metros."""
import numpy as np, math
from numba import njit, prange

ELL, CONE, BOX, TOR, PLANE, SMIN, SMAX, OFF, STORE, LOAD, EMIT, NEG, SKIP, CYL, SHELL = range(15)
NP = 18

# ---------------------------------------------------------------- expressões
class E:
    def __init__(s, ops, r=None): s.ops = ops
def _v(*a): return np.array(a, float)
def rot(rx=0, ry=0, rz=0):
    a, b, c = (math.radians(t) for t in (rx, ry, rz))
    X = np.array([[1, 0, 0], [0, math.cos(a), -math.sin(a)], [0, math.sin(a), math.cos(a)]])
    Y = np.array([[math.cos(b), 0, math.sin(b)], [0, 1, 0], [-math.sin(b), 0, math.cos(b)]])
    Z = np.array([[math.cos(c), -math.sin(c), 0], [math.sin(c), math.cos(c), 0], [0, 0, 1]])
    return Z @ Y @ X
def _p(*xs):
    o = []
    for x in xs: o += list(np.ravel(x)) if np.ndim(x) else [float(x)]
    return o + [0.] * (NP - len(o))
I3 = np.eye(3)
def ell(c, r, R=I3): return E([(ELL, _p(c, r, np.asarray(R).T))])
def sph(c, r): return ell(c, (r, r, r))
def cone(a, b, r1, r2=None, sq=(1, 0, 0), s=1.):
    """cone redondo de a até b; s < 1 achata na direção sq"""
    q = np.asarray(sq, float); q = q / np.linalg.norm(q)
    return E([(CONE, _p(a, b, r1, r1 if r2 is None else r2, q, s))])
def box(c, h, r=.005, R=I3): return E([(BOX, _p(c, h, np.asarray(R).T, r))])
def tor(c, Rm, r, R=I3, sy=1.): return E([(TOR, _p(c, Rm, r, np.asarray(R).T, sy))])
def cyl(a, b, r, rd=.004): return E([(CYL, _p(a, b, r, rd))])
def plane(n, d):
    """meio-espaço dot(p,n) < d"""
    n = np.asarray(n, float); l = np.linalg.norm(n); return E([(PLANE, _p(n / l, d / l))])
def pl(n, pt): return plane(n, float(np.dot(np.asarray(n, float), pt)))
def _bin(op, k, xs):
    o = list(xs[0].ops)
    for x in xs[1:]: o += x.ops + [(op, _p(k))]
    return E(o)
def U(k, *xs): return _bin(SMIN, k, xs)
def I(k, *xs): return _bin(SMAX, k, xs)
def neg(a): return E(a.ops + [(NEG, _p(0))])
def S(k, a, *bs):
    for b in bs: a = E(a.ops + b.ops + [(NEG, _p(0)), (SMAX, _p(k))])
    return a
def O(t, a): return E(a.ops + [(OFF, _p(t))])
def shell(t, a): return E(a.ops + [(SHELL, _p(t))])
def slab(z0, z1): return I(0, plane((0, 0, 1), z1), plane((0, 0, -1), -z0))
def near(c, r, a):
    """fora da esfera (c, r) devolve só a distância até ela: acelera peças pequenas"""
    return E([(SKIP, _p(c, r, len(a.ops)))] + a.ops)

class Prog:
    def __init__(s): s.ops = []; s.reg = {}; s.folds = []; s.seams = []; s.parts = {}; s.order = []
    def let(s, name, e):
        i = s.reg.setdefault(name, len(s.reg)); s.ops += e.ops + [(STORE, _p(i))]; return E([(LOAD, _p(i))])
    def ref(s, name): return E([(LOAD, _p(s.reg[name]))])
    def part(s, name, **kw):
        if name not in s.parts: s.parts[name] = dict(id=len(s.parts), cloth=0., noise=0., nf=60., molle=0., weave=0.); s.order.append(name)
        s.parts[name].update(kw); return s.parts[name]['id']
    def emit(s, name, e, bound=None):
        i = s.part(name)
        if bound: e = near(bound[0], bound[1], e)
        s.ops += e.ops + [(EMIT, _p(i))]
    def fold(s, c, axis, r, amp, freq, warp=1.2):
        a = np.asarray(axis, float); a = a / np.linalg.norm(a); s.folds.append(list(c) + list(a) + [r, amp, freq, warp])
    def seam(s, part, n, pt, bn=(0, 0, 0), bd=1., w=.004, amp=.0011):
        n = np.asarray(n, float); n = n / np.linalg.norm(n)
        s.seams.append([s.part(part)] + list(n) + [float(np.dot(n, pt))] + list(bn) + [bd, w, amp])
    def done(s):
        s.C = np.array([o for o, _ in s.ops], np.int32); s.P = np.array([p for _, p in s.ops], np.float64)
        s.F = np.array(s.folds, np.float64).reshape(-1, 10); s.Q = np.array(s.seams, np.float64).reshape(-1, 11)
        s.T = np.array([[s.parts[n][k] for k in ('cloth', 'noise', 'nf', 'molle', 'weave')] for n in s.order], np.float64)
        return s
    def ev(s, X, level=1):
        """level 0 = liso, 1 = com dobras, 2 = com costura e trama (só para o relevo)"""
        X = np.ascontiguousarray(X, np.float64); d = np.empty(len(X)); m = np.empty(len(X), np.int32)
        _ev(s.C, s.P, s.F, s.Q, s.T, X, level, d, m); return d, m
    def grad(s, X, h=.0006, level=1):
        k = np.array([[1, -1, -1], [-1, -1, 1], [-1, 1, -1], [1, 1, 1]], float); g = np.zeros_like(X)
        for t in k: g += t * s.ev(X + t * h, level)[0][:, None]
        return g / np.maximum(1e-12, np.linalg.norm(g, axis=1, keepdims=True))

# ---------------------------------------------------------------- ruído
@njit(fastmath=True, inline='always')
def _h(i, j, k):
    n = (i * 374761393 + j * 668265263 + k * 1274126177) & 0xffffffff
    n = ((n ^ (n >> 13)) * 1274126177) & 0xffffffff
    return ((n ^ (n >> 16)) & 0xffff) / 65535.
@njit(fastmath=True)
def noise1(x, y, z):
    i = math.floor(x); j = math.floor(y); k = math.floor(z); u = x - i; v = y - j; w = z - k; i = int(i); j = int(j); k = int(k)
    u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v); w = w * w * (3 - 2 * w)
    a = (_h(i, j, k) * (1 - u) + _h(i + 1, j, k) * u) * (1 - v) + (_h(i, j + 1, k) * (1 - u) + _h(i + 1, j + 1, k) * u) * v
    b = (_h(i, j, k + 1) * (1 - u) + _h(i + 1, j, k + 1) * u) * (1 - v) + (_h(i, j + 1, k + 1) * (1 - u) + _h(i + 1, j + 1, k + 1) * u) * v
    return a * (1 - w) + b * w
@njit(parallel=True, fastmath=True)
def noise(X, f, seed=0., oct=1):
    o = np.empty(len(X))
    for i in prange(len(X)):
        a = 0.; g = 1.; t = 0.; q = f
        for _ in range(oct): a += g * noise1(X[i, 0] * q + seed, X[i, 1] * q + seed * 1.7, X[i, 2] * q - seed); t += g; g *= .5; q *= 2.03
        o[i] = a / t
    return o

# ---------------------------------------------------------------- avaliador
@njit(fastmath=True, inline='always')
def _smin(a, b, k):
    if k <= 0: return min(a, b)
    h = max(k - abs(a - b), 0.) / k; return min(a, b) - h * h * k * .25
@njit(fastmath=True)
def _one(C, P, F, Q, T, x, y, z, level):
    st = np.empty(24); reg = np.empty(48); sp = 0; best = 1e9; bm = 0; i = 0; n = len(C); fd = -1e9
    while i < n:
        c = C[i]; p = P[i]
        if c == ELL:
            a = x - p[0]; b = y - p[1]; d = z - p[2]; u = p[6] * a + p[7] * b + p[8] * d; v = p[9] * a + p[10] * b + p[11] * d; w = p[12] * a + p[13] * b + p[14] * d
            k0 = math.sqrt((u / p[3]) ** 2 + (v / p[4]) ** 2 + (w / p[5]) ** 2); k1 = math.sqrt((u / p[3] ** 2) ** 2 + (v / p[4] ** 2) ** 2 + (w / p[5] ** 2) ** 2)
            st[sp] = k0 * (k0 - 1.) / k1 if k1 > 1e-9 else -min(p[3], p[4], p[5]); sp += 1
        elif c == CONE:
            a = x - p[0]; b = y - p[1]; d = z - p[2]; s = p[11]
            if s != 1.: q = (a * p[8] + b * p[9] + d * p[10]) * (1. / s - 1.); a += q * p[8]; b += q * p[9]; d += q * p[10]
            ba0 = p[3] - p[0]; ba1 = p[4] - p[1]; ba2 = p[5] - p[2]; L2 = ba0 * ba0 + ba1 * ba1 + ba2 * ba2; t = (a * ba0 + b * ba1 + d * ba2) / L2; rr = p[6] - p[7]
            L = math.sqrt(L2); h2 = max(0., a * a + b * b + d * d - t * t * L2); q = math.sqrt(h2); yy = t * L
            sn = rr / L if L > abs(rr) else .999 * (1 if rr > 0 else -1); cs = math.sqrt(1 - sn * sn); kk = yy * cs - q * sn      # projeção no lado do cone
            if kk < 0: v = math.sqrt(h2 + yy * yy) - p[6]
            elif kk > L * cs: v = math.sqrt(h2 + (yy - L) ** 2) - p[7]
            else: v = q * cs + yy * sn - p[6]
            st[sp] = v * min(1., s); sp += 1
        elif c == BOX:
            a = x - p[0]; b = y - p[1]; d = z - p[2]; r = p[15]
            u = abs(p[6] * a + p[7] * b + p[8] * d) - p[3] + r; v = abs(p[9] * a + p[10] * b + p[11] * d) - p[4] + r; w = abs(p[12] * a + p[13] * b + p[14] * d) - p[5] + r
            st[sp] = math.sqrt(max(u, 0.) ** 2 + max(v, 0.) ** 2 + max(w, 0.) ** 2) + min(max(u, v, w), 0.) - r; sp += 1
        elif c == TOR:
            a = x - p[0]; b = y - p[1]; d = z - p[2]; u = p[5] * a + p[6] * b + p[7] * d; v = (p[8] * a + p[9] * b + p[10] * d) / p[14]; w = p[11] * a + p[12] * b + p[13] * d
            st[sp] = (math.sqrt((math.sqrt(u * u + v * v) - p[3]) ** 2 + w * w) - p[4]) * min(1., p[14]); sp += 1
        elif c == CYL:
            ba0 = p[3] - p[0]; ba1 = p[4] - p[1]; ba2 = p[5] - p[2]; L = math.sqrt(ba0 * ba0 + ba1 * ba1 + ba2 * ba2); a = x - p[0]; b = y - p[1]; d = z - p[2]
            t = (a * ba0 + b * ba1 + d * ba2) / L; q = math.sqrt(max(0., a * a + b * b + d * d - t * t)); u = q - p[6] + p[7]; v = abs(t - L * .5) - L * .5 + p[7]
            st[sp] = math.sqrt(max(u, 0.) ** 2 + max(v, 0.) ** 2) + min(max(u, v), 0.) - p[7]; sp += 1
        elif c == PLANE: st[sp] = x * p[0] + y * p[1] + z * p[2] - p[3]; sp += 1
        elif c == SMIN: sp -= 1; st[sp - 1] = _smin(st[sp - 1], st[sp], p[0])
        elif c == SMAX: sp -= 1; st[sp - 1] = -_smin(-st[sp - 1], -st[sp], p[0])
        elif c == OFF: st[sp - 1] -= p[0]
        elif c == NEG: st[sp - 1] = -st[sp - 1]
        elif c == SHELL: st[sp - 1] = abs(st[sp - 1]) - p[0]
        elif c == STORE: sp -= 1; reg[int(p[0])] = st[sp]
        elif c == LOAD: st[sp] = reg[int(p[0])]; sp += 1
        elif c == SKIP:
            q = math.sqrt((x - p[0]) ** 2 + (y - p[1]) ** 2 + (z - p[2]) ** 2) - p[3]
            if q > .012: st[sp] = q; sp += 1; i += int(p[4])
        elif c == EMIT:
            sp -= 1; d = st[sp]; m = int(p[0]); t = T[m]
            if level > 0 and d < .03 and d < best + .012:
                if t[0] > 0:
                    if fd < -1e8:                       # campo de dobras: o mesmo para todos os tecidos
                        fd = 0.
                        for f in range(len(F)):
                            g = F[f]; a = x - g[0]; b = y - g[1]; e = z - g[2]; q = (a * a + b * b + e * e) / (g[6] * g[6])
                            if q < 5.:
                                al = a * g[3] + b * g[4] + e * g[5]; w = math.exp(-q)
                                nz = noise1(x * 13. + f, y * 13., z * 13.) - .5; n2 = noise1(x * 7. - f, y * 7. + 3., z * 7.)
                                ph = al * g[8] * 3.14159 + nz * g[9] * 6.; s_ = abs(math.sin(ph)); fd += g[7] * w * (s_ ** .8 - .55) * (.35 + 1.3 * n2)
                        fd += .0045 * (noise1(x * 9., y * 9., z * 6.) - .5) + .0022 * (abs(noise1(x * 26. + 9, y * 26., z * 17.) - .5) * 2 - .4)
                    d -= fd * t[0]
                if t[1] > 0: d -= t[1] * (noise1(x * t[2], y * t[2], z * t[2]) - .5)
                if level > 1 and d < best + .004 and abs(d) < .008:
                    if t[3] > 0:                        # tiras MOLLE: faixas de 25 mm costuradas a cada 38 mm
                        w = (z / .038) % 1.; a = (math.atan2(x, -y) * .16 / .038) % 1.; q = min(1., max(0., (.33 - abs(w - .5)) * 14.))
                        d -= t[3] * q * (1. - .75 * math.exp(-((a - .5) * 9.) ** 2))
                    if t[4] > 0: d -= t[4] * (math.sin(z * 900.) * math.sin((x - y) * 900.))
                    for q_ in range(len(Q)):
                        g = Q[q_]
                        if int(g[0]) == m and x * g[5] + y * g[6] + z * g[7] < g[8]:
                            q = abs(x * g[1] + y * g[2] + z * g[3] - g[4]) / g[9]
                            if q < 4.: d += g[10] * math.exp(-q * q) - g[10] * .6 * math.exp(-(q - 1.9) ** 2)
            if d < best: best = d; bm = m
        i += 1
    return best, bm
@njit(parallel=True, fastmath=True)
def _ev(C, P, F, Q, T, X, level, D, M):
    for i in prange(len(X)): D[i], M[i] = _one(C, P, F, Q, T, X[i, 0], X[i, 1], X[i, 2], level)
@njit(parallel=True, fastmath=True)
def _grid(C, P, F, Q, T, o, h, G, B, bs):
    """preenche só os blocos perto da superfície; B = distância no centro de cada bloco"""
    nx, ny, nz = B.shape; lim = bs * h * .9 + .02
    for a in prange(nx):
        for b in range(ny):
            for c in range(nz):
                d = B[a, b, c]
                for i in range(a * bs, min(G.shape[0], (a + 1) * bs)):
                    for j in range(b * bs, min(G.shape[1], (b + 1) * bs)):
                        for k in range(c * bs, min(G.shape[2], (c + 1) * bs)):
                            G[i, j, k] = d if abs(d) > lim else _one(C, P, F, Q, T, o[0] + i * h, o[1] + j * h, o[2] + k * h, 1)[0]
def mesh(pr, lo, hi, h=.0035, bs=6):
    from skimage.measure import marching_cubes
    lo = np.array(lo, float); hi = np.array(hi, float); n = np.ceil((hi - lo) / h).astype(int) + 1; G = np.empty(n, np.float32); m = (n + bs - 1) // bs
    ax = [lo[i] + (np.arange(m[i]) * bs + (bs - 1) / 2) * h for i in range(3)]; X = np.stack(np.meshgrid(*ax, indexing='ij'), -1).reshape(-1, 3)
    B = pr.ev(X, 0)[0].reshape(m); _grid(pr.C, pr.P, pr.F, pr.Q, pr.T, lo, h, G, B, bs)
    v, f, _, _ = marching_cubes(G, 0.); v = v * h + lo
    n_ = pr.grad(v.astype(float)); a, b, c = v[f[:, 0]], v[f[:, 1]], v[f[:, 2]]
    if (np.cross(b - a, c - a) * n_[f[:, 0]]).sum() < 0: f = f[:, ::-1]
    return v.astype(np.float64), f.astype(np.int64)
def keep_big(v, f, frac=.0015):
    """tira farelos soltos"""
    from scipy.sparse import coo_matrix; from scipy.sparse.csgraph import connected_components
    e = np.concatenate([f[:, :2], f[:, 1:]]); _, lab = connected_components(coo_matrix((np.ones(len(e)), (e[:, 0], e[:, 1])), shape=(len(v),) * 2), False)
    cnt = np.bincount(lab[f[:, 0]]); f = f[cnt[lab[f[:, 0]]] > frac * len(f)]; u, inv = np.unique(f, return_inverse=True); return v[u], inv.reshape(-1, 3)

# ---------------------------------------------------------------- prévia por traçado de raio
@njit(parallel=True, fastmath=True)
def _march(C, P, F, Q, T, Ro, rd, tmax, H, M):
    for i in prange(len(Ro)):
        t = 0.; m = -1
        for _ in range(110):
            d, mm = _one(C, P, F, Q, T, Ro[i, 0] + rd[0] * t, Ro[i, 1] + rd[1] * t, Ro[i, 2] + rd[2] * t, 1)
            if d < .0006: m = mm; break
            t += d * .8
            if t > tmax: break
        H[i] = t; M[i] = m
def ao(pr, X, N, L=(.01, .03, .07, .14)):
    a = np.zeros(len(X)); w = 0
    for i, l in enumerate(L): k = .7 ** i; a += k * np.clip(pr.ev(X + N * l, 0)[0] / l, 0, 1); w += k
    return a / w
def view(pr, cor, az, c, ext, res=(300, 640), sun=(-.45, -.6, .7)):
    """foto ortográfica com sol e sombra ambiente. cor(X, N, parte) -> albedo linear"""
    a = math.radians(az); r = np.array([math.cos(a), math.sin(a), 0]); f = np.array([-math.sin(a), math.cos(a), 0]); W, Hh = res; w = ext * W / Hh
    u, v = np.meshgrid((np.arange(W) + .5) / W * 2 - 1, 1 - (np.arange(Hh) + .5) / Hh * 2); Ro = np.array(c) + u.reshape(-1, 1) * w * r + v.reshape(-1, 1) * ext * np.array([0, 0, 1]) - f * 1.2
    H = np.empty(len(Ro)); M = np.empty(len(Ro), np.int32); _march(pr.C, pr.P, pr.F, pr.Q, pr.T, Ro, f, 2.4, H, M); hit = M >= 0
    X = Ro[hit] + f * H[hit, None]; N = pr.grad(X, level=2); s = r * sun[0] + f * -sun[1] * -1 + np.array([0, 0, sun[2]]); s = r * sun[0] - f * .62 + np.array([0, 0, sun[2]]); s /= np.linalg.norm(s)
    A = cor(X, N, M[hit]); o = ao(pr, X, N); l = np.clip(N @ s, 0, 1); I_ = A * (l[:, None] * np.array([2.4, 2.25, 2.0]) + (o * (.55 + .45 * N[:, 2]))[:, None] * np.array([.75, .8, .95]))
    img = np.full((len(Ro), 3), .16); img[hit] = I_; img = 1 - np.exp(-img * 1.1); return (np.clip(img, 0, 1) ** (1 / 2.2) * 255).astype(np.uint8).reshape(Hh, W, 3)
