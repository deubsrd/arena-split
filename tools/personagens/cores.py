"""cor, rugosidade e metal de cada peça (albedo linear), com variação, sujeira, camuflagem e pintura do rosto"""
import numpy as np
from sdf import noise
def H(h): c = np.array([(h >> 16) & 255, (h >> 8) & 255, h & 255]) / 255.; return np.where(c < .04045, c / 12.92, ((c + .055) / 1.055) ** 2.4)
OLIVA, OLIVA_E, AREIA, AREIA_E, CINZA, PRETO, RANGER = 0x5c6143, 0x43492f, 0xa8946c, 0x84714e, 0x484a4b, 0x1e1f21, 0x4b5141
CAMO = dict(mata=(0x5b6142, 0x3a4229, 0x59472f, 0x23251d), arido=(0xa8956f, 0x7c6a49, 0x6a6c4b, 0x4f4130), cinza=(0x5e6062, 0x44474a, 0x707274, 0x2c2e31), br=(0x343e26, 0x4a3a24, 0x161611, 0x808868))
Q = dict(
 albuquerque=dict(pele=0xb98268, camisa='br', calca='br', colete=0x3f462e, bolsa=0x474e36, bota=0x1f1d1b, cabelo=0x2a1d15, iris=0x3b2817, labio=0x9a5c50),
   # pele, camisa, calça, colete, bolsas, bota, cabelo, olhos
 rainha=dict(pele=0x6b4630, camisa=OLIVA, calca=AREIA_E, colete=OLIVA_E, bolsa=RANGER, bota=0x4a3826, cabelo=0x17110e, iris=0x2c1a10, labio=0x6a3230),
 nordica=dict(pele=0xd9a68b, camisa='arido', calca='arido', colete=0x7d7050, bolsa=0x6d6247, bota=0x6e573b, cabelo=0xb08a4c, iris=0x5b7f96, labio=0xb06a62, capacete=0x847654),
 morena=dict(pele=0xb07c5a, camisa=OLIVA, calca=CINZA, colete=AREIA_E, bolsa=0x6f6143, bota=0x33302c, cabelo=0x15100e, iris=0x3a2415, labio=0x98524a, bone=0x8c7b58, lenco=0x7d4530),
 tanque=dict(pele=0x8a5d42, camisa=CINZA, calca='mata', colete=0x3f4430, bolsa=0x35382b, bota=0x2b2724, cabelo=0x16100d, iris=0x2e1c12, labio=0x7a4238),
 vareta=dict(pele=0xcb9778, camisa='mata', calca='mata', colete=0x4d5238, bolsa=0x565b3f, bota=0x51402c, cabelo=0x3d2a1a, iris=0x4c5a3e, labio=0xa2655a, capacete=0x4f553a, mochila=0x4a4f36),
 bigode=dict(pele=0xb98562, camisa=OLIVA, calca=OLIVA_E, colete=AREIA_E, bolsa=0x756747, bota=0x47372a, cabelo=0x2a1d15, iris=0x3b2817, labio=0x9a5c50, bone=0x4c5238, mochila=0x7f7150))
FIX = dict(sola=(0x1c1b1a, .9, 0), cadarco=(0x2b2620, .9, 0), cinto=(0x24241f, .85, 0), metal=(0x77756f, .42, .85), luva=(0x2b2c2d, .78, 0), protetor=(0x17181a, .5, 0), carregador=(0x232427, .5, .15), radio=(0x26282a, .55, 0), plastico=(0x222325, .52, 0), lente=(0x0a0c10, .1, .1), ouro=(0xc79a3c, .32, .95), rolo=(0x575c40, .95, 0), cruz=(0xb3261e, .8, 0), EQUIPE_TRAS=(0x39402c, .8, 0), couro=(0x4a3323, .6, 0))
RO = dict(pele=.55, camisa=.94, calca=.94, colete=.9, bolsa=.92, bota=.62, capacete=.78, bone=.95, lenco=.97, mochila=.93, cabelo=.62, crespo=.85, tranca=.55, rabo=.5, sobr=.8, barba=.85, bigode=.8, raspado=.62, olho=.12)
def camo(X, nome):
    c = [H(q) for q in CAMO[nome]]; o = np.tile(c[0], (len(X), 1)); Y = X * np.array([1, 1, .62]) * 1.
    for i, (f, s, t) in enumerate(((9., 11., .54), (12., 37., .57), (17., 71., .63))): n = noise(Y, f, s, 3); o = np.where((n > t)[:, None], c[i + 1], o)
    return o
def cor_de(id_, pr, J):
    q = Q[id_]; hc = np.array([0, -.005, 1.665 * J['Hips'][2] / .98]); part = np.array(pr.order); fem = id_ in ('rainha', 'nordica', 'morena')
    def cor(X, N, M, A=None):
        n = len(X); C = np.zeros((n, 3)); R = np.full(n, .8); Me = np.zeros(n); A = np.ones(n) if A is None else A; big = noise(X, 7., 3., 3)[:, None]; fino = noise(X, 90., 5., 2)[:, None]; h = X - hc
        for i, p in enumerate(part):
            m = M == i
            if not m.any(): continue
            if p in FIX and p not in q: c, R[m], Me[m] = FIX[p]; c = np.tile(H(c), (m.sum(), 1))
            else:
                b = q.get({'crespo': 'cabelo', 'tranca': 'cabelo', 'rabo': 'cabelo', 'sobr': 'cabelo', 'barba': 'cabelo', 'bigode': 'cabelo', 'raspado': 'cabelo'}.get(p, p), 0x555555); R[m] = RO.get(p, .8); c = camo(X[m], b) if isinstance(b, str) else np.tile(H(b), (m.sum(), 1))
            if p in ('camisa', 'calca', 'colete', 'bolsa', 'mochila', 'bone', 'lenco', 'rolo', 'capacete'): c = c * (.72 + .5 * big[m]) * (.80 + .4 * fino[m])
            elif p in ('bota', 'luva', 'cinto', 'carregador', 'plastico', 'protetor', 'radio'): c = c * (.70 + .6 * big[m]); R[m] = np.clip(R[m] + .25 * (fino[m, 0] - .5), .2, 1)
            if p in ('tranca', 'rabo', 'cabelo', 'crespo', 'barba', 'bigode', 'sobr'): s = noise(X[m] * np.array([1, 1, .22]), 260., 9., 1)[:, None]; c = c * (.45 + 1.1 * s) * (.35 + .65 * A[m, None])
            if p == 'raspado': c = c * .25 + H(q['pele']) * .58; c *= .85 + .3 * fino[m]
            if p == 'lenco': y = X[m]; g = ((np.abs(((y[:, 0] + y[:, 2]) * 40) % 1 - .5) < .09) | (np.abs(((y[:, 0] - y[:, 2]) * 40) % 1 - .5) < .09))[:, None]; c = np.where(g, c * .42, c)
            if p == 'olho':
                s = np.where(h[m, 0] > 0, 1, -1); d = h[m] - np.stack([s * .0315, np.full(m.sum(), -.0775), np.full(m.sum(), .008)], 1); d /= np.linalg.norm(d, axis=1, keepdims=True); a = np.arccos(np.clip(-d[:, 1], -1, 1)); c = np.tile(H(0xb3a699), (m.sum(), 1)) * (1 - .45 * np.clip((np.abs(d[:, 0]) - .3) / .6, 0, 1))[:, None]
                ir = H(q['iris']) * (.6 + 1.1 * np.clip((a - .16) / .26, 0, 1))[:, None]; c = np.where((a < .44)[:, None], ir, c); c = np.where((a < .185)[:, None], .004, c); c = np.where(((a > .385) & (a < .46))[:, None], c * .35, c); c *= (.45 + .55 * np.clip((.0125 - h[m, 2]) / .006, 0, 1))[:, None]
            if p == 'pele':
                y = h[m]; c = c * (.90 + .2 * big[m]) * (.94 + .12 * fino[m]); ax = np.abs(y[:, 0]); G = lambda cx, cy, cz, r: np.exp(-((ax - cx) ** 2 + (y[:, 1] - cy) ** 2 + (y[:, 2] - cz) ** 2) / r ** 2); face = y[:, 2] > -.16
                red = (.55 * G(.044, -.07, -.022, .026) + .5 * G(0, -.108, -.022, .014) + .5 * G(.078, .01, 0, .028)) * face; c = c * (1 + red[:, None] * np.array([.22, -.16, -.18])); c = c * (1 - (.38 * G(.031, -.085, .012, .019) * face)[:, None] * np.array([.8, 1, 1]))
                lb = np.clip(1.25 - np.sqrt((y[:, 0] / .0235) ** 2 + ((y[:, 2] + .0568) / .0105) ** 2), 0, .35) / .35 * (y[:, 1] < -.085); c = c * (1 - lb[:, None] * .75) + H(q['labio']) * lb[:, None] * .75; c = np.where((np.abs(y[:, 2] + .0566) < .0012)[:, None] & (lb > .5)[:, None], c * .35, c); R[m] = np.where(lb > .3, .42, .56 - .1 * G(0, -.1, .02, .03) * face)
                if not fem and id_ not in ('tanque', 'albuquerque'): st = np.clip((-.030 - y[:, 2]) / .02, 0, 1) * np.clip((y[:, 2] + .125) / .03, 0, 1) * np.clip((.012 - y[:, 1]) / .03, 0, 1) * (1 - lb); c = c * (1 - st[:, None] * np.array([.30, .24, .18]) * (.7 + .6 * fino[m]))
                c = c * (.55 + .45 * A[m, None]) ** np.array([.6, 1, 1.05])
            C[m] = c
        # poeira nas pernas e botas, desgaste nas quinas, encardido nas dobras
        z = X[:, 2]; tec = np.isin(part[M], ['camisa', 'calca', 'colete', 'bolsa', 'bota', 'sola', 'mochila', 'bolsa', 'cadarco']); du = np.clip((.62 - z) / .6, 0, 1) ** 1.6 * (.10 + .9 * big[:, 0]) * .42 + np.exp(-((z - J['LeftLeg'][2]) / .06) ** 2) * .22 * (N[:, 1] < -.2) + .05; du = du * np.where(part[M] == 'bota', .16 if id_ == 'albuquerque' else .55, 1); du = np.where(tec, np.clip(du, 0, .75), 0)[:, None]
        C = C * (1 - du) + H(0x8f7c60) * du * (.8 + .4 * fino); C *= np.where(np.isin(part[M], ['pele', 'olho', 'lente', 'ouro']), 1, .62 + .38 * A)[:, None]; R = np.clip(R + .3 * du[:, 0] * (R < .8), .05, 1); return np.clip(C, 0, 1), R, Me
    return cor
