"""gera fardas alternativas trocando só o tecido da textura do corpo (pele, bota, luva e metal não mudam).
uso: python3 fardas.py <pos.npy> <id>   pos.npy = posição 3D de cada ponto da textura (1024×1024×3)"""
import sys, numpy as np
from PIL import Image
from scipy import ndimage as nd
P = 'assets/chars/tex/'; pos, ID = np.load(sys.argv[1]), sys.argv[2]; S = 1024
lin = lambda c: np.where(c < .04045, c / 12.92, ((c + .055) / 1.055) ** 2.4); srgb = lambda c: np.where(c < .0031308, c * 12.92, 1.055 * np.clip(c, 1e-9, None) ** (1 / 2.4) - .055)
H = lambda h: lin(np.array([(h >> 16) & 255, (h >> 8) & 255, h & 255]) / 255.)
falta = ~np.isfinite(pos[..., 0]); ix = nd.distance_transform_edt(falta, return_distances=False, return_indices=True); X = pos[tuple(ix)].reshape(-1, 3).astype(np.float64)
A = lin(np.asarray(Image.open(f'{P}{ID}_a.webp').convert('RGB')) / 255.); R = np.asarray(Image.open(f'{P}{ID}_r.webp').convert('RGB').resize((S, S))) / 255.
def ruido(Y, s):
    i = np.floor(Y).astype(np.int64); f = Y - i; f = f * f * (3 - 2 * f); o = 0
    for a in (0, 1):
        for b in (0, 1):
            for c in (0, 1):
                k = (i[:, 0] + a) * 73856093 ^ (i[:, 1] + b) * 19349663 ^ (i[:, 2] + c) * 83492791 ^ s * 2654435761; k = (k ^ (k >> 13)) * 1274126177; h = ((k ^ (k >> 16)) & 0xffff) / 65535.
                o = o + h * (f[:, 0] if a else 1 - f[:, 0]) * (f[:, 1] if b else 1 - f[:, 1]) * (f[:, 2] if c else 1 - f[:, 2])
    return o
fbm = lambda Y, s: (ruido(Y, s) + .5 * ruido(Y * 2.1 + 7, s + 1) + .25 * ruido(Y * 4.3 + 3, s + 2)) / 1.75
# o que é tecido: áspero, sem metal, sem cor de pele, luva ou bota; o que é colete: verde mais claro no tronco
L = A.sum(2); cr = A[..., 0] / (L + 1e-6); cb = A[..., 2] / (L + 1e-6); pele = (cr > .47) & (A[..., 0] > .22); azul = (cb > .30) & (R[..., 1] < .84); pele &= X[:, 1].reshape(S, S) > .95
tec = (R[..., 1] > .80) & (R[..., 2] < .3) & ~pele & ~azul
rg = nd.uniform_filter(np.log((A[..., 0] + 1e-4) / (A[..., 1] + 1e-4)), 5); rb = nd.uniform_filter(np.log((A[..., 2] + 1e-4) / (A[..., 1] + 1e-4)), 5); y = X[:, 1].reshape(S, S)
AF = {'albuquerque': 1.8, 'tanque': 1.86, 'rainha': 1.72, 'nordica': 1.80, 'morena': 1.76, 'vareta': 1.95, 'bigode': 1.72}[ID] / 1.8
col = tec & (np.exp(rg) > .755) & (np.exp(rg) < .93) & (np.exp(rb) > .425) & (y > .97 * AF) & (np.abs(X[:, 0].reshape(S, S)) < .205 * AF)
col = nd.median_filter(col.astype(np.uint8), 15) > 0; col &= tec; cabeca = (y > (1.475 if ID == 'tanque' else 1.50) * AF) & (np.abs(X[:, 0].reshape(S, S)) < (.13 if ID in ('albuquerque', 'tanque') else .115))
far = tec & ~col & ~cabeca & ~((y < .26 * AF) & (R[..., 1] < .86))
far = nd.median_filter(far.astype(np.uint8), 5) > 0
luz = np.clip(.66 + .5 * R[..., 0], .5, 1.16)[..., None]; fino = (ruido(X * 95, 5) * .22 + .89).reshape(S, S, 1); grande = (fbm(X * 6, 40) * .5 + .75).reshape(S, S, 1)
def rajado(X):
    W = X + .05 * np.stack([ruido(X * 9, 61), ruido(X * 9, 62), ruido(X * 9, 63)], 1); o = np.tile(H(0x4b5239), (len(X), 1)); o[fbm(W * [6.5, 5, 6.5], 11) > .53] = H(0x5b4238); o[fbm(W * [8, 6, 8], 23) > .60] = H(0x34412c); o[fbm(W * [11, 9, 11], 31) > .665] = H(0x24271e)
    d = np.stack([X[:, 0] * .55 + X[:, 1] * .83, X[:, 0] * .83 - X[:, 1] * .55, X[:, 2]], 1); fio = ruido(d * [15, 170, 60], 47)
    o[(fbm(d * [7, 13, 9], 53) > .625) & (fio > .5)] = H(0x8f8970); o[(fbm(d * [7, 13, 9], 71) > .635) & (fio < .5)] = H(0x20231b); return o
def digital(X):
    q = np.floor(X / .0125) * .0125; t = np.floor(X / .025) * .025; o = np.tile(H(0x55603f), (len(X), 1)); o[fbm(q * 9, 12) + .08 * ruido(q * 80, 3) > .56] = H(0x37432c); o[fbm(q * 10, 25) + .1 * ruido(q * 80, 4) > .62] = H(0x6b5a3f); o[fbm(t * 13, 37) + .1 * ruido(q * 80, 6) > .68] = H(0x1f241b); o[fbm(q * 12, 49) > .665] = H(0x9a9a76); return o
liso = lambda h: (lambda X: np.tile(H(h), (len(X), 1)))
F = {'rajada': (rajado, 0x474e36), 'verde': (liso(0x505a3c), 0x3a412b), 'noturna': (liso(0x1d1f21), 0x141517), 'digital': (digital, 0x4a5138)}
for n, (f, cv) in F.items():
    B = A.copy(); T = f(X).reshape(S, S, 3) * luz * fino * grande; V = H(cv) * luz * fino * grande
    B = np.where(far[..., None], T, B); B = np.where(col[..., None], V, B); im = Image.fromarray((np.clip(srgb(np.clip(B, 0, 1)), 0, 1) * 255 + .5).astype(np.uint8))
    im.save(f'{P}{ID}.{n}_a.webp', quality=84, method=5); im.resize((512, 512), 1).save(f'{P}{ID}.{n}_a_m.webp', quality=80, method=5)
Image.fromarray(np.stack([far * 255, col * 255, tec * 90], 2).astype(np.uint8)).save('/tmp/w/masc.png')
print(ID, far.mean(), col.mean())
