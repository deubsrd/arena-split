"""Ferramentas comuns do gerador de texturas (tudo periodico)."""
import ctypes, os, subprocess, numpy as np, cv2
AQUI = os.path.dirname(os.path.abspath(__file__))
_so = '/tmp/arena_nucleo.so'
if not os.path.exists(_so) or os.path.getmtime(_so) < os.path.getmtime(AQUI + '/nucleo.c'):
    subprocess.check_call(['gcc', '-O3', '-march=native', '-ffast-math', '-shared', '-fPIC', '-o', _so, AQUI + '/nucleo.c', '-lm'])
C = ctypes.CDLL(_so)
F = np.float32
S = 2048  # resolucao de trabalho; a saida e reduzida
_p = lambda a: a.ctypes.data_as(ctypes.c_void_p) if a is not None else None
_f = ctypes.c_float
def vazio(v=0.): return np.full((S, S), v, F)
def ruido(fx, oct=5, seed=1, ganho=.5, fy=None, tipo=0):
    """media 0 e desvio 1"""
    o = vazio(); C.fbm(_p(o), S, S, int(fx), int(fy or fx), oct, _f(ganho), seed, tipo)
    return (o - o.mean()) / (o.std() + 1e-9)
def celulas(cx, cy=None, jit=1., seed=1, wx=None, wy=None):
    a, b, c, i = vazio(), vazio(), vazio(), np.zeros((S, S), np.int32)
    C.celulas(_p(a), _p(b), _p(c), _p(i), S, S, cx, cy or cx, _f(jit), seed, _p(wx), _p(wy)); return a, b, c, i
def carimbos(P, seed=1, z0=-1e6):
    z, i, u, v = vazio(z0), np.full((S, S), -1, np.int32), vazio(), vazio()
    P = np.ascontiguousarray(P, F); C.carimbos(_p(z), _p(i), _p(u), _p(v), S, S, _p(P), len(P), seed); return z, i, u, v
def monta(n, **k):
    """colunas do carimbo por nome"""
    nomes = 'x y ang L B z incL incT curva domo forma irreg'.split(); P = np.zeros((n, 12), F)
    for a, b in k.items(): P[:, nomes.index(a)] = b
    return P
def riscos(rng, n, L, B, ang=None, desv=np.pi, curva=.2, alfa=(.2, 1), falha=.3, seed=1, pts=None):
    P = np.zeros((n, 8), F); P[:, :2] = rng.random((n, 2)) * S if pts is None else pts
    P[:, 2] = (ang if ang is not None else 0) + rng.normal(0, desv, n) if ang is not None else rng.random(n) * 2 * np.pi
    P[:, 3] = np.exp(rng.uniform(np.log(L[0]), np.log(L[1]), n)); P[:, 4] = rng.uniform(*B, n); P[:, 5] = rng.normal(0, curva, n)
    P[:, 6] = rng.uniform(*alfa, n) ** 1.5; P[:, 7] = falha
    o = vazio(); C.riscos(_p(o), S, S, _p(P), n, seed); return o
def escorre(m, perda):
    o = vazio(); m = np.ascontiguousarray(m, F); perda = np.ascontiguousarray(perda, F); C.escorre(_p(o), _p(m), S, S, _p(perda)); return o
def oclusao(h_px, raio=48, dirs=12):
    h = np.ascontiguousarray(h_px, F); o = np.zeros_like(h); C.oclusao(_p(o), _p(h), h.shape[1], h.shape[0], dirs, raio); return o
def ss(a, b, x): t = np.clip((x - a) / (b - a), 0, 1); return (t * t * (3 - 2 * t)).astype(F)
def mix(a, b, t):
    if np.ndim(a) == 3 or np.ndim(b) == 3 or (np.ndim(a) == 1) or (np.ndim(b) == 1): t = t[..., None] if np.ndim(t) == 2 else t
    return a * (1 - t) + b * t
def cor(*c): return np.array(c, F) / 255
def pinta(c): return np.broadcast_to(np.asarray(c, F), (S, S, 3)).copy()
def borra(a, s):
    p = int(min(S // 2, s * 3 + 2)); return cv2.GaussianBlur(cv2.copyMakeBorder(a, p, p, p, p, cv2.BORDER_WRAP), (0, 0), s)[p:-p, p:-p] if s < 60 else _borrafft(a, s)
def _borrafft(a, s):
    fx = np.fft.fftfreq(S)[:, None] ** 2 + np.fft.rfftfreq(S)[None] ** 2; return np.fft.irfft2(np.fft.rfft2(a) * np.exp(-2 * np.pi ** 2 * s * s * fx), s=(S, S)).astype(F)
YY, XX = np.mgrid[0:S, 0:S].astype(F)
def torce(a, dx, dy, inter=cv2.INTER_LINEAR): return cv2.remap(a, (XX + dx).astype(F), (YY + dy).astype(F), inter, borderMode=cv2.BORDER_WRAP)
def sorteio(idm, seed, n=None):
    """um numero 0..1 por identidade"""
    n = n or int(idm.max()) + 2; t = np.random.default_rng(seed).random(n).astype(F); return t[idm % n]
def rachas(rng, n, passos, passo=14, larg=(1., 2.2), ramo=.05, giro=.35):
    """rachaduras por passeio aleatorio, com ramos; devolve mascara 0..1"""
    seg = []
    def anda(x, y, a, k, w):
        a0 = a
        while k > 0:
            a = a + rng.normal(0, giro); a += (a0 - a) * .18; l = passo * rng.uniform(.5, 1.4); nx, ny = x + l * np.cos(a), y + l * np.sin(a)
            seg.append((x, y, nx, ny, w * rng.uniform(.6, 1.25))); x, y = nx, ny; k -= 1; w = max(.45, w * .993)
            if rng.random() < ramo and k > 6: anda(x, y, a + rng.choice([-1, 1]) * rng.uniform(.5, 1.2), int(k * rng.uniform(.2, .6)), w * .7)
    for _ in range(n): anda(rng.random() * S, rng.random() * S, rng.random() * 6.28, int(rng.integers(*passos)), rng.uniform(*larg))
    P = np.zeros((len(seg), 8), F)
    for i, (x, y, u, v, w) in enumerate(seg): P[i] = ((x + u) / 2, (y + v) / 2, np.arctan2(v - y, u - x), np.hypot(u - x, v - y) / 2 * 1.15 + .5, w, 0, 1, 0)
    o = vazio(); C.riscos(_p(o), S, S, _p(P), len(P), 1); return o
def linear(c): return np.where(c <= .04045, c / 12.92, ((np.maximum(c, 0) + .055) / 1.055) ** 2.4).astype(F)
def srgb(c): c = np.clip(c, 0, 1); return np.where(c <= .0031308, c * 12.92, 1.055 * c ** (1 / 2.4) - .055).astype(F)
def normal(h_m, metros, forca=1.):
    """h em metros, imagem quadrada; convencao OpenGL (verde para cima), v = 1 no topo da imagem"""
    n = h_m.shape[0]; d = metros / n
    hx = (np.roll(h_m, -1, 1) - np.roll(h_m, 1, 1)) / (2 * d); hy = (np.roll(h_m, -1, 0) - np.roll(h_m, 1, 0)) / (2 * d)
    v = np.stack([-hx * forca, hy * forca, np.ones_like(hx)], -1); return v / np.linalg.norm(v, axis=-1, keepdims=True)
